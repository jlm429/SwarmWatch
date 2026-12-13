# Using SwarmWatch from another checkout

The CLI uses Node 26 and Git. It runs locally in a terminal, including a Codex terminal with shell access. The current implementation uses Unix sockets. macOS is tested. Linux browser opening needs `xdg-open` or the printed link. Native Windows is unverified.

## Set up this shell

In the SwarmWatch checkout, define a shortcut for this shell. It makes no permanent changes.

```sh
SWARMWATCH_CLI="$PWD/cli.mjs"
swarmwatch() { node "$SWARMWATCH_CLI" "$@"; }
```

If a demo is already on port 4317, stop it with Ctrl+C first. From the checkout you want to track, choose a short, non-sensitive alias.

```sh
swarmwatch register pilot
swarmwatch list
swarmwatch start
```

Start runs in the foreground. In a second shell with the same shortcut, from any subdirectory of that checkout, run the following commands.

```sh
swarmwatch status
swarmwatch open
```

Use `swarmwatch open pilot --print` to get a link without launching a browser. A Codex session can invoke the same script by absolute path. Shell functions are not automatically inherited by other sessions. No Codex command or plugin is installed.

## Registration and health

- **Selected** means the current browser view. A link ends in the project alias, for example [pilot](http://127.0.0.1:4317/#pilot). The browser title and heading identify the selection.
- **Registered** means an explicit checkout mapping exists. Use **Manage projects** to see registrations, select a project and find setup instructions. Only the CLI changes its own registrations. The browser never accepts filesystem paths.
- **Enabled** means a reader is running or retrying. **Live** means a recent observation exists. **Disconnected**, **stale** and **unchecked** cannot establish inactivity. An unconfigured checkout can still provide on-demand disk inventory. Workflow data requires a separate [snapshot](workflow-format.md).
- **Active** counts observed active threads. Waiting and idle are separate. Native coverage is partial. For externally managed heartbeats the directory shows the last checked sample, which expires after 15 seconds. Select that project for a fresh read.
- Switching views preserves existing readers. At most three Codex readers can run together. A fourth request leaves all three intact. A reader has its own memory and polling costs. Closing a tab leaves readers enabled.

## Commands

| Command | Purpose |
| --- | --- |
| `register ALIAS [--codex]` | Register the current checkout while stopped. The optional flag makes it eligible for observation. |
| `remove ALIAS` | Remove the mapping while stopped, even if the checkout has disappeared. The checkout and snapshots are untouched. Retained snapshots block alias reuse. Choose a new alias. |
| `list` | Show aliases and available monitoring states. |
| `status [ALIAS]` | Check one registration. Without an alias, resolve the current checkout. |
| `open [ALIAS] [--print]` | Open or print a project link for the running managed service. |
| `start [--observer-socket SOCKET]` | Run the managed dashboard. All readers start off. |
| `stop` | Shut down this user's managed instance and its readers. Ctrl+C also works. |
| `doctor` | Check service ownership, registry paths, observer dependency when enrolled and reader health. A busy port alone does not identify a managed service. |

For live Codex, first follow the [dependency and privacy guidance](codex-observer.md). Register using `--codex`, then start with an explicitly approved existing canonical socket. Choose **Enable live monitoring** for that project. To change eligibility, stop, remove the alias, then register it again with the desired options and a fresh alias if prior snapshots remain. Every restart requires re-enabling readers.

## Identity and storage

The CLI asks Git for the working tree top level and resolves the physical path. It ignores ambient Git directory overrides. A subdirectory or symlink to the same checkout resolves to that checkout. Linked worktrees have separate roots even though they share Git history. Register each distinct, non-overlapping root separately. A nested repository cannot be registered under a registered parent. No matching by remote URL, branch, folder name or common Git directory. A moved checkout needs re-registration. Reusing an old directory can change what is observed, so remove stale registrations first. Native Codex attribution still requires the exact daemon working directory.

The managed registry is `swarmwatch.json` inside the owner's private `.swarmwatch` directory under the home directory. It contains local paths. Never publish it. A private local control socket serializes registration and startup and handles status and stop. The CLI does not adopt a manually launched dashboard or modify its external registry. Keep those directories separate. Stop manual instances from their launching terminal. If a crash leaves a stale socket, verify the service has exited before manually clearing that socket. Long Unix socket paths can prevent startup.

Use trusted local checkouts and non-sensitive aliases. The loopback web server has no authentication. The native reader can receive sensitive content before filtering. The CLI does not infer tasks, read sessions or enable readers on open.
