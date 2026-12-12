# Runtime telemetry feasibility at M2

The [M2.5 observer](codex-observer.md) supersedes the earlier implementation decision below. Isolated tests established partial shared-server visibility and confirmed the difference between receipt and filtering.

## Decision

SwarmWatch can receive a sanitized observation from a trusted producer. No verified, automatic, project-scoped feed from an existing Codex desktop session or Metaswarm 0.99.3 was found in this environment. The original M2 service never connected to either runtime. A running agent count remains unavailable by default. The [heartbeat contract](agent-format.md) lets an already authorized host publish only the fields it actually knows. No producer is installed.

## What the evidence supports

| Question | Available evidence | Limit |
| --- | --- | --- |
| Which agents are running? | Codex has thread status changes, and a supervising session can know its own delegated agents. | A loaded thread may be idle. An active thread can be waiting for approval or user input. Require explicit execution state and complete project coverage before counting. |
| Role and task | A spawned Codex agent can have an agentRole and parent thread. Metaswarm records reviewer roles. BEADS snapshots can record assignments. | Roles and assignments can outlive execution. Tie a task ID to a running agent only through an explicit dispatcher mapping. |
| Actual model | A host may see a resolved spawn model or a per-turn rerouting event. | Requested, configured and last persisted models cannot establish the model used for every turn. Only a producer with execution evidence can populate actualModel. |
| Execution time | A Codex turn can have a start time, completion time and durationMs. | Turn wall time can include waiting. Neither a Metaswarm review record nor heartbeat age measures active execution. Require a directly attributable duration. |
| CPU, memory and disk | SwarmWatch samples the host and its service. A producer could measure an isolated worker. | Shared app processes and remote model inference have no verified one-to-one mapping here. Never apportion host resource usage or disk inventory among agents. |
| Tokens | Thread usage notifications include last and total usage. | Require unambiguous execution scope. Do not sum cumulative events, assume parent and child accounting are independent, or infer subscription cost. |

## Checks and reproducibility

- Consulted the [official App Server guide](https://learn.chatgpt.com/docs/app-server) for thread lifecycle, loaded IDs, status changes, model rerouting and usage notifications. The guide describes events for a client of the relevant server. It does not give this dashboard a subscription to another client’s work.
- Inspected public protocol definitions generated with Codex CLI 0.177.3 using `codex app-server generate-json-schema --out <empty-temporary-directory>`. Checked ThreadLoadedListResponse, ThreadReadParams, ThreadReadResponse, ThreadStatusChangedNotification, TurnStartedNotification, ModelReroutedNotification and ThreadTokenUsageUpdatedNotification. Loaded IDs lack roles and task scope. Even without turns, a thread response can carry an initial message preview, a path and other private fields. Its model field describes configuration or persisted state. No field selection in the checked read parameters restricts output to approved telemetry. No session payloads were requested.
- Checked the installed Metaswarm 0.99.3 delivery guide and agent generation helper. Review records describe rounds and findings, and the helper resolves configured model choices. Neither establishes present activity. Transcript-based usage collection is excluded. See the upstream [delivery guide](https://github.com/dsifry/metaswarm/blob/main/guides/delivery-scope.md) for comparison. Installed versions can differ.
- The observer cannot safely turn these surfaces into an automatic runtime bridge by starting a second server, opening a privileged socket, scraping transcripts, reading process arguments or injecting hooks. Future work should validate a host-supported, metadata-only subscription with project binding, waiting states, disconnect and parent-child accounting on disposable runs first.

## BEADS and Git

A disposable BEADS 1.4.0 workspace returned an empty task list from `bd --sandbox --readonly list --all --json`. Before and after directory metadata comparison showed six paths changed or appeared/disappeared. This does not establish a task mutation or the cause of every change. It rules out promising a write-free polling path from that test. SwarmWatch accepts [sanitized snapshots](workflow-format.md) and never launches bd.

A disposable Git 2.54 repository with one locked linked worktree reported two working trees including the main checkout. The metadata scanner found the one linked registration and its lock without invoking Git. A registration does not prove that a directory still exists, is idle or can be removed.
