import test from 'node:test'
import assert from 'node:assert/strict'
import { workflow } from '../src/workflow.mjs'

const snapshot = {
  id: 'demo', epic: 'A-12', milestone: 'Design', ownerPending: true,
  eventAt: '2026-01-12T15:30:00.000Z',
  tasks: [
    { parent: 'A-12', id: 'A-13', status: 'closed', title: 'SENTINEL' },
    { parent: 'A-12', id: 'A-14', status: 'in_progress', role: 'coder' },
    { parent: 'A-12', id: 'A-15', status: 'blocked', dependencies: [
      { type: 'parent-child', id: 'A-12' }, { type: 'blocks', id: 'A-14' },
      { type: 'blocks', id: 'A-99' }, { type: 'blocks', id: 'A-14' },
      { type: 'related', id: 'A-20' },
    ] },
    { parent: 'A-13', id: 'A-13.1', status: 'closed' },
  ],
  review: { gate: 'Design', status: 'closed', verdict: 'passed', roles: ['PM', 'Architect'],
    rounds: [{ blockers: 1, approvals: 1 }, { blockers: 0, approvals: 2, note: 'SENTINEL' }] },
}

test('only direct tasks and explicit blockers are projected, including missing prerequisites', () => {
  const result = workflow(snapshot, 'demo')
  assert.equal(result.evidence, 'recorded')
  assert.equal(result.eventAt, snapshot.eventAt)
  assert.equal(result.tasks.length, 3)
  assert.equal(result.tasks[1].status, 'active')
  assert.equal(result.tasks[1].role, 'coder')
  assert.deepEqual(result.tasks[2].blockedBy, ['A-14', 'A-99'])
  assert.equal(result.review.outcome, 'passed')
  assert.equal(result.ownerPending, true)
  assert.deepEqual(result.review.roles, ['PM', 'Architect'])
  assert.doesNotMatch(JSON.stringify(result), /SENTINEL/)
})

test('clarification, unknown outcomes, and absent reviews never imply approval', () => {
  for (const [status, verdict, expected] of [
    ['closed', undefined, 'unknown'], ['closed', 'rejected', 'rejected'],
    ['active', undefined, 'pending'], ['clarify-pending', undefined, 'clarification'],
  ]) {
    const review = { ...snapshot.review, status, verdict }
    assert.equal(workflow({ ...snapshot, review }, 'demo').review.outcome, expected)
  }
  const empty = workflow({ ...snapshot, review: null, tasks: [], ownerPending: null }, 'demo')
  assert.equal(empty.review, null)
  assert.equal(empty.ownerPending, null)
  assert.deepEqual(empty.tasks, [])
})

test('reject mismatched, malformed and ambiguous snapshots', () => {
  assert.equal(workflow(null, 'demo'), null)
  assert.equal(workflow(snapshot, 'other'), null)
  const task = snapshot.tasks[0]
  for (const bad of [
    { epic: '../bad' }, { ownerPending: 'false' }, { eventAt: '2024-02-31T00:00:00Z' },
    { eventAt: '2999-01-01T00:00:00Z' }, { tasks: null }, { tasks: [null] },
    { tasks: [task, task] }, { tasks: [{ ...task, dependencies: [{ type: 'blocks' }] }] },
    { tasks: [{ ...task, role: 'SENTINEL' }] }, { review: { ...snapshot.review, roles: ['SENTINEL'] } },
    { review: { ...snapshot.review, rounds: [{ blockers: -1, approvals: 0 }] } },
  ]) assert.equal(workflow({ ...snapshot, ...bad }, 'demo'), null)
})

test('unrecognized status and milestone stay unknown without echoing text', () => {
  const result = workflow({ ...snapshot, milestone: 'SENTINEL',
    tasks: [{ ...snapshot.tasks[0], status: 'SENTINEL' }] }, 'demo')
  assert.equal(result.tasks[0].status, 'unknown')
  assert.equal(result.milestone, 'Unknown')
  assert.doesNotMatch(JSON.stringify(result), /SENTINEL/)
})
