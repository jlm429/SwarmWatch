import test from 'node:test'
import assert from 'node:assert/strict'
import { agents } from '../src/agents.mjs'

const observedAt = '2026-01-12T15:30:00.000Z'
const now = Date.parse(observedAt)
const row = {
  id: 'agent-1', role: 'coder', task: 'A-13', actualModel: 'gpt-5',
  durationMs: 1500, cpuPercent: 0.5, rssBytes: 1000, tokens: 40,
}
const running = { ...row, status: 'running' }
const snapshot = {
  projectId: 'alpha', source: 'Codex', observedAt, complete: true,
  agents: [running, { id: 'agent-2', status: 'idle' }],
}
const read = value => agents(value, 'alpha', now)

test('a complete heartbeat exposes only explicitly running agents and attributable values', () => {
  assert.deepEqual(agents(snapshot, 'alpha', now + 15000), {
    state: 'live', observedAt, source: 'Codex', rows: [row],
  })
  const empty = read({ ...snapshot, source: 'Metaswarm', agents: [] })
  assert.equal(empty.state, 'live')
  assert.deepEqual(empty.rows, [])
})

test('unknown duration and usage stay null, including after time has passed', () => {
  const value = { ...snapshot, agents: [{ id: 'a', status: 'running', role: null, tokens: 0 }] }
  assert.deepEqual(agents(value, 'alpha', now + 5000).rows, [{
    id: 'a', role: null, task: null, actualModel: null,
    durationMs: null, cpuPercent: null, rssBytes: null, tokens: 0,
  }])
})

test('expired or absent heartbeats never provide a current roster', () => {
  assert.deepEqual(agents(snapshot, 'alpha', now + 15001), {
    state: 'stale', observedAt, source: 'Codex', rows: [],
  })
  for (const input of [null, undefined]) assert.deepEqual(read(input), {
    state: 'unavailable', observedAt: null, source: null, rows: [],
  })
})

test('rejects future, cross-project, partial and malformed snapshots without leaking content', () => {
  const invalid = { state: 'invalid', observedAt: null, source: null, rows: [] }
  assert.deepEqual(agents(snapshot, 'alpha', now - 1), invalid)
  for (const fields of [
    { complete: false }, { projectId: 'beta' }, { source: 'unknown' },
    { observedAt: '2026-02-31T00:00:00.000Z' }, { observedAt: null },
    { agents: [running, running] }, { agents: null }, { agents: [null] },
    { agents: Array.from({ length: 65 }, (_, i) => ({ id: 'a' + i, status: 'running' })) },
    { message: 'sentinel' },
  ]) assert.deepEqual(read({ ...snapshot, ...fields }), invalid)

  for (const fields of [
    { role: 'sentinel' }, { task: '../x' }, { id: '<x>' }, { status: undefined },
    { status: 'unknown' }, { configuredModel: 'sentinel' }, { actualModel: 'raw text' },
    { cpuPercent: Infinity }, { rssBytes: -1 }, { durationMs: 2.5 }, { tokens: '2' },
  ]) assert.deepEqual(read({ ...snapshot, agents: [{ ...running, ...fields }] }), invalid)
})
