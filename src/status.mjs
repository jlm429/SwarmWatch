// Summarize observations without starting a worker or opening any project files.
export function statuses(registry, observer) {
  return (registry?.ids ?? []).map(id => {
    const native = observer?.read(id)
    const feed = native ?? registry.heartbeat?.(id)
    const mode = native ? 'Codex' : feed ? 'Heartbeat' : 'None'
    if (!feed) {
      const configured = registry.scopes?.some(scope=>scope.id === id)
      return {id,mode,state:configured ? 'socket unavailable' : 'unconfigured'}
    }
    if (feed.state !== 'live') return {id,mode,state:feed.state}
    const counts = {active:0,waiting:0,idle:0,unknown:0}
    for (const {status} of feed.rows) {
      if (status === 'active' || status === 'running') counts.active++
      else if (status === 'input' || status === 'approval') counts.waiting++
      else if (status === 'idle') counts.idle++
      else counts.unknown++
    }
    return {id,mode,state:'live',...counts}
  })
}
