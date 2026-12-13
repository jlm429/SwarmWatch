# Codex and Metaswarm integration options

**Research only, December 2026.** Keep the CLI as the common entry point. In a shell-enabled session the useful sequence is `status`, then `open --print` for the current checkout. An explicit alias is safer when the shell is in another worktree. Opening a view never enables monitoring. The [CLI guide](cli.md) covers setup. No extension, source change upstream, hook or automatic enrollment was added.

## Comparison

| Option | Experience and maintenance | Portability, privacy and overhead | Evidence and community value |
| --- | --- | --- | --- |
| Existing CLI | One local script, no model call required. Low cost. Works without installing anything into an agent. | Any shell-capable agent with local access. Unix control socket. On-demand subprocesses, explicit aliases and private local state. | Physical checkout binding for M3 and status of M4 readers. No new telemetry. Useful across tools. |
| Standalone [skill](https://developers.openai.com/codex/skills/) | Small optional instruction package for checking status and opening a link. Low effort, requires discovery and testing in each client. | Portable instructions where skills are supported. Local executable and sandbox access still required. Model context and shell permission costs. | Reuse exact CLI checks. No new evidence. Best first experiment if users want an explicit invocation inside an agent. Avoid automatic registration or enabling. |
| Codex [plugin](https://developers.openai.com/codex/plugins/) | Discoverable bundle for a skill, potentially other components. Medium packaging, versioning and distribution effort. | Codex client support varies. Installing instructions does not install a running local dashboard. Keep permissions narrow. | Same evidence as the CLI. Value for distribution if several integrations emerge. Premature for a single command. |
| Passive [App Server](https://developers.openai.com/codex/app-server/) reader | Already optional. No replacement terminal. Medium ongoing schema and regression cost. | Codex shared server and private Unix socket required. Separate bounded reader per project. Content can arrive before filtering. | Strongest available native M4 evidence, partial hierarchy. No authoritative M3 assignments. |
| Native [hooks](https://developers.openai.com/codex/hooks/) or a local tool server | Hooks can observe lifecycle boundaries. A tool server can provide explicit status tools. Medium to high configuration and compatibility burden. | Event payloads may contain conversation data. Hook failures can affect execution. A persistent tool server adds process cost and trust decisions. | Hooks might fill lifecycle gaps after isolated validation. A CLI wrapper alone adds no attribution. Defer both. |
| Optional upstream workflow contract | Higher coordination and schema maintenance cost. Smallest useful proposal is documentation, fixtures and a versioned projection. | OS and provider independent, optional and no SwarmWatch dependency. Publish only structured facts, no content or runtime queries. | Highest reusable M3 value. Could link M4 observations only where dispatchers supply verified execution references. Useful to dashboards, audit tools and other consumers. |

## What the existing native reader can prove

Checked the generated experimental Codex 0.177.3 ThreadListResponse, Thread and Turn schemas against the [existing projection](../src/observer/projection.mjs), [transport](../src/observer/transport.mjs) and already projected SwarmWatch observations. No transcript, raw prompt, session file, new daemon operation or additional subscription was used. Schema presence alone does not guarantee a populated field.

| Question | Native evidence | Display or next step |
| --- | --- | --- |
| Name or nickname | The optional native `agentNickname` is distinct from the thread title. Its candidate source is unknown. | Discard both. A local alias avoids exposing user text. Names cannot establish responsibilities. |
| Native agent type and identity | Spawn source, parent ID, `agentRole` and spawn role can establish a native relationship or role. | Show root/subagent and recognized native role when supplied. Aliases are temporary. Live rows can lack a recognized role. |
| Metaswarm role | A native role can resemble a workflow role. It does not prove who performed a review. | Require an explicit dispatcher mapping. Do not infer from model, alias, timing, nickname or instructions. |
| Current or last assignment, BEADS task and epic | No verified task reference in the approved fields. A thread preview is content. | A trusted heartbeat can carry a task ID. M3 records epic and task IDs. M4 needs a scoped link and assignment validity interval before associating either with a thread. |
| Phase, gate, review round | No authoritative workflow state in the native projection. | M3 has project-level milestone, gate, rounds and recorded reviewers. Do not assign a project gate to every running child. |
| Model, provider and effort | Thread settings include `model`, `modelProvider` and `reasoningEffort`. Provider identifiers may be custom. | Show allowlisted model and effort as configured. Provider is withheld. Actual routing needs explicit execution evidence. |
| State, duration and result | Loaded IDs, status flags, turn start, duration and outcome. | Distinguish active, idle, waiting, unknown and error. Ongoing time is elapsed wall time. Last-turn completion, interruption or failure is separate from permanent termination and task success. |
| Usage | Cumulative thread notifications observed after discovery. | Live coverage varied across trials and between parents and children. Never sum parent and child usage or convert gaps to zero. |

### Priority decision

[Functional role and assignment attribution](functional-roles.md) now comes first. Nickname display is out of scope.

## Upstream findings

Reviewed [Metaswarm main at 6ec05c3](https://github.com/dsifry/metaswarm/tree/6ec05c3cb67f1ef79fb4a7a17dfbbdd6a8b1659a) alongside installed 0.99.3. The [status skill](https://github.com/dsifry/metaswarm/blob/main/skills/status/SKILL.md) diagnoses installation and project configuration. The [delivery guide](https://github.com/dsifry/metaswarm/blob/main/guides/delivery-scope.md) describes per-gate history, review rounds and clarification handling. The [hook manifest](https://github.com/dsifry/metaswarm/blob/main/hooks/hooks.json) covers session start, compaction and prompt submission. None establishes a stable, content-free agent assignment feed. Do not ingest raw history, which can include findings and questions.

GitHub Discussions was disabled at review time. A targeted issue and PR search found relevant schema and recovery work. [#140](https://github.com/dsifry/metaswarm/issues/140) reports schema friction. [#132](https://github.com/dsifry/metaswarm/issues/132) highlights escalation representation. [#115](https://github.com/dsifry/metaswarm/issues/115) describes ambiguity when recovering pending decisions. These are reports, not accepted specifications. Preserve unresolved escalation separately from closure and never infer owner approval from reviewer votes.

**Deferred alternative after native identity research.** First validate [M3](workflow-format.md) against synthetic, explicitly supplied data. If a common gap remains, ask maintainers whether they want a small versioned projection with opaque project, run, task and parent references, observation time, phase, typed dependency, role, gate occurrence, round, explicit decision state and optional opaque dispatch link. Include unknowns and compatibility fixtures. Prefer a snapshot over an always-running event service. No mandatory emitter, OS calls, host metrics, provider IDs, prompts, free text, paths, raw session IDs or SwarmWatch dependency. Keep machine monitoring in SwarmWatch.

The [contribution guide](https://github.com/dsifry/metaswarm/blob/main/CONTRIBUTING.md) calls for a contribution branch on a fork, local plugin checks where relevant, well-formed Markdown and a clear PR description. A future upstream submission would need separate authorization. No maintained fork is necessary.
