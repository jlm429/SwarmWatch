export function controller(read, render) {
  let selected, data, sequence = 0
  return async id => {
    const request = ++sequence
    if (selected !== id) {
      selected = id
      data = undefined
      render({ state: 'loading', id })
    }
    let result
    try {
      result = await read(id)
      if (result.project.id !== id) throw Error()
    } catch {
      if (sequence === request) render(data ? { state: 'stale', id, data } : { state: 'error', id })
      return
    }
    if (sequence !== request) return
    const hostStale = !result.host && Boolean(data?.host)
    data = hostStale ? { ...result, host: data.host } : result
    render({ state: 'ok', id, data, hostStale })
  }
}

export function attention(p) {
  if (p.unavailable) return { title:'Workflow unavailable', detail:'No valid project snapshot. Other sources remain independent.' }
  const needs = []
  const detail = []
  if (p.ownerPending) {
    needs.push('Owner approval needed')
    detail.push('Review the checkpoint for ' + p.epic + '.')
  }
  const review = p.review
  if (review?.outcome === 'clarification') needs.push('Clarification needed')
  if (review?.outcome === 'rejected') needs.push('Review rejected')
  const blockers = review?.rounds?.at(-1)?.blockers
  if (review?.outcome === 'pending' && blockers) {
    needs.push(blockers + (blockers === 1 ? ' review blocker' : ' review blockers'))
  }
  const blocked = p.tasks.filter(t => t.status === 'blocked' || t.blockedBy?.length)
  if (blocked.length) {
    const first = blocked[0]
    needs.push(blocked.length === 1 ? first.title + ' is blocked' : blocked.length + ' blocked tasks')
    detail.push(first.id + ' is waiting for ' + (first.blockedBy.join(', ') || 'an unknown prerequisite') + '.')
  }
  if (needs.length) return {
    title: needs.join(' · '),
    detail: detail.join(' ') || 'Check the latest review for ' + p.epic + '.'
  }
  if (p.ownerPending === null || p.tasks.some(t => t.status === 'unknown') || p.review?.outcome === 'unknown') {
    return { title:'Attention status unknown',detail:'The snapshot lacks a confirmed state.' }
  }
  return { title: 'No open attention items', detail: 'No pending decisions or blocked tasks recorded.' }
}

function el(tag, text, className) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (className) node.className = className
  return node
}

function group(className, ...children) {
  const node = el('div', null, className)
  node.append(...children)
  return node
}

const time = iso => new Date(iso).toLocaleTimeString()
const date = iso => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const pill = state => el('span', state, 'pill ' + state)

function workflow(p) {
  const { title, detail } = attention(p)
  const banner = group('attention', el('span', title === 'No open attention items' ? '✓' : '!', 'icon'),
    group('', el('h2', title), el('p', detail)), el('b', p.epic, 'code'))
  if (title === 'No open attention items') banner.classList.add('clear')
  if (p.unavailable) return [banner]
  const closed = p.tasks.filter(t => t.status === 'closed').length
  const tasks = group('panel',
    group('row', el('h3', p.milestone), el('b', closed + ' / ' + p.tasks.length + ' closed')))
  if (!p.tasks.length) tasks.append(el('p', 'No direct tasks recorded'))
  for (const t of p.tasks) {
    const description = group('description')
    if (t.title !== 'Task ' + t.id) description.append(el('span',t.title))
    if (t.role) description.append(el('small','Recorded role · ' + t.role))
    if (t.blockedBy.length) {
      const targets = t.blockedBy.map(id => p.tasks.some(item => item.id === id) ? id : id + ' (outside snapshot)')
      description.append(el('small','Needs ' + targets.join(', ')))
    }
    tasks.append(group('row task', el('span', t.id, 'code'), description, pill(t.status)))
  }

  const r = p.review
  const review = group('panel', group('row', el('h3', r ? r.gate + ' review' : 'Review'),
    pill(r?.outcome ?? 'unavailable')))
  if (r?.rounds.length) {
    const table = el('table')
    const header = table.createTHead().insertRow()
    for (const label of ['Round', 'Blockers', 'Approvals']) header.append(el('th', label))
    const body = table.createTBody()
    r.rounds.forEach(({ blockers, approvals }, i) => {
      const row = body.insertRow()
      for (const value of [i + 1, blockers, approvals]) row.insertCell().textContent = value
    })
    review.append(table)
  } else review.append(el('p', r ? 'No rounds recorded' : 'Review unavailable'))
  if (r?.roles?.length) review.append(el('small','Recorded reviewers · ' + r.roles.join(', ')))
  return [banner, group('panels', tasks, review),
    el('p', '', 'source')]
}

const unavailable = 'Unavailable'
const gib = n => n == null ? unavailable : (n / 2 ** 30).toFixed(1) + ' GiB'
const percent = n => n == null ? unavailable : n.toFixed(1) + '%'

function metrics(h) {
  if (!h) return [el('p', 'Host readings unavailable. Retrying…')]
  function card(name, value, note, fraction) {
    const node = group('panel metric', el('span', name), el('strong', value), el('small', note))
    if (Number.isFinite(fraction)) {
      const bar = el('progress')
      bar.value = fraction
      bar.setAttribute('aria-label', name)
      node.append(bar)
    }
    return node
  }
  return [
    card('Host CPU', percent(h.cpu), h.cpu == null ? 'Waiting for valid samples' : 'Across all cores',
      h.cpu == null ? null : h.cpu / 100),
    card('Free memory', gib(h.free), 'Total RAM · ' + gib(h.total),
      h.free != null && h.total ? h.free / h.total : null),
    card('Available disk', gib(h.available), 'Root volume · ' + gib(h.capacity),
      h.available != null && h.capacity ? h.available / h.capacity : null),
    card('SwarmWatch', h.rss == null ? unavailable : (h.rss / 2 ** 20).toFixed(1) + ' MiB',
      'RSS · ' + percent(h.serviceCpu) + ' CPU (1 core)'),
    el('p', 'Memory pressure · ' + (h.pressure ? h.pressure + ' at ' + time(h.pressureAt) : unavailable)
      + ' · macOS sysctl', 'source ' + h.pressure)
  ]
}

function size(bytes) {
  if (bytes == null) return unavailable
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 2 ** 20) return (bytes / 1024).toFixed(1) + ' KiB'
  if (bytes < 2 ** 30) return (bytes / 2 ** 20).toFixed(1) + ' MiB'
  return gib(bytes)
}

export function agentState(feed, stale, now = Date.now()) {
  if (!feed) return 'unavailable'
  if (feed.state !== 'live') return feed.state
  const age = now - Date.parse(feed.observedAt)
  return !stale && age >= 0 && age <= 15000 ? 'live' : 'stale'
}

export function observerTree(feed, stale, now = Date.now()) {
  const state = agentState(feed, stale, now)
  const roots = []
  if (state !== 'live' && state !== 'demo') {
    return {state, roots, counts:state === 'off' ? 'Monitoring off' : 'Activity unknown'}
  }
  const nodes = new Map(feed.rows.map(row => [row.id, {...row, children:[]}]))
  for (const node of nodes.values()) {
    if (node.parentId === null) roots.push(node)
    else nodes.get(node.parentId)?.children.push(node)
  }
  const totals = {active:0, idle:0, waiting:0, error:0, unknown:0}
  function count(node) {
    const state = ['input','approval'].includes(node.status) ? 'waiting' : node.status
    totals[state]++
    node.children.forEach(count)
  }
  roots.forEach(count)
  const counts = Object.entries(totals).filter(([,n]) => n)
    .map(([label,n]) => n + ' ' + (label === 'error' && n > 1 ? 'errors' : label)).join(' · ')
  return {state, roots, counts:counts || 'No threads observed'}
}

export function turnLabel({turnStatus,durationMs,startedAt}, now = Date.now()) {
  if (turnStatus === 'inProgress' && startedAt > 0 && startedAt <= now/1000) {
    return 'In progress · ~' + Math.floor(now/1000 - startedAt) + ' s elapsed'
  }
  const outcome = {completed:'Completed',failed:'Failed',interrupted:'Interrupted',inProgress:'In progress'}[turnStatus]
  if (!outcome && durationMs == null) return unavailable
  const wallTime = durationMs == null ? 'Time unavailable' : (durationMs / 1000).toFixed(2) + ' s'
  return (outcome ?? 'Outcome unknown') + ' · ' + wallTime
}

const reviewers = {
  pm:'Product manager', architect:'Architecture reviewer', designer:'Designer',
  security:'Security reviewer', ux:'UX reviewer', cto:'CTO reviewer'
}

export function reviewTitle(row) {
  if (!row.parentId) return 'Root session'
  if (!row.review) return 'Subagent'
  return reviewers[row.review.specialty] + ' · Round ' + row.review.round
}

function threadNode(row, expanded) {
  const item = el('li')
  const branch = row.children.length > 0
  const line = el(branch ? 'summary' : 'div',null,'thread-row')
  const identity = group('identity',el('strong',reviewTitle(row)),
    el('span',row.parentId ? row.parentId + ' → ' + row.id : row.id,'code'))
  if (row.review) identity.append(el('small','Design review · Task label'))
  if (row.role) identity.append(el('small','Native role: ' + row.role))
  const waiting = {input:'Awaiting input',approval:'Awaiting approval'}[row.status]
  identity.append(el('span',waiting ?? row.status,'pill ' + (waiting ? 'pending' : row.status)))
  if (branch) identity.append(el('small',row.children.length + (row.children.length === 1 ? ' child' : ' children')))
  line.append(identity)
  const fields = [
    ['Model · Effort',[row.model ?? unavailable,row.effort ?? unavailable].join(' · ')],
    ['Last turn · Wall time',turnLabel(row)],
    ['Thread tokens',row.tokens?.toLocaleString() ?? unavailable]
  ]
  for (const [title,value] of fields) line.append(group('thread-field',el('small',title),el('span',value)))
  if (row.startedAt) line.querySelectorAll('.thread-field')[1].lastChild.dataset.timer = row.id
  if (!branch) {
    item.append(line)
    return item
  }
  const details = el('details')
  details.open = expanded.get(row.id) ?? true
  line.dataset.alias = row.id
  const children = el('ul')
  for (const child of row.children) children.append(threadNode(child,expanded))
  details.append(line,children)
  item.append(details)
  return item
}

function renderObserver(feed, stale) {
  const area = document.querySelector('#agents')
  const label = document.querySelector('#agent-status')
  const {state, roots, counts} = observerTree(feed,stale)
  const source = {unconfirmed:'Switch unconfirmed',off:'Codex',live:'Codex',demo:'Synthetic example',disconnected:'Disconnected',stale:'Stale'}[state]
  const status = source + ' · ' + counts
  if (label.textContent !== status) label.textContent = status
  label.className = state === 'live' ? 'ok' : 'warning'
  const stamp = feed.observedAt ? ' · Observed ' + time(feed.observedAt) : ''
  const note = state === 'live' || state === 'demo'
    ? 'Partial view · Loaded threads in this project' + stamp +
      '. Model and reasoning effort show configured or saved settings. Tokens are cumulative per thread.' +
      (feed.rows.some(row=>row.review) ? ' Review labels describe the original task name. Assignments can change.' : '')
    : state === 'off' ? 'Enable to observe this project’s Codex sessions. Switching projects keeps monitoring on. Restarting SwarmWatch turns it off.'
    : 'No current observation. Waiting for a fresh project snapshot.'
  const previous = area.querySelector('.threads')
  const key = JSON.stringify(roots)
  if (previous?.treeKey === key) {
    previous.querySelector('.source').textContent = note
    for (const counter of previous.querySelectorAll('[data-timer]')) {
      counter.textContent = turnLabel(feed.rows.find(r => r.id === counter.dataset.timer))
    }
    return
  }
  const focused = document.activeElement?.dataset.alias
  const expanded = new Map([...area.querySelectorAll('summary')].map(s => [s.dataset.alias,s.parentElement.open]))
  const tree = group('threads panel')
  tree.treeKey = key
  if (roots.length) {
    const list = el('ul')
    for (const row of roots) list.append(threadNode(row,expanded))
    tree.append(list)
  }
  tree.append(el('p',note,'source'))
  area.replaceChildren(tree)
  if (focused) {
    const summary = [...tree.querySelectorAll('summary')].find(s => s.dataset.alias === focused)
    summary?.focus({preventScroll:true})
  }
}

function renderAgents(feed, stale) {
  const state = agentState(feed, stale)
  const label = document.querySelector('#agent-status')
  const area = document.querySelector('#agents')
  const status = {
    unavailable:'Unavailable · No runtime feed',
    invalid:'Unavailable · Check heartbeat',
    stale:'Stale · Activity unknown',
    live:feed?.rows.length + ' running · Producer reported'
  }[state]
  if (label.textContent !== status) label.textContent = status
  label.className = state === 'live' ? 'ok' : 'warning'
  const nodes = []
  if (state === 'live') {
    for (const a of feed.rows) {
      const card = group('panel agent', group('row',el('h3', a.id),pill('active')))
      const fields = [
        ['Role',a.role],['Task',a.task],['Actual model',a.actualModel],
        ['Execution',a.durationMs == null ? null : (a.durationMs / 1000).toFixed(2) + ' s'],
        ['CPU',percent(a.cpuPercent)],['RSS',size(a.rssBytes)],['Tokens',a.tokens?.toLocaleString()]
      ]
      for (const [name,value] of fields) card.append(group('row',el('small',name),el('span',value ?? unavailable)))
      nodes.push(card)
    }
  } else {
    nodes.push(el('p','Task assignments and review roles are recorded separately. Live roles, models, duration and usage need a fresh runtime feed.'))
  }
  if (feed?.observedAt) nodes.push(el('p',feed.source + ' heartbeat · ' + new Date(feed.observedAt).toLocaleString(),'source'))
  area.replaceChildren(...nodes)
}

function diskRows(result, project) {
  const nodes = [el('p','Filesystem metadata · ' + date(result.observedAt) + ' · Allocation estimated from blocks · Reclaimable space unknown','source')]
  const cards = group('panels')
  for (const [i,row] of result.rows.entries()) {
    const task = project?.tasks?.find(t => t.id === row.task)
    const card = group('panel',group('row',el('h3',(i+1) + ' · ' + row.kind),
      pill(row.partial ? 'partial' : 'measured')))
    if (row.task) card.append(el('p',row.task + ' · Recorded task status ' + (task?.status ?? 'unknown')))
    card.append(el('p',size(row.bytes) + ' logical · ' + size(row.allocated) + ' allocated'))
    if (row.kind === 'project') card.append(el('small',row.worktrees == null ? 'Git registrations unavailable'
      : row.worktrees + ' linked worktree registrations · ' + row.locked + ' locked'))
    cards.append(card)
  }
  nodes.push(cards)
  if (result.partial) nodes.push(el('p','Partial rows cover only observed files. Skipped paths and scan limits can hide usage.','source warning'))
  return nodes
}

export function monitorControl(current, connection) {
  const confirmed = connection === 'ok'
  return {action:confirmed && current === 'off' ? 'enable' : 'disable', confirmed}
}

export function panelMessage(rows) {
  if (rows === null) return 'Loading registrations…'
  if (!rows) return 'Registration status unavailable. Check the service and retry.'
  return rows.length ? '' : 'No registered projects. See registration instructions below.'
}

export function statusLabel(row) {
  if (row.state === 'unconfigured') return 'Monitoring not configured'
  if (row.state === 'socket unavailable') return 'Codex · No socket configured'
  if (row.state === 'off') return 'Codex · Monitoring off'
  const label = row.mode === 'Codex' ? 'Codex · Enabled' : 'Heartbeat'
  if (row.state !== 'live') return label + ' · ' + row.state
  if (row.mode === 'Heartbeat') return label + ' · Live · ' + row.active + ' active'
  return label + ' · Live · ' + row.active + ' active · ' + row.waiting + ' waiting · ' +
    row.idle + ' idle · ' + row.unknown + ' unknown (partial)'
}

function start() {
  const select = document.querySelector('#project')
  const health = document.querySelector('#health')
  const records = document.querySelector('#workflow')
  const host = document.querySelector('#metrics')
  const sample = document.querySelector('#sample')
  const scan = document.querySelector('#scan')
  const disk = document.querySelector('#inventory')
  const monitor = document.querySelector('#monitor')
  const monitorError = document.querySelector('#monitor-error')
  monitor.onclick = async () => {
    const id = select.value
    const current = generation
    const action = monitor.dataset.enabled === 'true' ? 'disable' : 'enable'
    monitor.disabled = true
    monitorError.textContent = ''
    try {
      const response = await fetch('/api/' + id + '/observer/' + action,{
        method:'POST', headers:{'X-SwarmWatch':'observer'}, signal:AbortSignal.timeout(4000)
      })
      if (response.status === 429) {
        if (current === generation) notice.textContent = 'Three readers are enabled. Disable one before enabling another.'
        return
      }
      if (!response.ok) throw Error()
      if (current === generation) {
        notice.textContent = ''
        await refresh()
      }
    } catch {
      if (current === generation) {
        monitorError.textContent = 'Change unconfirmed. Waiting for the current switch state.'
        await refresh()
      }
    } finally {
      if (current === generation) monitor.disabled = false
    }
  }
  let generation = 0, selected, lastRecords, expiry, lastScan
  const identity = document.querySelector('#identity')
  const notice = document.querySelector('#notice')
  const directory = document.querySelector('#directory')
  const manage = document.querySelector('#manage')
  const retry = document.querySelector('#retry')
  const profiles = document.querySelector('#profiles')
  const message = document.querySelector('#directory-state')
  let pending = false, discovered = false, latest
  function display(rows) {
    latest = rows
    message.textContent = panelMessage(rows)
    retry.hidden = rows !== false
    const existing = new Map([...profiles.children].map(node=>[node.dataset.id,node]))
    for (const row of rows || []) {
      let node = existing.get(row.id)
      if (!node) {
        const button = el('button',row.id)
        button.onclick = () => {
          select.value = row.id
          select.dispatchEvent(new Event('change'))
        }
        node = group('profile',button,el('span'))
        node.dataset.id = row.id
        profiles.append(node)
      }
      existing.delete(row.id)
      const current = row.id === select.value
      node.firstChild.toggleAttribute('aria-current',current)
      if (current) node.firstChild.setAttribute('aria-current','true')
      node.lastChild.textContent = (current ? 'Selected · ' : '') + statusLabel(row)
    }
    for (const node of existing.values()) node.remove()
  }
  function navigate() {
    const requested = location.hash.slice(1) || 'alpha'
    const found = [...select.options].some(option=>option.value===requested)
    notice.textContent = found ? '' : 'Requested project is not registered. Showing the Alpha demo.'
    select.value = found ? requested : 'alpha'
    refresh()
  }
  async function discover() {
    if (pending) return
    pending = true
    try {
      const response = await fetch('/api/projects/status',{signal:AbortSignal.timeout(3000)})
      if (!response.ok) throw Error()
      const rows = await response.json()
      const before = [...select.options].slice(2).map(option=>option.value).join(',')
      if (!discovered || before !== rows.map(row=>row.id).join(',')) {
        discovered = true
        select.options.length = 2
        for (const {id} of rows) select.add(new Option(id,id))
        navigate()
      }
      display(rows)
    } catch {
      display(false)
      if (!discovered) {
        notice.textContent = 'Registration unavailable. Retrying…'
        setTimeout(discover,3000)
      }
    } finally {
      pending = false
    }
  }
  manage.onclick = () => {
    directory.hidden = !directory.hidden
    manage.setAttribute('aria-expanded',String(!directory.hidden))
    if (!directory.hidden) {
      display(null)
      discover()
    }
  }
  retry.onclick = () => { display(null); discover() }
  window.addEventListener('hashchange',navigate)
  discover()
  scan.onclick = async () => {
    const current = generation
    scan.disabled = true
    disk.textContent = 'Measuring registered directories…'
    try {
      const response = await fetch('/api/' + select.value + '/inventory', {
        headers:{'X-SwarmWatch':'inventory'},signal:AbortSignal.timeout(6500)
      })
      if (!response.ok) throw Error()
      const data = await response.json()
      if (current !== generation) return
      lastScan = data
      disk.replaceChildren(...diskRows(data,selected))
    } catch {
      if (current === generation) disk.textContent = 'Scan unavailable or busy. Retry in one minute.'
    } finally {
      if (current === generation) scan.disabled = false
    }
  }
  const load = controller(async id => {
    const response = await fetch('/api/' + id, { signal: AbortSignal.timeout(4000) })
    if (response.status === 404) discover()
    if (!response.ok) throw Error()
    return response.json()
  }, ({ state, data, hostStale }) => {
    const label = { loading: 'Loading', error: 'Refresh failed · Retrying', stale: 'Stale · Retrying', ok: 'Service connected' }[state]
    if (health.textContent !== label) health.textContent = label
    const recovering = health.className === 'stale' || health.className === 'error'
    health.className = state
    if (recovering && state === 'ok') discover()
    clearTimeout(expiry)
    if (!data) {
      generation++
      selected = lastRecords = lastScan = null
      monitor.hidden = true
      monitor.disabled = false
      monitorError.textContent = ''
      scan.hidden = true
      scan.disabled = false
      disk.textContent = ''
      document.querySelector('#agent-status').textContent = ''
      document.querySelector('#agents').replaceChildren()
      records.textContent = state === 'loading' ? 'Loading synthetic records…' : 'Project data unavailable'
      sample.textContent = ''
      host.textContent = 'Waiting for host sample…'
      return
    }
    const { project, host: reading } = data
    selected = project
    const key = JSON.stringify({...project,observedAt:null})
    if (key !== lastRecords) {
      records.replaceChildren(...workflow(project))
      if (lastScan) disk.replaceChildren(...diskRows(lastScan,project))
      lastRecords = key
    }
    if (!project.unavailable) records.querySelector('.source').textContent =
      project.source + ' · Recorded ' + date(project.eventAt) + ' · Checked ' + time(project.observedAt)
    monitor.hidden = !data.observer || data.observer.state === 'demo'
    const control = monitorControl(data.observer?.state,state)
    if (control.confirmed) monitorError.textContent = ''
    const enabled = control.action === 'disable'
    monitor.dataset.enabled = String(enabled)
    monitor.textContent = enabled ? 'Disable live monitoring' : 'Enable live monitoring'
    const feed = !monitor.hidden && !control.confirmed
      ? {state:'unconfirmed',rows:[]} : data.observer ?? data.agents
    const renderFeed = data.observer ? renderObserver : renderAgents
    renderFeed(feed, state === 'stale')
    if (agentState(feed,state === 'stale') === 'live') {
      expiry = setTimeout(() => renderFeed(feed,true),
        Math.max(0,Date.parse(feed.observedAt) + 15001 - Date.now()))
    }
    scan.hidden = !data.canScan
    if (!disk.childNodes.length) disk.textContent = data.canScan ?
      'On demand · Results cached for one minute.' : 'No directories registered for this project.'
    sample.className = hostStale || state === 'stale' ? 'warning' : ''
    sample.textContent = reading ? (state === 'stale' || hostStale ? 'Stale' : 'Live') + ' · ' + reading.source
      + ' · ' + time(reading.observedAt) : 'Unavailable'
    host.replaceChildren(...metrics(reading))
  })
  let timer, cycle = 0
  async function refresh() {
    clearTimeout(timer)
    const current = ++cycle
    if (document.hidden) return
    const name = select.selectedOptions[0].text.split(' · ')[0]
    if (identity.dataset.id !== select.value) {
      identity.dataset.id = select.value
      identity.replaceChildren(name,el('small',select.selectedIndex<2 ? 'Synthetic demo' : 'Registered project'))
      document.title = name + ' · SwarmWatch'
      if (latest) display(latest)
    }
    await load(select.value)
    if (cycle === current && (!directory.hidden || latest === false)) discover()
    if (cycle === current) timer = setTimeout(refresh, 2000)
  }
  select.addEventListener('change', () => {
    notice.textContent = ''
    history.replaceState(null,'','#' + select.value)
    refresh()
  })
  document.addEventListener('visibilitychange', refresh)
  if (!location.hash) refresh()
}

if (typeof document !== 'undefined') start()
