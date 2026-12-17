import { reviewLabel } from './projection.mjs'
import { connect } from 'node:net'
import { lstat, realpath } from 'node:fs/promises'
import { dirname, isAbsolute } from 'node:path'
import { once } from 'node:events'
import WebSocket from 'ws'
import { suppress } from './suppress.mjs'

// Reduce replies inside the socket callback. Promises, page buffers and IPC never
// receive previews, turn bodies, names, error text or arbitrary metadata.
function selectReply(method, params, result) {
  if (method === 'initialize') return null
  if (!Array.isArray(result?.data) || result.data.length > 100) throw Error()
  const {data,nextCursor} = result
  if (method === 'thread/loaded/list') return {data,nextCursor}
  if (method === 'thread/turns/list') {
    return {data:data.slice(0,1).map(({status,durationMs,startedAt})=>({status,durationMs,startedAt}))}
  }
  if (method !== 'thread/list') throw Error()
  const ids = new Set(params.includedThreadIds)
  const counts = new Map()
  for (const t of data) counts.set(t?.id,(counts.get(t?.id) ?? 0)+1)
  const rows = [], rejected = []
  for (const t of data) {
    if (!ids.has(t?.id)) continue
    if (t.cwd !== params.cwd || counts.get(t.id) !== 1) {
      rejected.push(t.id)
      continue
    }
    const {id,cwd,projectId,parentThreadId,agentRole,model,reasoningEffort,status} = t
    const spawn = t.source?.subAgent?.thread_spawn
    let source = typeof t.source === 'string' ? t.source : null
    if (spawn && Object.keys(t.source).length === 1 && Object.keys(t.source.subAgent).length === 1) {
      const {parent_thread_id,agent_role} = spawn
      source = {subAgent:{thread_spawn:{parent_thread_id,agent_role}}}
    }
    const review = source?.subAgent ? reviewLabel(spawn.agent_path) : null
    rows.push({id,cwd,projectId,parentThreadId,source,agentRole,review,model,reasoningEffort,
      status:{type:status?.type,activeFlags:status?.activeFlags}})
  }
  return {data:rows,nextCursor,rejected}
}

// No default endpoint. Only explicit local sockets inside a private directory.
export async function openReader(path, notify, lost) {
  if (!isAbsolute(path) || await realpath(path) !== path) throw Error()
  const dir = await lstat(dirname(path))
  const socket = await lstat(path)
  if (!socket.isSocket() || socket.uid !== process.getuid() ||
      dir.uid !== process.getuid() || (dir.mode & 0o077)) throw Error()
  const ws = new WebSocket('ws://localhost/rpc', {
    createConnection: () => connect(path),
    perMessageDeflate: false, maxPayload: 1024 * 1024, handshakeTimeout: 2000
  })
  let serial = 0
  const requests = new Map()
  ws.on('error', () => ws.terminate())
  ws.on('close', () => {
    for (const {reject} of requests.values()) reject(Error())
    requests.clear()
    lost()
  })
  ws.on('message', (frame,binary) => {
    try {
      if (binary) throw Error()
      const obj = JSON.parse(frame.toString())
      // Never reply to server requests, even if their IDs collide with ours.
      if (obj.method) {
        if (obj.id == null && ['thread/status/changed','thread/closed','thread/tokenUsage/updated'].includes(obj.method)) {
          notify(obj.method,{threadId:obj.params?.threadId,
            totalTokens:obj.params?.tokenUsage?.total?.totalTokens})
        }
        return
      }
      const request = requests.get(obj.id)
      if (request) {
        if (obj.error) request.reject(Error())
        else request.resolve(selectReply(request.method,request.params,obj.result))
      }
    } catch { ws.terminate() }
  })
  await once(ws,'open')

  // Private RPC constructor. Neither the parent nor the browser supplies method names.
  function read(method,params) {
    const id = ++serial
    let timer
    return new Promise((resolve,reject) => {
      timer = setTimeout(() => reject(Error()), 2000)
      requests.set(id,{resolve,reject,method,params})
      ws.send(JSON.stringify({method,id,params}))
    }).finally(() => {
      clearTimeout(timer)
      requests.delete(id)
    })
  }
  try {
    await read('initialize',{
      clientInfo:{name:'swarmwatch',version:'0.1.0'},
      capabilities:{experimentalApi:true,optOutNotificationMethods:suppress}
    })
    ws.send(JSON.stringify({method:'initialized'}))
  } catch {
    ws.terminate()
    throw Error()
  }
  return {
    loaded: cursor => read('thread/loaded/list',{cursor,limit:100}),
    list: (cwd,ids,cursor,ancestorThreadId) => read('thread/list',{
      cwd, ancestorThreadId, includedThreadIds:ids, limit:100, cursor, modelProviders:[], archived:false,
      sourceKinds:['cli','vscode','exec','appServer','subAgent','subAgentThreadSpawn'],
      useStateDbOnly:true
    }),
    latest: threadId => read('thread/turns/list',{threadId,limit:1,sortDirection:'desc',itemsView:'notLoaded'}),
    close: () => ws.terminate()
  }
}
