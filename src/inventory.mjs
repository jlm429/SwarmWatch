import { lstat, opendir, realpath } from 'node:fs/promises'
import { dirname, join, sep } from 'node:path'

const privateName = /^(?:\.env(?:\..*)?|\.(?:aws|ssh|gnupg|azure|kube|docker|codex|claude|beads)|(?:.*[-_.])?(?:credentials?|secrets?|tokens?|api[-_]?keys?|service[-_]?accounts?)(?:[-_.].*)?|.*\.(?:pem|key|p12|pfx))$/i

// Roots are canonical, disjoint directories validated at registration.
// One shared budget and inode set cover all categories in a project.
export async function inventory(roots, { maxEntries = 20000, maxMs = 2000 } = {}) {
  const deadline = performance.now() + maxMs
  const expired = () => maxEntries <= 0 || performance.now() >= deadline
  const seen = new Set()
  const rows = []
  for (const { kind, path, task = null } of roots) {
    const row = { kind, task, bytes: 0, allocated: 0, partial: false, worktrees: null, locked: null }
    rows.push(row)
    if (expired() || path.split(sep).some(name => privateName.test(name))) {
      row.partial = true
      continue
    }

    const git = join(path, '.git')
    const registrations = join(git, 'worktrees')
    const markers = new Set()
    const locks = new Set()
    let gitVisible = false
    let gitError = false
    function skip(file) {
      row.partial = true
      if (file === path || file === git || file === registrations || file.startsWith(registrations + sep)) {
        gitError = true
      }
    }

    const stack = [path]
    let device
    while (stack.length && !expired()) {
      const dir = stack.pop()
      try {
        // Recheck queued paths in case a directory was replaced during the scan.
        if (await realpath(dir) !== dir) {
          skip(dir)
          continue
        }
        const parent = await lstat(dir, { bigint: true })
        device ??= parent.dev
        if (!parent.isDirectory() || parent.dev !== device) {
          skip(dir)
          continue
        }
        if (dir === git && kind === 'project') gitVisible = true
        for await (const entry of await opendir(dir)) {
          if (expired()) {
            skip(dir)
            break
          }
          maxEntries--
          const file = join(dir, entry.name)
          if (privateName.test(entry.name) || entry.isSymbolicLink()) {
            skip(file)
            continue
          }
          const stat = await lstat(file, { bigint: true }).catch(() => null)
          if (!stat || stat.dev !== device || stat.isSymbolicLink()) {
            skip(file)
          } else if (stat.isDirectory()) {
            stack.push(file)
          } else if (stat.isFile()) {
            if (dirname(dir) === registrations) {
              if (entry.name === 'gitdir') markers.add(dir)
              if (entry.name === 'locked') locks.add(dir)
            }
            const key = stat.dev + ':' + stat.ino
            if (seen.has(key)) continue
            seen.add(key)
            row.bytes += Number(stat.size)
            row.allocated += Number(stat.blocks) * 512
          } else {
            skip(file)
          }
        }
      } catch {
        skip(dir)
      }
    }
    if (stack.length) row.partial = true
    if (gitVisible && !gitError && !stack.length) {
      row.worktrees = markers.size
      row.locked = [...markers].filter(dir => locks.has(dir)).length
    }
  }
  return { observedAt: new Date().toISOString(), partial: rows.some(row => row.partial), rows }
}
