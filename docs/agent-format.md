# Optional agent heartbeat

A trusted producer can supply a complete, sanitized project roster. The heartbeat reader uses this format only. It does not attach to Codex, instrument Metaswarm, authenticate a producer, or verify its claims. The source names identify which runtime the producer observed. Publish only where direct evidence and authorization exist. Otherwise leave the feed absent.

This synthetic example uses a fixed timestamp and will expire.

```json
{
  "projectId": "pilot",
  "source": "Codex",
  "observedAt": "2026-01-12T15:30:00.000Z",
  "complete": true,
  "agents": [
    {
      "id": "agent-1",
      "status": "running",
      "role": "coder",
      "task": "A-13",
      "actualModel": "gpt-5",
      "durationMs": 1500,
      "cpuPercent": 0.5,
      "rssBytes": 1000,
      "tokens": 40
    }
  ]
}
```

All five top-level fields are required. Use the registered project ID, source `Codex` or `Metaswarm`, and UTC observation time in JavaScript ISO format with milliseconds. Use `complete: true` only for a full project snapshot. Replace it atomically on each observation. Only a valid complete snapshot with no running rows supports an active count of zero.

Up to 64 agents are accepted. Each requires a unique opaque `id` and explicit `status` of `running`, `idle` or `stopped`. Only running agents are displayed. Omit unknown optional fields or use JSON null. Never send prose, paths, credentials or extra fields.

- IDs and model names use 1 to 64 ASCII letters, digits, underscores, periods or hyphens, beginning with a letter or digit.
- `role` is one of `orchestrator`, `planner`, `coder`, `reviewer`, `researcher`, `architect`, `designer`, `security-coder`, `design-reviewer`, `plan-reviewer`, `adversarial-reviewer`, `codebase-researcher`, `deep-researcher`, `citation-checker`, `debugger` or `pr-shepherd-agent`.
- `task` is the assigned task ID. `actualModel` requires explicit execution evidence. A preferred model or requested model is insufficient.
- `durationMs` is producer-reported execution time in milliseconds. Heartbeat age cannot establish duration.
- `cpuPercent` measures attributable CPU over the producer's latest sampling interval with 100 representing one core. `rssBytes` measures resident bytes. Omit both if work shares an unattributable process. `tokens` is the runtime-reported cumulative token count for that agent's current execution. Never divide host or parent totals among agents.
- All numeric fields are nonnegative safe integers except CPU, which also accepts nonnegative finite fractions.

A heartbeat is live through 15 seconds after observation. Stale data retains the source and timestamp only. Future times, project mismatches, duplicate IDs, unexpected fields and invalid values invalidate the entire roster. No rows are shown for invalid, unavailable or stale feeds.
