# First priority before M3 | Who is doing what?

**Current direction.** Validate portable task labels first. Keep the [native specialist investigation](handoffs/handoff-2026-12-13-0320.md) and assignment prototype separate.

**Local prototype.** [Design review task labels](codex-observer.md#design-review-task-labels) now show the original specialty and round when a child follows the proposed PR #141 convention. This uses the existing listing. Current assignment, BEADS linkage and verified review outcomes remain open.

## Portable review labels

On December 17, 2026, [PR #141](https://github.com/dsifry/metaswarm/pull/141/files) was open. A three-way merge against [main at 42ff6b0](https://github.com/dsifry/metaswarm/blob/42ff6b03b0ef7bb92a74709c312f83774e54e847/skills/design-review-gate/SKILL.md#L49) reproduced one conflict at the start of Phase 1. Preserve the Antigravity read-only check alongside the naming guidance. The shell test merged cleanly. Neither that main revision nor installed 0.99.4 specifies the proposed task names.

**Proposal for the fork.** Keep one specialty and round per fresh Task Mode dispatch. Use the existing short description on hosts that display it, for example `Security design review (round 2)`. Where a native task name is purely a label, use `design_review_security_r2` with the existing collision rule. Codex V2 supports this in the isolated trial. Leave Team Mode, reviewer types, prompts, verdicts, permissions and unsupported calls unchanged. Avoid adding hooks, new files or runtime dependencies.

For [Claude Code](https://code.claude.com/docs/en/sub-agents#subagent-names), omit the optional Agent name. It can turn an interactive subagent into a teammate. A description can help users in the host UI. Its visibility in that UI requires a trial. [SubagentStart](https://code.claude.com/docs/en/hooks#subagentstart) identifies an agent and type, which can be shared across specialties. SwarmWatch has no Claude reader. Never ingest free-form descriptions to infer roles.

**Acceptance in disposable projects.** Run Security and Architecture concurrently, repeat Security in round 2 and exercise a duplicate within a round. Check what the host actually displays, and separately record what a read-only observer can verify. Exercise Claude with teams enabled and disabled, generic fallback, and unchanged Team Mode. Keep the six parallel calls and the Antigravity check covered by the upstream gate tests. The existing shell assertions check instruction text only.

**Other specialties.** A database agent needs its own declared role at dispatch. If extending beyond design review, agree on a small controlled vocabulary at the relevant dispatcher and verify host support first. Do not guess from a nickname, prompt or model.

## Evidence

- Installed Metaswarm 0.99.3 and the upstream [role roster](https://github.com/dsifry/metaswarm/blob/6ec05c3cb67f1ef79fb4a7a17dfbbdd6a8b1659a/guides/agent-coordination.md) separate the generic agent type from the specialist brief. All six [design reviewers](https://github.com/dsifry/metaswarm/blob/6ec05c3cb67f1ef79fb4a7a17dfbbdd6a8b1659a/skills/design-review-gate/SKILL.md) share one type. The three plan checks also share one type. An architect can use the planner type. Coder tiers, researchers and adversarial reviewers have more specific types, but an observed type still lacks a current work assignment.
- The [round history contract](https://github.com/dsifry/metaswarm/blob/6ec05c3cb67f1ef79fb4a7a17dfbbdd6a8b1659a/guides/delivery-scope.md) and the field names in three local gate histories show gate, occurrence, round and optional reviewer labels on findings. A passing round can have no findings. No per-dispatch native key was present. BEADS task status and reviewer counts cannot identify a running child.
- In the installed Codex 0.177.3 experimental schema, thread spawn metadata can carry parent, role and optional agent path. The approved reader keeps the parent and recognized role. Turn summaries supply state, timing and result. None of these fields encodes the Metaswarm assignment. Collaboration items can contain receiver IDs alongside prompt content and are excluded. This investigation used generated definitions and code, without requesting those items or accessing live session content.
- Upstream [legacy spawn](https://github.com/openai/codex/blob/002f77520466e64bb3bf522eed542608409a394a/codex-rs/core/src/tools/handlers/multi_agents/spawn.rs) returns a thread ID. [V2 spawn](https://github.com/openai/codex/blob/002f77520466e64bb3bf522eed542608409a394a/codex-rs/core/src/tools/handlers/multi_agents_v2/spawn.rs) can return a task path while keeping the thread ID internal. The [isolated test](verification.md#design-review-task-labels) confirmed two supplied task names in indexed paths. Paths can repeat across roots. Never use them as unique identifiers or interpret free-form wording.
- [Codex lifecycle hooks](https://developers.openai.com/codex/hooks/) expose agent IDs and types. A shared type still cannot identify a specialist. The [existing heartbeat](agent-format.md) can show a trusted producer's running roles and tasks separately, but no producer is installed. It cannot enrich native rows because the two modes are mutually exclusive.

## Native specialist feasibility

[Codex custom agents](https://developers.openai.com/codex/subagents/) support project-scoped definitions, model choice and reasoning effort. Metaswarm's current Codex adaptation supplies instructions to a generic spawn. Its model generator validates a fixed role roster. Merely adding specialist definitions does not cause the gate to select them. The upstream implementation can preserve the resolved role in thread spawn metadata, but live propagation on the target host remains unverified.

A synthetic projection check accepted `architect`, `design-reviewer` and `security-coder`. It rejected `security-reviewer`, `architecture-reviewer`, `ux-reviewer`, `product-manager` and a prefixed design-review type. This is intentional. Review exact role names before expanding the allowlist. A verified type can identify a specialty without adding a telemetry channel. The current task, gate and round still need separate evidence.

## Deferred fallback experiment

1. Use a disposable dispatcher fixture and two synthetic projects. At delegation, record a controlled functional role, assignment kind, optional opaque BEADS task and epic, phase, gate occurrence and round. Use a fresh dispatch reference for each assignment. Never derive fields from instructions, thread titles, model, aliases, timestamps or ordering.
2. Bind only after successful spawn. Test an exact native child ID when available. For V2 test a fresh random single-use opaque task handle carried unchanged through spawn metadata. Require exact project, root and parent scope plus one unique matching child and a valid assignment interval. If scope or uniqueness cannot be established, show unavailable. The handle carries no role. Do not store paths or native identifiers in files or send them to the browser.
3. For a future approved live producer, use optional local, short-lived dispatch events outside monitored repositories. Keep matching inside the isolated reader. Invalidate on end, reassignment, expiry, disconnect or ambiguity. Require fresh evidence for follow-up turns. A completed assignment can only appear as last recorded. Native status remains independent.
4. Test parallel Security and Architecture reviewers of the same type, reversed completion, two rounds, reused workers, missing fields, two roots with identical paths and conflicting registrations. Verify sensitive fixture strings cannot reach IPC, HTTP, logs or storage. Measure overhead. Stop at a feasibility report before any live trial.

Illustrative target row: **Security reviewer · Design review · Round 2 · Task A-14 · Active**. Keep the native type secondary. Render only confirmed fields.

## Alternatives

A trusted producer can instead publish the existing heartbeat for a separate roster. That loses the native tree and would require extending the controlled role vocabulary for some specialties. For upstream, propose an optional provider-neutral assignment envelope at dispatch, reassignment and completion, with an opaque run, assignment and execution reference. Runtime adapters would bind that reference locally. Keep resource collection, native handles, storage and SwarmWatch dependencies out of Metaswarm. If Codex cannot preserve a safe join key, request a structured correlation field from the runtime or retain separate views. No upstream change or hook is required to test the fixture.
