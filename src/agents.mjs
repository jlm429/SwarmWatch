const roles = new Set([
  'orchestrator', 'planner', 'coder', 'reviewer', 'researcher', 'architect',
  'designer', 'security-coder', 'design-reviewer', 'plan-reviewer', 'adversarial-reviewer',
  'codebase-researcher', 'deep-researcher', 'citation-checker', 'debugger', 'pr-shepherd-agent',
])
const idValid = id => typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(id)
const count = n => Number.isSafeInteger(n) && n >= 0
const snapshotKeys = ['projectId', 'source', 'observedAt', 'complete', 'agents']
const rowKeys = ['id', 'status', 'role', 'task', 'actualModel', 'durationMs', 'cpuPercent', 'rssBytes', 'tokens']

function onlyKeys(obj, keys) {
  return obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).every(k => keys.includes(k))
}

function validRow(row) {
  if (!onlyKeys(row, rowKeys) || !idValid(row.id)) return false
  const { status, role, task, actualModel, durationMs, cpuPercent, rssBytes, tokens } = row
  return ['running', 'idle', 'stopped'].includes(status)
    && (role == null || roles.has(role))
    && (task == null || idValid(task))
    && (actualModel == null || idValid(actualModel))
    && (cpuPercent == null || (Number.isFinite(cpuPercent) && cpuPercent >= 0))
    && [durationMs, rssBytes, tokens].every(n => n == null || count(n))
}

export function agents(value, projectId, now = Date.now()) {
  const empty = { state: value == null ? 'unavailable' : 'invalid', observedAt: null, source: null, rows: [] }
  if (!onlyKeys(value, snapshotKeys) || !idValid(projectId) || value.projectId !== projectId) return empty
  const { source, observedAt, complete, agents: roster } = value
  if (!['Codex', 'Metaswarm'].includes(source) || complete !== true
      || !Array.isArray(roster) || roster.length > 64 || typeof observedAt !== 'string') return empty
  const stamp = Date.parse(observedAt)
  if (!Number.isFinite(stamp) || new Date(stamp).toISOString() !== observedAt
      || !Number.isFinite(now) || stamp > now) return empty

  const seen = new Set()
  const rows = []
  for (const row of roster) {
    if (!validRow(row) || seen.has(row.id)) return empty
    seen.add(row.id)
    if (row.status === 'running') {
      const { id, role = null, task = null, actualModel = null, durationMs = null,
        cpuPercent = null, rssBytes = null, tokens = null } = row
      rows.push({ id, role, task, actualModel, durationMs, cpuPercent, rssBytes, tokens })
    }
  }
  if (now - stamp > 15_000) return { state: 'stale', observedAt, source, rows: [] }
  return { state: 'live', observedAt, source, rows }
}
