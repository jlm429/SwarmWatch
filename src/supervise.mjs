import { fork } from 'node:child_process'
import { validRows } from './observer/projection.mjs'

const disconnected = () => ({state:'disconnected',observedAt:null,rows:[]})

export function supervise(path, scopes) {
  const ids = new Set(scopes.map(s => s.id))
  const cache = new Map()
  let worker, retry, watchdog, stopped = false, backoff = 1000
  function launch() {
    if (stopped) return
    const child = fork(new URL('./observer/worker.mjs',import.meta.url),[],{
      env:{}, cwd:'/', silent:true, stdio:['ignore','ignore','ignore','ipc'],
      execArgv:['--max-old-space-size=48','--no-warnings']
    })
    worker = child
    function resetDeadline() {
      clearTimeout(watchdog)
      watchdog = setTimeout(() => child.kill('SIGKILL'),20000)
    }
    resetDeadline()
    child.on('message', message => {
      if (stopped || child !== worker) return
      const {id,observedAt,rows} = message ?? {}
      const age = Date.now()-Date.parse(observedAt)
      if (!ids.has(id) || !(age >= 0 && age < 15000) ||
          new Date(observedAt).toISOString() !== observedAt || !validRows(rows)) {
        cache.clear()
        child.kill()
        return
      }
      const {cpuMicros,uptimeMs,rss} = message.resources ?? {}
      if (![cpuMicros,uptimeMs,rss].every(value => Number.isSafeInteger(value) && value >= 0)) return
      cache.set(id,{state:'live',observedAt,rows,resources:{cpuMicros,uptimeMs,rss}})
      resetDeadline()
    })
    child.on('error', () => child.kill())
    const started = Date.now()
    child.once('close', () => {
      cache.clear()
      clearTimeout(watchdog)
      if (stopped) return
      if (Date.now()-started > 30000) backoff = 1000
      retry = setTimeout(launch,backoff)
      backoff = Math.min(backoff*2,60000)
    })
    child.send({path,scopes})
  }
  if (ids.size) launch()
  return {
    read(id) {
      if (!ids.has(id)) return undefined
      const value = cache.get(id)
      if (!value) return disconnected()
      const age = Date.now()-Date.parse(value.observedAt)
      return age >= 0 && age < 15000 ? value : {state:'stale',observedAt:value.observedAt,rows:[]}
    },
    stop() {
      stopped = true
      clearTimeout(watchdog)
      clearTimeout(retry)
      cache.clear()
      worker?.kill()
    }
  }
}

// Only profiles explicitly enrolled at launch can create a local reader.
// No state survives a service restart or disabling the reader.
export function monitoring(path, scopes, launch = supervise) {
  const enrolled = new Map(scopes.map(scope => [scope.id,scope]))
  const running = new Map()
  return {
    read(id) {
      if (!enrolled.has(id)) return undefined
      return running.get(id)?.read(id) ?? {state:'off',observedAt:null,rows:[]}
    },
    set(id,enabled) {
      const scope = enrolled.get(id)
      if (!scope) return false
      if (enabled && !running.has(id)) {
        if (running.size >= 3) return 'capacity'
        running.set(id,launch(path,[scope]))
      }
      if (!enabled) {
        running.get(id)?.stop()
        running.delete(id)
      }
      return true
    },
    stop() {
      for (const reader of running.values()) reader.stop()
      running.clear()
    }
  }
}
