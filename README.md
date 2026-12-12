# SwarmWatch

SwarmWatch is a local, read-only dashboard for developers supervising Metaswarm projects. It helps answer three questions. What needs my decision? Which agents are actually working? What is using machine resources?

The long-term goal is a single view across projects that connects resource use and review effort to verified work. **The current release covers M1 through M2.5.** It shows one project at a time. See the [roadmap](docs/roadmap.md) for planned work and [verification notes](docs/verification.md) for measured results.

## Install and launch

The tested baseline is macOS with Node.js 26 and npm. The default dashboard uses Node built-ins. No build, database, account or Codex connection is required.

```sh
git clone https://github.com/jlm429/SwarmWatch.git
cd SwarmWatch
node server.mjs
```

Open [http://127.0.0.1:4317/](http://127.0.0.1:4317/) using that exact address. Stop with Ctrl+C. Restart after changing registration or code. If the port is busy, check for an existing dashboard.

Alpha and Beta contain **synthetic** task data. Alpha shows a pending owner decision despite completed tasks and a passing review. Its expandable agent hierarchy is also synthetic. Beta shows a blocker and prerequisite. Host and dashboard resource measurements are **real** in both demos.

### Optional observer and full tests

From the repository root, install the pinned WebSocket dependency and run the suite. The tests use temporary fixtures and a simulated local daemon.

```sh
npm ci --prefix src/observer --ignore-scripts --no-audit --no-fund
node --test
```

## Capabilities and architecture

| Component | Responsibility |
| --- | --- |
| Browser in `public/` | Switch projects, inspect task progress, review rounds, blockers, missing prerequisites and owner decisions. Expand agent branches with Enter or Space. |
| `server.mjs` | Serve bundled assets and scoped JSON on loopback. Share host samples, reject unexpected origins and accept local observer controls only for enrolled projects. |
| `src/registry.mjs`, workflow and agent readers | Validate external profiles, project snapshots and optional heartbeats. Project approved fields into memory. SwarmWatch never launches BEADS or executes project code. |
| `src/host.mjs` and `src/inventory.mjs` | Measure host and service resources. Inspect registered disk roots on demand without opening repository file contents. |
| `src/supervise.mjs` and `src/observer/` | Supervise a separate optional reader for each enabled project. Filter daemon replies, check ancestry and forward validated observations through local IPC. Clear stale rows on loss of contact. |

The dashboard has no cleanup or session-control actions. Local enable and disable requests change only the observer. The service keeps no durable telemetry history.

## Optional Codex observer

Continue using Codex normally. The session must already be visible on the specified shared App Server. Review the [protocol and privacy boundary](docs/codex-observer.md) before enabling it.

1. Install the optional dependency above. Create an external registry as described below. Set `"codex": true` on a profile with exactly one project root and omit `agents`.
2. Set the shell variables `REGISTRY_DIR` and `OBSERVER_SOCKET` to the canonical absolute directory and existing private Unix socket respectively. These are command arguments, not automatic discovery. Stop any previous dashboard first.
3. Run `node server.mjs --registry "$REGISTRY_DIR" --observer-socket "$OBSERVER_SOCKET"`.
4. Select the enrolled project. Under **Agent activity**, choose **Enable live monitoring**. Use **Disable live monitoring** to disconnect and clear the tree. Changing projects or closing the tab leaves the reader running. Restarting the server turns every reader off.

### Native telemetry and privacy limits

- **Coverage.** Only loaded, indexed threads with an exact project directory and verified ancestry qualify. Independent servers, other worktrees, deeper or short-lived agents and records beyond query limits can be missed. A partial tree cannot prove inactivity. Idle and terminated are different states. Wait flags distinguish input and approval from active work.
- **Attribution.** Role and task links may be absent. Native model and reasoning effort are configured or saved settings. They cannot establish actual execution, routing or cost. No assignment is inferred from prompts. Turn wall time includes waits. Ongoing elapsed time is approximate.
- **Tokens.** Only an observed cumulative thread total is shown. Earlier or disconnected events may be lost. The isolated fixture produced a token count, while the live trial did not. Missing usage stays unavailable. Parent and child totals may overlap.
- **Privacy.** Suppressing known notifications and requesting omitted turn items reduces receipt. The daemon can still send previews, paths, error details or unrelated events. The reader discards unwanted fields in memory without forwarding, logging or saving conversation content. This is filtering after receipt. If transient receipt is unacceptable, leave the reader disabled.
- **Resources.** Host readings cannot be assigned to a project or native agent. Containers, independent model costs and historical comparisons are outside this release. The service RSS display excludes the optional worker. See the [live trial](docs/verification.md#limited-live-trial) for separate worker measurements.

## Register local projects

Create a dedicated, trusted directory outside all monitored trees. Set `REGISTRY_DIR` to its absolute path. After creating the registry, run `node server.mjs --registry "$REGISTRY_DIR"` for snapshot mode. Use canonical paths without symlinks. The directory contains a file named `swarmwatch.json`. Example with two project aliases and optional scan targets follows.

```json
[
  {
    "id": "pilot",
    "agents": true,
    "roots": [
      {"kind": "project", "path": "<PROJECT_ROOT>"},
      {"kind": "worktree", "path": "<WORKTREE_ROOT>", "task": "A-13"},
      {"kind": "cache", "path": "<CACHE_ROOT>"}
    ]
  },
  {"id": "second"}
]
```

Replace placeholders with existing local directories or omit roots. Up to 16 projects are supported. IDs begin with a lowercase letter and use up to 24 lowercase letters, digits or hyphens. The names alpha, beta and projects are reserved. The browser receives projected records and measurements without registered paths. Removing a profile and restarting stops observation.

- **Recorded workflow.** Supply `pilot.workflow.json` following the [snapshot format](docs/workflow-format.md). Provide direct tasks, unresolved prerequisite edges, review rounds and explicit decisions. No raw exports, descriptions or logs. The workflow reader uses fixed filenames only and never starts BEADS.
- **Active agents.** Set agents to true only with a trusted producer publishing `pilot.agents.json` following the [heartbeat format](docs/agent-format.md). Roster entries expire after 15 seconds. A recorded assignment, configured model or loaded thread cannot prove activity. See [runtime feasibility](docs/runtime-feasibility.md).
- **Files.** Publish sanitized JSON atomically as regular files up to 256 KiB, without links. Keep the directory private to your account. Do not put secrets or identifying information in aliases, model names or task IDs. The dashboard trusts the local producer and cannot authenticate its claims.

## Disk inventory

Select **Measure disk usage** for a registered project. Specify up to 12 disjoint directory roots per profile across project, worktree, workspace, build, experiment and cache categories. List specific output directories separately only when their parent is outside the scan. Results follow registry order. An optional task links the row to recorded completion state. Register linked worktree directories explicitly to measure them. Git registration counts come from administrative metadata under the main project root.

The scanner reads metadata only, skips links, sensitive names and other devices, and counts hard links once per project against the first root. It checks a shared 20,000-entry or two-second budget between operations. Partial totals can omit files. One scan runs at a time, results are cached for one minute, and a blocked filesystem operation may outlast the response deadline. Use stable trusted local paths. Concurrent filesystem changes can affect consistency. Allocation from block counts is estimated. Shared storage prevents a reliable deletion forecast. There is no cleanup action.

## Interpreting measurements

The selected view polls about every two seconds while visible. Host samples are shared across clients. CPU needs two samples. Host usage averages all cores. Service usage measures the Node process relative to one core and RSS excludes helpers and browsers. Free and total RAM are separate from macOS pressure. The optional fixed sysctl query runs at most every ten seconds, with a 500 ms timeout. Denied or unknown pressure stays unavailable. Available disk describes the root filesystem.

Disk allocation and ongoing turn time are estimates. Recorded time belongs to the workflow event. Checked time belongs to the read. A lost connection marks previous readings stale and hides active rows. A host failure can leave project records fresh. Switching clears the prior project. Unavailable values never count as measured zero.

Use a trusted single-user computer. The loopback service has no authentication. Other local processes can read the projected data. Keep registrations, exports, socket paths, sessions and local BEADS state outside version control. Treat every producer as trusted. No remote traffic, durable metrics, repository writes, shell commands or project scripts are needed.

[Design](docs/plans/m1-design.md) · [M2 scope](docs/plans/m2.md) · [Verification](docs/verification.md)
