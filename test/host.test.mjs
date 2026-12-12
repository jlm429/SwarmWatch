import test from 'node:test'
import assert from 'node:assert/strict'
import { createHostSampler } from '../src/host.mjs'

const core = (user, idle) => ({ times: { user, idle, sys: 0, nice: 0, irq: 0 } })

test('CPU deltas span all cores, discard warmup, resets, topology changes and stalls', async () => {
  let ms = 0
  const readings = [
    [core(0, 0), core(0, 0)],
    [core(40, 60), core(10, 90)],
    [core(39, 70), core(60, 100)],
    [core(50, 80)],
    [core(50, 80)],
  ]
  const sample = createHostSampler({
    now: () => ms,
    cpus: () => readings.shift(),
    usage: () => ({ user: ms * 5, system: ms * 10 }),
    pressure: async () => '1',
  })
  for (const expected of [null, 25, null, null, null]) {
    const host = await sample()
    assert.equal(host.cpu, expected)
    assert.equal(host.serviceCpu, ms === 0 ? null : 1.5)
    ms += 2000
  }
})

test('overlapping samples share a read and pressure checks cache for ten seconds', async () => {
  const levels = ['1\n', '2', '4', '99']
  let ms = 0
  const sample = createHostSampler({
    now: () => ms,
    pressure: async () => levels.shift(),
    disk: async () => ({ bsize: 4096, blocks: 50, bavail: 20 }),
  })
  const [first, second] = await Promise.all([sample(), sample()])
  assert.deepEqual(first, second)
  assert.equal(first.pressure, 'normal')
  assert.equal(first.available, 81920)
  assert.equal(first.capacity, 204800)
  assert.equal(first.source, 'Node OS')
  assert.equal(first.evidence, 'live')
  ms = 9999
  const cached = await sample()
  assert.equal(cached.pressureAt, first.pressureAt)
  assert.equal(cached.pressure, 'normal')
  for (const expected of ['warning', 'critical', null]) {
    ms += 10000
    assert.equal((await sample()).pressure, expected)
  }
})

test('unavailable inputs are isolated, pressure failures are throttled and errors omitted', async () => {
  let checks = 0
  const fail = () => { throw new Error('sentinel') }
  const sample = createHostSampler({
    cpus: fail, disk: fail, pressure: () => { checks++; fail() },
  })
  await sample()
  const host = await sample()
  assert.equal(checks, 1)
  for (const key of ['cpu', 'pressure', 'pressureAt', 'capacity', 'available']) {
    assert.equal(host[key], null)
  }
  assert.ok(host.rss > 0 && host.total > 0 && host.free >= 0)
  assert.ok(Number.isFinite(Date.parse(host.observedAt)))
  assert.doesNotMatch(JSON.stringify(host), /sentinel/)
})
