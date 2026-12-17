# SwarmWatch roadmap

M1, M2 and M2.5 form the [verified baseline](verification.md). This is a proposed backlog. No new integration, data collection or cleanup is enabled by this plan. The local BEADS database stays private. This document carries the scope and dependencies across clones.

## Before M3 · Project navigation and terminal access

Implemented and verified after Metaswarm review. The project selector, page title and management panel distinguish the current view, registration, reader health and observed execution. The [CLI](cli.md) handles per-checkout registration, status, listing, opening, service lifecycle and diagnostics. The README uses an actual synthetic dashboard capture.

**Acceptance** covers keyboard navigation, clear offline and empty states, explicit checkout mapping, separate linked worktrees, bounded independent readers, an occupied service port, no repository writes and no automatic monitoring. Dependencies are M2 and M2.5. Complexity is medium.

**Decision before expanding scope** · Review the [integration comparison and evidence matrix](integrations.md). The recommendation is CLI first, then consider a thin skill only if useful. A plugin, hooks and an optional upstream contract remain proposals.

## First priority now · Functional role and assignment attribution

**P1 · High complexity · sw-zgt** · [Evidence and proposal](functional-roles.md)

The local Codex observer recognizes the six original design review task labels and rounds proposed in [Metaswarm #141](https://github.com/dsifry/metaswarm/pull/141). A controlled provider supplied the names in the isolated test. Real gate adoption remains unverified. A database specialist, current assignment and BEADS linkage remain outside this convention.

Next, reconcile #141 in the separate fork and verify the same role and round in two concurrent reviews on each host. Keep Claude Code's existing task descriptions and Codex's optional task names independent of agent types. Require unchanged execution mode, isolation and fallback. See the [cross-host test plan](functional-roles.md#portable-review-labels).

The [native specialist proposal](handoffs/handoff-2026-12-13-0320.md) remains separate. Revisit native types, specialist settings and structured assignments after measuring gaps. Require explicit, scoped evidence before displaying additional roles.

## Next steps

After the review label assessment, continue with M3. Map one synthetic review cycle and a pending owner decision to the [workflow contract](workflow-format.md) before choosing a producer. M4 can proceed independently. M5 can use partial agent coverage.

Medium means a bounded change across existing components. High means new evidence, platform or privacy constraints require a feasibility check. These are relative complexity estimates.

## Essential

### M3 Reliable workflow intake

**P1 · Medium complexity · sw-sr4**

Make a repeatable, project-scoped path from explicitly supplied Metaswarm and BEADS exports to approved workflow records. Start with synthetic fixtures and a mapping review.

**Dependencies**

M2 snapshot contract.

**Acceptance criteria**

Keep a provider-independent mapping for unresolved escalation and explicit owner actions. Two independent fixtures reproduce task counts, unresolved prerequisites, rejected and revised reviews, and owner decisions. Missing, stale and malformed input cannot produce an all-clear. Prove no monitored-tree writes, raw text retention or automatic database access. Capture the explicit Metaswarm functional role, opaque assignment reference, BEADS task and epic, phase, review gate and round when supplied. Test reassignment and multiple rounds. Preserve unknowns and distinguish current from last recorded work.

### M4 Native agent evidence

**P1 · High complexity · sw-0iz**

Check native terminal coverage, role and task links, model routing and cumulative usage across supported server versions. Keep the usual terminal launch.

**Dependencies**

M2.5 observer.

**Acceptance criteria**

Separate native types from functional assignments. Require explicit task, epic, phase, gate and round evidence per agent. Validate model and provider routing separately from settings. Test nested children, wait states, reconnects, repeated usage and missing events in isolation. Publish a capability matrix separating settings from actual execution. Verify privacy with canaries. Unsupported fields stay unknown. Seek separate approval for any new live source or hook. Join native activity to M3 assignments only through a verified project-scoped dispatch reference and validity interval. Show native role separately from Metaswarm responsibility, task and review round. Test concurrent agents, expired links and cross-project collisions. Never infer assignments from names, models, IDs or prompts.

### M5 Cross-project attention

**P1 · Medium complexity · sw-yh7**

Consolidate blockers, approvals, active agents and resource pressure across enrolled projects, including SwarmWatch itself.

**Dependencies**

M3 and existing agent feeds.

**Acceptance criteria**

Two projects with overlapping task IDs stay isolated. A failing feed leaves the other usable. Each decision links to its own view. Count host resources once, distinguish observer cost, and verify keyboard and narrow-screen access.

### M6 Container and resource coverage

**P1 · High complexity · sw-dyx**

Evaluate bounded, read-only container statistics and attributable resource data using existing local tools.

**Dependencies**

M5 overview.

**Acceptance criteria**

Test absent, denied and stopped runtimes plus two concurrent projects. Show CPU, memory and disk only with explicit scope and provenance. Separate shared layers and unattributed costs. Measure observer overhead and document limits before enabling integrations.

## Optional enhancements

### M7 Artifact retention guidance

**P2 · Medium complexity · sw-daa**

Connect completed workspaces, caches, worktrees and experiments to retention evidence.

**Dependencies**

M2 inventory and M3 task evidence.

**Acceptance criteria**

Use fixtures for locked, shared, partial, active and completed roots. Explain uncertainty and list lightweight notes, decisions, reports and experiment metadata to preserve. No deletion controls, removal automation or promises of reclaimable bytes.

### M8 Bounded local history

**P2 · High complexity · sw-pur**

Design opt-in historical metrics outside monitored trees with a strict field allowlist.

**Dependencies**

M4 evidence and M5 overview.

**Acceptance criteria**

Default remains memory-only. Demonstrate size and age limits, restart recovery, gap handling and per-project isolation. Verify stored samples contain no conversation, credentials, raw session IDs or paths. Measure storage and CPU costs.

## Longer-term research

### M9 Workflow efficiency research

**P3 · High complexity · sw-h3d**

Relate orchestration, parallelism, review iterations, rework and resource consumption to independently verified deliverables.

**Dependencies**

M3, M4 and M8.

**Acceptance criteria**

Reproduce a known synthetic timeline with overlapping turns, repeated cumulative totals and a rejected review. Report coverage, gaps and shared costs. Avoid double counting and productivity rankings based solely on tasks or tokens.
