// Only these categorical values may cross the observer boundary.
const roles = new Set([
  'default','worker','explorer','monitor','orchestrator','issue-orchestrator','swarm-coordinator-agent',
  'planner','coder','reviewer','researcher','architect','designer','debugger','security-coder',
  'design-reviewer','plan-reviewer','adversarial-reviewer','codebase-researcher','deep-researcher',
  'deep-researcher-second','citation-checker','pr-shepherd-agent','mechanical-coder','supercoder',
  'knowledge-curator-agent'
])
const models = new Set([
  'gpt-5','gpt-5-mini','gpt-5-codex','gpt-5.1','gpt-5.1-codex','gpt-5.1-codex-max',
  'gpt-5.1-codex-mini','gpt-5.2','gpt-5.2-codex','gpt-5.3-codex','gpt-5.3-codex-spark',
  'gpt-5.4','gpt-5.4-mini','gpt-5.5','gpt-5.6-terra','gpt-6','gpt-6-astra','gpt-6.2-astra','gpt-6.2-sol','gpt-6.3-astra'
])
const efforts = new Set(['none','minimal','low','medium','high','xhigh','ultra'])
const roots = new Set(['cli','appServer','vscode','exec'])
const rawId = id => typeof id === 'string' && /^[a-zA-Z0-9_.-]{1,128}$/.test(id)

const specialties = new Set(['pm','architect','designer','security','ux','cto'])
function validReview(review) {
  return review !== null && typeof review === 'object' && Object.keys(review).length === 2 &&
    specialties.has(review.specialty) && Number.isInteger(review.round) && review.round >= 1 && review.round <= 100
}

// PR 141 names the spawned task. Never forward its path, parent names or collision suffix.
export function reviewLabel(path) {
  if (typeof path !== 'string' || path.length > 1024 || !path.startsWith('/root/')) return null
  const parts = path.slice(6).split('/')
  const task = parts.pop()
  if (parts.some(part=>!/^[a-zA-Z0-9_-]+$/.test(part))) return null
  const match = /^design_review_([a-z]+)_r([1-9][0-9]{0,2})(?:_([1-9][0-9]{0,3}))?$/.exec(task)
  if (!match || match[3] === '1') return null
  const review = {specialty:match[1],round:Number(match[2])}
  return validReview(review) ? review : null
}

function state(status) {
  if (status?.type === 'idle') return 'idle'
  if (status?.type === 'systemError') return 'error'
  if (status?.type !== 'active' || !Array.isArray(status.activeFlags)) return 'unknown'
  if (status.activeFlags.includes('waitingOnApproval')) return 'approval'
  if (status.activeFlags.includes('waitingOnUserInput')) return 'input'
  return status.activeFlags.length ? 'unknown' : 'active'
}

function rooted(id, parents) {
  const seen = new Set()
  while (id !== null) {
    if (!parents.has(id) || seen.has(id)) return false
    seen.add(id)
    id = parents.get(id)
  }
  return true
}

export function projectThreads(threads, cwd, alias) {
  const result = new Map()
  if (!Array.isArray(threads) || threads.length > 100 || typeof cwd !== 'string' || !cwd.startsWith('/')) return result

  const seen = new Set()
  const parents = new Map()
  let projectId
  for (const t of threads) {
    if (!rawId(t?.id)) continue
    if (seen.has(t.id)) {
      parents.delete(t.id)
      continue
    }
    seen.add(t.id)
    if (t.cwd !== cwd) continue
    // Do not merge distinct daemon projects that share a directory.
    if (t.projectId != null) {
      if (!rawId(t.projectId) || (projectId && projectId !== t.projectId)) return result
      projectId = t.projectId
    }
    if (roots.has(t.source) && t.parentThreadId == null) parents.set(t.id,null)
    const parent = t.source?.subAgent?.thread_spawn?.parent_thread_id
    if (rawId(parent) && Object.keys(t.source).length === 1 && Object.keys(t.source.subAgent).length === 1 &&
        (t.parentThreadId == null || t.parentThreadId === parent)) {
      parents.set(t.id,parent)
    }
  }

  for (const t of threads) {
    if (!rooted(t?.id,parents)) continue
    const parent = parents.get(t.id)
    const role = t.agentRole ?? t.source?.subAgent?.thread_spawn?.agent_role
    result.set(t.id,{
      id:alias(t.id), parentId:parent === null ? null : alias(parent), status:state(t.status),
      review:parent !== null && validReview(t.review) ? t.review : null,
      role:roles.has(role) ? role : null,
      model:models.has(t.model) ? t.model : null,
      effort:efforts.has(t.reasoningEffort) ? t.reasoningEffort : null,
      tokens:null, startedAt:null, durationMs:null, turnStatus:null
    })
  }
  return result
}

const name = value => typeof value === 'string' && /^s[1-9][0-9]{0,14}$/.test(value)
const count = value => value === null || (Number.isSafeInteger(value) && value >= 0)
const schema = {
  id:name, parentId:value => value === null || name(value),
  status:value => ['active','idle','approval','input','error','unknown'].includes(value),
  review:value => value === null || validReview(value),
  role:value => value === null || roles.has(value),
  model:value => value === null || models.has(value),
  effort:value => value === null || efforts.has(value),
  tokens:count, startedAt:count, durationMs:count,
  turnStatus:value => [null,'completed','interrupted','failed','inProgress'].includes(value)
}
const fields = Object.keys(schema)

export function validRows(rows) {
  if (!Array.isArray(rows) || rows.length > 100) return false
  const parents = new Map()
  for (const row of rows) {
    if (!row || Object.keys(row).length !== fields.length ||
        !fields.every(key => Object.hasOwn(row,key) && schema[key](row[key])) ||
        (row.parentId === null && row.review !== null) || parents.has(row.id)) return false
    parents.set(row.id,row.parentId)
  }
  return rows.every(row => rooted(row.id,parents))
}
