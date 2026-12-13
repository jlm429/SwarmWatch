import { statuses } from './src/status.mjs'
import { createServer as httpServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { createHostSampler } from './src/host.mjs'
import { registry as loadRegistry } from './src/registry.mjs'
import { monitoring } from './src/supervise.mjs'
import { project, exampleTree } from './src/projects.mjs'

const types = {
  '/': 'text/html',
  '/icon.svg': 'image/svg+xml',
  '/app.js': 'text/javascript',
  '/style.css': 'text/css'
}

function bundledAssets() {
  return Object.fromEntries(Object.keys(types).map(path => {
    const name = path === '/' ? '/index.html' : path
    return [path, readFileSync(new URL('./public' + name, import.meta.url))]
  }))
}

export function createServer({ registry, observer, sample = createHostSampler(), assets = bundledAssets() } = {}) {
  let pending
  let next = 0
  function host() {
    if (performance.now() >= next) {
      next = Infinity
      let timer
      const deadline = new Promise(resolve => {
        timer = setTimeout(() => resolve(null), 1000)
      })
      const reading = Promise.resolve().then(sample).catch(() => null)
      pending = Promise.race([reading, deadline])
      reading.then(value => {
        clearTimeout(timer)
        pending = Promise.resolve(value)
        next = performance.now() + 2000
      })
    }
    return pending
  }

  const server = httpServer({ headersTimeout: 5000, requestTimeout: 10000 }, async (req, res) => {
    const authority = '127.0.0.1:' + server.address()?.port
    const { origin, host: requested, 'sec-fetch-site': site } = req.headers
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'")
    if (requested !== authority || (origin !== undefined && origin !== 'http://' + authority)
        || (site && !['none', 'same-origin'].includes(site))) {
      return res.writeHead(403).end()
    }
    const control = /^\/api\/([a-z0-9-]+)\/observer\/(enable|disable)$/.exec(req.url)
    if (control && req.method === 'POST') {
      if (origin !== 'http://' + authority || req.headers['x-swarmwatch'] !== 'observer' ||
          (site && site !== 'same-origin') || req.headers['transfer-encoding'] ||
          Number(req.headers['content-length'] ?? 0) !== 0) return res.writeHead(403).end()
      try {
        const result = observer?.set?.(control[1],control[2] === 'enable')
        if (result === 'capacity') return res.writeHead(429).end()
        if (!result) return res.writeHead(404).end()
        return res.writeHead(200).end()
      } catch {
        return res.writeHead(503).end()
      }
    }
    if (req.method !== 'GET') return res.writeHead(405, { Allow: 'GET' }).end()
    if (Object.hasOwn(types, req.url) && Object.hasOwn(assets, req.url)) {
      return res.writeHead(200, { 'Content-Type': types[req.url] + '; charset=utf-8' }).end(assets[req.url])
    }
    const json = value => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(value))
    const demos = ['alpha','beta']
    if (req.url === '/api/projects') return json([...demos, ...registry?.ids ?? []])
    if (req.url === '/api/projects/status') return json(statuses(registry,observer))
    const match = /^\/api\/([a-z0-9-]+)(\/inventory)?$/.exec(req.url)
    if (!match) return res.writeHead(404).end()
    const [,id,scan] = match
    if (demos.includes(id) && !scan) return json({
      project:project(id),host:await host(),observer:id === 'alpha' ? exampleTree : undefined
    })
    if (!registry?.ids.includes(id)) return res.writeHead(404).end()
    try {
      if (scan) {
        if (req.headers['x-swarmwatch'] !== 'inventory') return res.writeHead(403).end()
        const result = await registry.scan(id)
        return result ? json(result) : res.writeHead(503).end()
      }
      const [snapshot,reading] = await Promise.all([registry.read(id),host()])
      return json({...snapshot,host:reading,observer:observer?.read(id)})
    } catch {
      res.writeHead(503).end()
    }
  })
  server.maxConnections = 32
  server.maxRequestsPerSocket = 100
  return server
}

if (import.meta.main) {
  let registry
  if (process.argv.length > 2) {
    if (process.argv[2] !== '--registry' || !(process.argv.length === 4 ||
        (process.argv.length === 6 && process.argv[4] === '--observer-socket'))) {
      console.error('Usage: node server.mjs [--registry /absolute/directory [--observer-socket /explicit/socket]]')
      process.exit(1)
    }
    try {
      registry = await loadRegistry(process.argv[3])
    } catch {
      console.error('Cannot open registry. Check the directory, project IDs and distinct scan roots.')
      process.exit(1)
    }
  }
  const socket = process.argv[5]
  if (socket && !registry?.scopes.length) {
    console.error('No project enabled for Codex observation.')
    process.exit(1)
  }
  const observer = socket ? monitoring(socket,registry.scopes) : undefined
  const server = createServer({registry,observer})
  server.once('close', () => observer?.stop())
  server.on('error', error => {
    console.error(error.code === 'EADDRINUSE' ? 'Port 4317 is busy.' : 'Cannot start local server.')
    process.exitCode = 1
  })
  server.listen(4317, '127.0.0.1', () => {
    console.log('SwarmWatch  http://127.0.0.1:4317')
  })
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => {
    server.close()
    server.closeAllConnections()
  })
}
