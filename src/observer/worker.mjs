import { openReader } from './transport.mjs'
import { projectThreads, validRows } from './projection.mjs'

const exit = () => process.exit(1)
process.once('disconnect',exit)
process.once('message', config => observe(config).catch(exit))

async function page(read,rejected = new Set()) {
  const entries = []
  let cursor = null
  for (let i=0; i<4 && entries.length<100; i++) {
    const result = await read(cursor)
    if (!Array.isArray(result.data) || result.data.length > 100) throw Error()
    for (const id of result.rejected ?? []) rejected.add(id)
    entries.push(...result.data)
    cursor = result.nextCursor
    if (!cursor) break
    if (typeof cursor !== 'string' || cursor.length>4096) throw Error()
  }
  return entries.slice(0,100).filter(t=>!rejected.has(t.id))
}

function turnFields(turn) {
  if (!turn || !['completed','interrupted','failed','inProgress'].includes(turn.status)) return {}
  const duration = turn.durationMs
  return {
    turnStatus:turn.status,
    startedAt:turn.status === 'inProgress' && Number.isSafeInteger(turn.startedAt) &&
      turn.startedAt > 0 && turn.startedAt <= Date.now()/1000 ? turn.startedAt : null,
    durationMs:Number.isSafeInteger(duration) && duration >= 0 ? duration : null
  }
}

async function observe({path,scopes}) {
  const counters = new Map()
  let live = new Map(), rotation = 0
  let timer, queued = false, busy = false, dirty = false, last = -Infinity
  function schedule() {
    dirty = true
    if (busy || queued) return
    queued = true
    clearTimeout(timer)
    timer = setTimeout(() => collect().catch(exit), Math.max(150,last+1500-performance.now()))
  }
  const reader = await openReader(path,(method,params) => {
    const current = live.get(params?.threadId)
    if (method === 'thread/tokenUsage/updated') {
      const total = params?.totalTokens
      if (!current || !Number.isSafeInteger(total) || total < 0) return
      current.row.tokens = total
    } else if (current) {
      current.changed = true
    }
    schedule()
  },exit)
  async function collect() {
    queued = false
    busy = true
    const observedAt = new Date().toISOString()
    dirty = false
    last = performance.now()
    const ids = await page(reader.loaded)
    if (ids.some(id => typeof id !== 'string' || !id.length || id.length > 128)) throw Error()
    const allowed = new Set(ids)
    const next = new Map()
    const batches = new Map()
    const enrich = []
    for (const {cwd,id} of scopes) {
      const rejected = new Set()
      const list = ids.length ? await page(c => reader.list(cwd,ids,c),rejected) : []
      // Some daemon versions hide spawned threads in the ordinary listing.
      // Restrict supplemental lookups to loaded IDs absent from that listing.
      const known = new Set(list.map(t=>t.id))
      const missing = ids.filter(key=>!known.has(key) && !rejected.has(key))
      if (missing.length) {
        const verified = projectThreads(list,cwd,key=>key)
        const roots = [...verified].filter(([,row])=>row.parentId===null)
        for (const [root] of roots.slice(0,4)) {
          const children = await page(c=>reader.list(cwd,missing,c,root),rejected)
          list.push(...children.filter(t=>t.source?.subAgent?.thread_spawn))
        }
      }
      const aliases = new Map()
      function alias(key) {
        if (live.get(key)?.scope === id) return live.get(key).row.id
        if (!aliases.has(key)) {
          counters.set(id,(counters.get(id) ?? 0)+1)
          aliases.set(key,'s'+counters.get(id))
        }
        return aliases.get(key)
      }
      const scoped = projectThreads(list.filter(t=>allowed.has(t?.id) && !rejected.has(t.id)),cwd,alias)
      for (const [key,row] of scoped) {
        if (next.has(key)) throw Error()
        const old = live.get(key)
        let checkedAt = last
        if (old?.scope === id) {
          row.tokens = old.row.tokens
          if (!old.changed && old.row.status === row.status && last-old.checkedAt < 30000) {
            checkedAt = old.checkedAt
            row.startedAt = old.row.startedAt
            row.durationMs = old.row.durationMs
            row.turnStatus = old.row.turnStatus
          }
        }
        next.set(key,{scope:id,row,checkedAt})
        if (!row.turnStatus || row.turnStatus === 'inProgress') enrich.push([key,row])
      }
      batches.set(id,[...scoped.values()])
    }
    live = next
    // Bound history work even when the daemon hosts many sessions.
    const work = []
    for (let i=0; i<Math.min(6,enrich.length); i++) {
      const [key,row] = enrich[(rotation+i)%enrich.length]
      work.push(reader.latest(key).then(result => {
        Object.assign(row,turnFields(result?.data?.[0]))
      }).catch(()=>{}))
    }
    rotation += work.length
    await Promise.all(work)
    for (const [id,rows] of batches) {
      if (!validRows(rows)) throw Error()
      const cpu = process.cpuUsage()
      const resources = {
        cpuMicros:cpu.user+cpu.system, uptimeMs:Math.round(process.uptime()*1000), rss:process.memoryUsage.rss()
      }
      if (!process.send({id,observedAt,rows,resources})) throw Error()
    }
    busy = false
    if (dirty) schedule()
    else timer = setTimeout(()=>collect().catch(exit),8000)
  }
  await collect()
}
