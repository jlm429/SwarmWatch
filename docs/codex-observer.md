# M2.5 | Codex shared daemon observer

## Rollout

The adapter has passed isolated tests against Codex 0.177.3. It is **off by default**. The [limited live trial](verification.md#limited-live-trial) covered only SwarmWatch. No ongoing monitoring, additional project, or global configuration change was authorized. No hooks are installed. Continue launching Codex normally.

The observer can see a session only when the terminal uses the same shared App Server. Independent or embedded servers, a different socket, other worktree paths and unindexed sessions can be absent. A partial tree without matches cannot establish that nothing is running.

## Isolated setup

Use Node 26. The default dashboard has no package requirement. For the observer and full tests install the pinned package locally with `npm ci --prefix src/observer --ignore-scripts --no-audit --no-fund`. The only runtime package is [ws](https://github.com/websockets/ws), 8.23.2, MIT, with no required transitive packages. Keep the MIT notice when redistributing the package. The implementation uses the general Unix WebSocket discovery and reconciliation pattern studied in [Codex Agent Monitor](https://github.com/rushl/codex-agent-monitor). No application code from that tool or Agent View was imported.

Use a dedicated test server, an empty test home and a synthetic workspace. The Unix socket must already exist in a private directory owned by your account. SwarmWatch never discovers a socket, starts a daemon or falls back to a network endpoint. Use canonical absolute paths. In the external registry, explicitly select exactly one project directory per observed profile. The native observer and the existing heartbeat mode are mutually exclusive on that profile.

```json
[
  {
    "id": "pilot",
    "codex": true,
    "roots": [{"kind": "project", "path": "<PROJECT_ROOT>"}]
  }
]
```

Launch the dashboard with `node server.mjs --registry "$REGISTRY_DIR" --observer-socket "$OBSERVER_SOCKET"`. Use an unused dashboard port by stopping your previous dashboard first. The dashboard listens only on 127.0.0.1 port 4317. The selector contains only the two demos and registered aliases. Select the enrolled project and choose **Enable live monitoring** in Agent activity. This starts a project-specific worker. Switching tabs or projects does not stop it. **Disable live monitoring** stops the worker and clears the rows for all viewers. These local controls require a same-origin POST with a custom header. They never send Codex control operations. During connection loss, an unconfirmed switch can only request disabling. Confirm the off label after reconnection. Every service restart starts off. Use Enter or Space on a parent row to expand or collapse it. Stop the service with Ctrl+C. Restart without the socket option to disable observation. Removing the registry flag restores demo-only mode.

## Privacy boundary

**Preventing receipt** means the daemon omits data before transmitting it. The observer asks Codex to suppress all notification names identified in the 0.177.3 experimental schema except thread status, closure and usage. It asks for loaded IDs, narrows listing to those IDs and an exact registered working directory, requests indexed metadata only and asks for one recent turn with items omitted. These choices reduce what arrives. They do not enforce a complete field allowlist at the server.

**Filtering after receipt** means information may already be in the worker's memory. A thread listing can contain initial prompt previews, names and paths. Turn envelopes may include error text. Unsolicited messages, new notification types and cross-project events may reach the worker. No verified metadata-only subscription or read-only socket permission exists here. If the requirement is that no process may ever receive that content, do not connect the shared observer. Use a separate isolated server or a trusted upstream metadata feed instead.

The adapter discards raw fields in memory. There is no raw frame logging, transcript reading, database access, cache file or telemetry history. The worker receives an empty environment, no application credentials and no web requests. Its standard streams are ignored. The web process receives validated, fixed-shape rows over local IPC with per-project aliases, categorical settings, timestamps and counters. It independently checks the schema and ancestry. No prompt, message, error text, thread ID, path or raw role string is forwarded. No application writes conversation data. Codex's own normal history behavior and operating system memory management are outside SwarmWatch's control.

**Project scope** is an explicitly registered canonical directory. A profile includes matching root sessions in that directory, not just a selected terminal. Use distinct directories for projects. Registry paths may not overlap. Only loaded, indexed records with an exact directory match and a complete same-directory chain can enter the tree. Ambiguous, cyclic, duplicated or orphaned chains are excluded. Conflicting explicit daemon project IDs in a directory suppress its result. This check applies to the records visible in the bounded query. The dashboard serves all registered profiles to a trusted local user. This is project separation, not authentication or a separate OS sandbox.

## Protocol and failure isolation

The worker's only outgoing methods are `initialize`, `initialized`, `thread/loaded/list`, `thread/list` and `thread/turns/list`. Control operations, approval responses and arbitrary RPC forwarding are absent. The browser cannot supply a path, thread ID or method. The adapter never resumes, steers, unsubscribes, interrupts or terminates a user thread. Only its own socket and worker are closed.

When the ordinary project listing omits loaded IDs, the adapter searches for descendants under up to four verified roots with the same exact directory and only the missing loaded IDs. Later roots may have incomplete trees. Closed turn details are rechecked after 30 seconds even without a status notification. The adapter reads up to 100 loaded IDs, at most four pages per listing and six recent-turn queries per cycle, rotating across candidates. It refreshes about every eight seconds when quiet, coalescing events with at least 1.5 seconds between cycle starts. A one MiB message cap and two-second request deadlines bound reads. Failure of optional turn enrichment leaves missing fields. Discovery or transport failure ends the worker. The supervisor clears observations on exit, retries after one second with exponential backoff up to one minute and terminates its own worker after 20 seconds without a snapshot. Old observations expire after 15 seconds. The browser normally polls every two seconds when visible. There is no guarantee that every short transition will appear.

## Interpreting a row

| Field | Evidence and limitation |
| --- | --- |
| Identity | Aliases are local to a project and observation lifetime. Parent links need explicit daemon evidence. Reconnection can reassign aliases. |
| Activity | Active with no wait flag, idle, waiting for input, waiting for approval, error and unknown are separate states. Loaded alone never means active. Thread unload or last-turn completion cannot prove permanent termination. |
| Role | Only recognized native roles are displayed. A Metaswarm role embedded in instructions remains unavailable. No task assignment is guessed. |
| Design review task label | A recognized spawn task name supplies the original specialty and round. Anyone can choose that name. It cannot establish who assigned the task, whether the assignment changed or whether the review passed. |
| Model and reasoning effort | Recognized configured or persisted settings only. They do not prove actual execution or routing. Spawn detail and request bodies are excluded. |
| Wall time | Completed duration comes from the latest turn. In-progress elapsed time uses a reported start timestamp and the local clock, is approximate and may include waits. No duration is inferred from polling age. A completed turn does not certify a deliverable. |
| Tokens | The latest reported cumulative thread total replaces earlier values. No sums across generations, turns, parents or children. Updates before discovery or while disconnected can be lost. An absent event leaves the total unknown. |
| Resources | Host metrics and the web service's process metrics stay separate. The SwarmWatch RSS card excludes the optional worker. There is no reliable CPU or RSS breakdown per native agent. |

See the [App Server guide](https://learn.chatgpt.com/docs/app-server), [earlier feasibility study](runtime-feasibility.md) and [isolated verification](verification.md). Recheck the suppression list, settings and notification behavior before adopting a new Codex protocol version.

## Design review task labels

The local prototype recognizes the Task Mode convention proposed in [Metaswarm PR #141](https://github.com/dsifry/metaswarm/pull/141). The observer checks only the final segment of a scoped child's `source.subAgent.thread_spawn.agent_path` under `/root/`. It accepts `design_review_<specialty>_r<round>` with specialty `pm`, `architect`, `designer`, `security`, `ux` or `cto`, rounds 1 through 100 and an optional duplicate suffix from `_2` through `_9999`. These bounds are local safeguards.

The observer discards the path and suffix before returning the listing. Only a validated specialty and round can accompany the usual fields. No extra RPCs are needed. Unrecognized or absent paths leave the generic Subagent title unchanged. The dashboard shows any recognized native role separately. See the [isolated test](verification.md#design-review-task-labels).
