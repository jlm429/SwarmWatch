import os from 'node:os'
import { statfs } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

async function readPressure() {
  if (process.platform !== 'darwin') return null
  const { stdout } = await promisify(execFile)(
    '/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'],
    { cwd: '/', env: {}, timeout: 500, maxBuffer: 128 },
  )
  return stdout
}

function cpuPercent(before, after) {
  if (!after?.length || before?.length !== after.length) return null
  let total = 0
  let idle = 0
  for (const [i, { times }] of after.entries()) {
    for (const key of ['user', 'nice', 'sys', 'idle', 'irq']) {
      const delta = times[key] - before[i].times[key]
      if (!Number.isFinite(delta) || delta < 0) return null
      total += delta
      if (key === 'idle') idle += delta
    }
  }
  return total ? 100 * (total - idle) / total : null
}

function optional(read) {
  try { return read() } catch { return null }
}

export function createHostSampler({
  now = () => performance.now(), cpus = os.cpus, usage = process.cpuUsage,
  disk = () => statfs('/'), pressure = readPressure,
} = {}) {
  let previous, pending
  let pressureChecked = -Infinity
  let level = null
  let pressureAt = null

  async function collect() {
    const ms = now()
    const observedAt = new Date().toISOString()
    const cores = optional(cpus)
    const { user, system } = usage()
    const micros = user + system
    const cpu = cpuPercent(previous?.cores, cores)
    const serviceCpu = previous && ms > previous.ms && micros >= previous.micros
      ? (micros - previous.micros) / (ms - previous.ms) / 10
      : null
    previous = { ms, micros, cores }

    if (ms - pressureChecked >= 10_000) {
      pressureChecked = ms
      const code = await Promise.resolve().then(pressure).catch(() => null)
      switch (code?.trim()) {
        case '1': level = 'normal'; break
        case '2': level = 'warning'; break
        case '4': level = 'critical'; break
        default: level = null
      }
      pressureAt = level ? observedAt : null
    }
    const fs = await Promise.resolve().then(disk).catch(() => null)
    return {
      observedAt, source: 'Node OS', evidence: 'live',
      cpu, serviceCpu, rss: process.memoryUsage.rss(),
      free: optional(os.freemem), total: optional(os.totalmem),
      available: fs && fs.bavail >= 0 ? fs.bavail * fs.bsize : null,
      capacity: fs && fs.blocks > 0 ? fs.blocks * fs.bsize : null,
      pressure: level, pressureAt,
    }
  }

  return () => pending ??= collect().finally(() => { pending = null })
}
