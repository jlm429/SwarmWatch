# SwarmWatch service inventory

| Component | Responsibility | Boundary |
| --- | --- | --- |
| `server.mjs` | Loopback HTTP service and bundled dashboard | Exact routes, local assets, registered aliases and observer switches |
| `cli.mjs` | Foreground service lifecycle, registration and navigation | Owner-private registry and Unix control socket, independent of manual instances |
| `src/registry.mjs` | Shared validation for managed and external profiles | Explicit disjoint roots, bounded JSON reads, last checked heartbeat |
| `src/status.mjs` | In-memory project status summaries | Used by CLI and HTTP. No extra filesystem reads or reader activation |
| `src/supervise.mjs` and `src/observer/` | Optional isolated Codex readers | Explicit enablement, up to three readers, cleared on stop |
| `src/host.mjs` and `src/inventory.mjs` | Host sampling and bounded on-demand scans | No cleanup or repository writes |
| `src/workflow.mjs`, `src/agents.mjs` and `src/projects.mjs` | Recorded snapshots, heartbeats and demo fixtures | No agent control or BEADS invocation |
| `public/` | Local browser view and shared status labels | Selection is independent of enabled readers |

See the [operations guide](docs/operations.md) and [CLI guide](docs/cli.md).
