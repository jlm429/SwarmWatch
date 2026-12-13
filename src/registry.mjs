import { constants } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { agents } from './agents.mjs'
import { inventory } from './inventory.mjs'
import { workflow } from './workflow.mjs'

const kinds = ['project','workspace','worktree','build','cache','experiment']
const limit = 256 * 1024

function check(ok) {
  if (!ok) throw Error('Invalid local input')
}

async function directory(path) {
  check(typeof path === 'string' && isAbsolute(path) && path !== '/' && resolve(path) === path)
  check(path !== homedir() && !/^\/[^/]+$|^\/Users\/[^/]+$|^\/private\/(tmp|var)$|^\/(System|dev|proc|sys)(\/|$)/i.test(path))
  check(!/(^|\/)(\.env(\.|\/|$)|\.ssh|\.aws|\.codex|\.gnupg|credentials|service[-_]?account)/i.test(path))
  check(await realpath(path) === path && (await stat(path)).isDirectory())
}

async function input(dir, file) {
  check(await realpath(dir) === dir)
  const stream = await open(join(dir, file), constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW)
  try {
    const info = await stream.stat()
    check(info.isFile() && info.nlink === 1 && info.size <= limit)
    const bytes = Buffer.alloc(info.size)
    const read = await stream.read(bytes)
    check(read.bytesRead === info.size)
    return JSON.parse(bytes.toString())
  } finally {
    await stream.close()
  }
}

// Share each outstanding operation, including when its consumer has timed out.
function bounded(run, ms, fallback) {
  let pending
  return () => {
    if (pending) return pending
    let timer
    const deadline = new Promise(resolve => { timer = setTimeout(() => resolve(fallback),ms) })
    const work = run().catch(() => fallback).finally(() => {
      clearTimeout(timer)
      pending = null
    })
    return pending = Promise.race([work,deadline])
  }
}

function sources(dir, id, enabled) {
  const records = bounded(() => input(dir,id+'.workflow.json'),500,null)
  const feed = bounded(async () => {
    try {
      return await input(dir,id+'.agents.json')
    } catch (error) {
      return error.code === 'ENOENT' ? null : {}
    }
  },500,{})
  return async () => {
    const [snapshot, heartbeat] = await Promise.all([records(),enabled ? feed() : null])
    const project = workflow(snapshot,id) ?? {id, unavailable:true}
    return {project, agents:agents(heartbeat,id)}
  }
}

export async function registry(dir) {
  await directory(dir)
  return profilesRegistry(dir,await input(dir,'swarmwatch.json'))
}

export async function profilesRegistry(dir,profiles) {
  await directory(dir)
  check(Array.isArray(profiles) && profiles.length > 0 && profiles.length <= 16)
  const entries = new Map()
  const scopes = []
  const paths = [dir.toLowerCase()]
  let busy = false
  for (const {id,roots = [],agents:enabled = false,codex = false} of profiles) {
    check(typeof id === 'string' && /^[a-z][a-z0-9-]{0,23}$/.test(id))
    check(!['alpha','beta','projects'].includes(id) && !entries.has(id))
    check(typeof enabled === 'boolean' && Array.isArray(roots) && roots.length <= 12)
    for (const {path,kind,task} of roots) {
      check(kinds.includes(kind))
      check(task === undefined || (typeof task === 'string' && /^[a-z0-9][a-z0-9_.-]{0,63}$/i.test(task)))
      await directory(path)
      const key = path.toLowerCase()
      check(!paths.some(p => p === key || p.startsWith(key+'/') || key.startsWith(p+'/')))
      paths.push(key)
    }
    check(typeof codex === 'boolean')
    if (codex) {
      const projects = roots.filter(root => root.kind === 'project')
      check(!enabled && projects.length === 1)
      scopes.push({id,cwd:projects[0].path})
    }
    const scan = bounded(async () => {
      if (busy) return null
      busy = true
      try {
        for (const root of roots) await directory(root.path)
        return await inventory(roots)
      } finally {
        busy = false
      }
    },5000,null)
    entries.set(id,{enabled,read:sources(dir,id,enabled),scan,canScan:roots.length>0,until:0})
  }
  return {
    ids:[...entries.keys()], scopes,
    heartbeat(id) {
      const item = entries.get(id)
      if (!item?.enabled) return
      const feed = item.last
      if (!feed) return {state:'unchecked'}
      if (feed.state === 'live' && Date.now()-Date.parse(feed.observedAt)>15000) return {state:'stale'}
      return feed
    },
    async read(id) {
      const item = entries.get(id)
      if (!item) return null
      const result = await item.read()
      if (item.enabled) item.last = result.agents
      return {...result,canScan:item.canScan}
    },
    async scan(id) {
      const item = entries.get(id)
      if (!item?.canScan) return null
      if (performance.now() >= item.until) {
        if (busy) return null
        item.until = performance.now()+60000
        item.result = item.scan()
      }
      return item.result
    }
  }
}
