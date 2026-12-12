import test from 'node:test'
import assert from 'node:assert/strict'
import { project, projectReview } from '../src/projects.mjs'

test('reviewer approval and closed children leave the owner decision pending', () => {
  const alpha = project('alpha')
  assert.equal(alpha.epic, 'A-12')
  assert.equal(alpha.tasks.length, 3)
  assert.ok(alpha.tasks.every(task => task.status === 'closed'))
  assert.equal(alpha.ownerPending, true)
  assert.equal(alpha.review.outcome, 'passed')
  assert.equal(alpha.review.rounds.length, 2)
  assert.ok(alpha.review.rounds[0].blockers > 0)
  assert.equal(alpha.review.rounds[1].blockers, 0)
  assert.equal(alpha.evidence, 'recorded')
  assert.ok(Date.parse(alpha.eventAt) < Date.parse(alpha.observedAt))
})

test('a task dependency is distinct from a human decision', () => {
  const beta = project('beta')
  assert.equal(beta.ownerPending, false)
  const blocked = beta.tasks.find(task => task.status === 'blocked')
  assert.deepEqual(blocked.blockedBy, [beta.tasks.find(task => task.status === 'active').id])
  blocked.blockedBy.push('SENTINEL')
  beta.review.rounds.length = 0
  assert.equal(project('beta').tasks.find(task => task.status === 'blocked').blockedBy.length, 1)
  assert.ok(project('beta').review.rounds.length)
  for (const id of ['constructor', '__proto__', 'gamma', ['alpha']]) assert.equal(project(id), null)
})

test('closed alone gives no verdict and free text is discarded', () => {
  const rounds = [{ blockers: 0, approvals: 6, details: 'SENTINEL' }]
  const review = projectReview({ gate: 'Design', status: 'closed', rounds, note: 'SENTINEL' })
  assert.deepEqual(review, { gate: 'Design', outcome: 'unknown', rounds: [{ blockers: 0, approvals: 6 }] })
})

test('malformed review data fails closed', () => {
  for (const rounds of [null, {}, [null], [{ blockers: -1, approvals: 0 }], [{ blockers: 1, approvals: '6' }]]) {
    assert.equal(projectReview({ gate: 'Design', rounds }), null)
  }
  assert.equal(projectReview({ gate: 'SENTINEL', rounds: [] }), null)
})

test('synthetic assignments and reviewer roles stay recorded evidence only', () => {
  const beta = project('beta')
  assert.equal(beta.tasks[1].role,'coder')
  assert.deepEqual(beta.review.roles,['plan-reviewer'])
  assert.equal(beta.agents,undefined)
})
