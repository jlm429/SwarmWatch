import { projectReview } from './projects.mjs'

const milestones = ['Research', 'Design', 'Plan', 'Implementation', 'Review', 'Release', 'Complete']
const roles = new Set(['PM', 'Architect', 'Designer', 'Security', 'UX', 'CTO',
  'orchestrator', 'reviewer', 'researcher', 'architect', 'designer', 'debugger', 'pr-shepherd-agent',
  'coder', 'planner', 'design-reviewer', 'plan-reviewer', 'adversarial-reviewer',
  'codebase-researcher', 'deep-researcher', 'citation-checker', 'security-coder'])
const statuses = ['open', 'ready', 'active', 'blocked', 'deferred', 'closed']
const opaque = value => typeof value === 'string' && /^[a-z0-9][a-z0-9_.-]{0,63}$/i.test(value)
const list = (value, max) => Array.isArray(value) && value.length <= max

function validTime(value, now) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) return false
  const ms = Date.parse(value)
  const canonical = value.includes('.') ? value : value.replace('Z', '.000Z')
  return ms <= now && new Date(ms).toISOString() === canonical
}

function reviewOf(record) {
  if (!list(record?.rounds, 100)) return null
  const review = projectReview(record)
  const reviewers = record.roles ?? []
  if (!review || !list(reviewers, 32) || !reviewers.every(role => roles.has(role))) return null
  if (record.status === 'clarify-pending') review.outcome = 'clarification'
  if (record.status === 'closed' && record.verdict === 'rejected') review.outcome = 'rejected'
  return { ...review, roles: [...new Set(reviewers)] }
}

export function workflow(value, id) {
  if (!opaque(id) || value?.id !== id || !opaque(value.epic) || !list(value.tasks, 500)) return null
  const { epic, ownerPending = null, eventAt } = value
  const now = Date.now()
  if (!validTime(eventAt, now) || (ownerPending !== null && typeof ownerPending !== 'boolean')) return null
  const review = reviewOf(value.review)
  if (value.review != null && !review) return null

  const tasks = []
  const seen = new Set([epic])
  for (const task of value.tasks) {
    if (!opaque(task?.id) || !opaque(task.parent) || seen.has(task.id) || task.id === task.parent) return null
    seen.add(task.id)
    if (task.parent !== epic) continue
    const { role = null, dependencies = [] } = task
    if (role !== null && !roles.has(role)) return null
    if (typeof task.status !== 'string' || !list(dependencies, 100)) return null
    const blockedBy = new Set()
    for (const dep of dependencies) {
      if (!opaque(dep?.id) || !['blocks', 'parent-child', 'related'].includes(dep.type)) return null
      if (dep.type === 'blocks') blockedBy.add(dep.id)
    }
    const state = task.status === 'in_progress' ? 'active' : task.status
    const status = statuses.includes(state) ? state : 'unknown'
    tasks.push({ id: task.id, title: 'Task ' + task.id, status, blockedBy: [...blockedBy], role })
  }
  const milestone = milestones.includes(value.milestone) ? value.milestone : 'Unknown'
  return {
    id, epic, milestone, ownerPending, eventAt, observedAt: new Date(now).toISOString(),
    source: 'BEADS snapshot', evidence: 'recorded', tasks, review,
  }
}
