# Recorded workflow snapshot

A trusted producer can publish `<id>.workflow.json` in the external registry directory. Use only sanitized records. Never point this at a database, raw export or review history file. SwarmWatch reads the snapshot without launching BEADS.

```json
{
  "id": "pilot",
  "epic": "A-12",
  "milestone": "Design",
  "ownerPending": true,
  "eventAt": "2026-01-12T15:30:00.000Z",
  "tasks": [
    {"id": "A-13", "parent": "A-12", "status": "in_progress", "role": "coder"},
    {"id": "A-14", "parent": "A-12", "status": "blocked",
     "dependencies": [{"type": "blocks", "id": "A-13"}]}
  ],
  "review": {
    "gate": "Design",
    "status": "closed",
    "verdict": "passed",
    "roles": ["PM", "Architect"],
    "rounds": [{"blockers": 0, "approvals": 2}]
  }
}
```

- The project ID must match the registry entry. Use opaque task and epic identifiers of 1 to 64 ASCII letters, digits, underscores, dots or hyphens, starting with a letter or digit. Never embed personal information in IDs. Task display names are generated from IDs.
- `eventAt` is the UTC time of the recorded state with seconds or milliseconds, never in the future. The dashboard reports its own read time separately. `ownerPending` accepts true, false or null for unknown. A reviewer verdict cannot set the owner decision.
- Milestones are Research, Design, Plan, Implementation, Review, Release or Complete. Other values display as Unknown.
- Supply at most 500 unique tasks. Only explicit direct children of the selected epic count. Statuses are open, ready, active, blocked, deferred and closed. The adapter maps in_progress to active and other values to unknown. A recorded task assignment does not establish current agent activity.
- Each task can list up to 100 dependencies. Include unresolved prerequisites as `blocks` edges on the dependent task. The ID identifies the prerequisite. Missing targets remain visible. The adapter ignores `parent-child` and `related` edges and preserves the recorded task status.
- Optional `review` represents one Design or Plan gate occurrence with up to 100 ordered rounds. Each round needs explicit nonnegative integer counts of blockers and approvals. Leave the review absent if these cannot be established. Active gates use `active`, clarification requests use `clarify-pending`, and `closed` requires an explicit `passed` or `rejected` verdict to display that outcome. Other outcomes display as unknown.
- Optional task roles and up to 32 recorded reviewer roles accept the [agent roles](agent-format.md) plus PM, Architect, Designer, Security, UX and CTO. These describe historical assignments only.

Mismatched IDs, malformed counts, invalid role labels and invalid dates make the snapshot unavailable. Never treat an unavailable snapshot as zero tasks.
