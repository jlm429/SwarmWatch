# M1 verification

Tested on Apple Silicon macOS with Node 26.0.0. M1 required no dependencies. For the current suite follow the [installation steps](operations.md#optional-observer-and-full-tests).

## Metaswarm review

The owner approved the design and M1. The three plan reviews passed for feasibility, completeness and alignment. Six design reviews approved product scope, architecture, security, design, UX and test readiness. These were independent reviews in the current session. These reviews predated local BEADS initialization.

Adversarial review identified a stalled host request delaying both projects. A one-second deadline now releases project results and shares the pending read through recovery. A subsequent review found a missing host sample discarded previous readings. The UI now tracks stale host data independently, clears it on project switches and recovers on the next successful sample. Both cases have regression tests.

## Browser and isolation checks

Chrome rendered the dashboard at 1280, 375 and 320 CSS pixels without horizontal overflow. Keyboard selection changed Alpha to Beta and displayed its blocked task. Simulated fetch failure in the loaded page showed stale readings with the old sample time. Restoring fetch returned the page to Connected. A blocked inline favicon found in Chrome was replaced with a local SVG. The clean reload had no console errors.

Tests exercise isolated fixtures, projection of review fields, malformed records, CPU resets, missing sources, concurrent polls, rejected requests, local assets, stale results and delayed switches. The only project data lives in the application bundle. No monitored repository was registered or used. This establishes no guarantee for future Git or BEADS readers, which require separate write-denial tests.

## Short performance check

A local client launched a fresh Node service per run on an ephemeral loopback port. It fetched the HTML, script and stylesheet, then requested seven samples about 2.02 seconds apart. Paired requests were concurrent and returned the same host timestamp. Timings precede the final favicon and presentation adjustments.

| Measurement | Alpha | Alpha and Beta |
| --- | ---: | ---: |
| Launch through three asset reads | 100 ms | 104 ms |
| Mean service CPU, one core, six intervals | 0.18% | 0.19% |
| Highest sampled service RSS | 59.4 MiB | 59.4 MiB |
| Elapsed time | 12.26 s | 12.26 s |
| Process timing, user plus system including startup | 0.09 s | 0.12 s |

The final runtime files occupied 36 KiB using du, excluding Node. Chrome reported a warm first contentful paint of 12 ms on a local reload. These short checks are below the provisional budgets for the sampled service. They do not establish sustained overhead. The sandbox denied the pressure query and the detailed time utility's clock-rate lookup. The native pressure query returned a value outside the sandbox. Successful helper peak memory and full unsandboxed overhead remain unverified. Browser overhead is excluded.

Final independent review passed all five work units and all 16 tests. Node syntax checks passed for the server, collectors, browser script and tests.

## M2 verification

Plan review added an explicit duration test and the revised plan passed all three checks. All six design roles approved. Independent review identified missing review blockers and a simultaneous owner decision hidden by a clarification. Both have regression coverage. Final independent review passed with 39 tests.

The disposable registry used a synthetic workflow, a short-lived synthetic heartbeat, a temporary Git checkout with a locked linked worktree, a 500 KiB cache and a workspace associated with a closed task. Chrome at 375 and 1280 CSS pixels showed no horizontal overflow. Verified agent fields, heartbeat expiry to unknown with zero displayed rows, recovery with fresh data, the locked registration and size readings. Switching to Beta cleared the previous agent and inventory immediately. These tests did not use a real runtime feed.

Checked Codex CLI 0.177.3 schemas, installed Metaswarm 0.99.3 and an isolated BEADS 1.4.0 workspace. See [runtime feasibility](runtime-feasibility.md) for the evidence and read-only fallback. No Git or BEADS command runs against a registered project. The temporary validation service was stopped. The default server uses the two synthetic profiles.

## M2.5 isolated checks

- Generated protocol definitions from Codex 0.177.3 informed notification suppression. An isolated App Server with a temporary home and a local synthetic response provider performed native subagent dispatch with multi-agent v2 enabled. No connection to the everyday daemon, real project, external model or global configuration was required. The owner's test inputs were synthetic. The disposable home was removed after testing.
- The browser showed a live parent and child with elapsed time, followed by two idle threads. The last turn durations in one run were 11.109 and 10.521 seconds. The observer saw the synthetic child total of 13 tokens. The root usage, role, model and effort were absent. Those stayed unavailable. A separate project remained empty throughout. The browser preserved the parent's collapsed state and focus as the rows updated, then showed disconnected with no active roster after worker shutdown.
- In a separate failure test, stopping the observer during an active synthetic turn left the owner's WebSocket connected and the owner received turn completion. The observer does not mediate traffic. This test exercises loss of the observer, not every possible failure of a shared daemon.
- The mock Unix daemon sent a content-bearing event, a server approval request, records outside the selected directory, conflicting ancestry and private text in previews and turn errors. Only the specified read calls and handshake were sent. No approval reply was sent. Sentinel data was excluded from projections. A sustained 75 ms notification stream exposed a refresh starvation bug. Refreshes now coalesce without extending an already scheduled deadline. Disconnect, reconnect and usage replacement were tested.
- Chrome at 1280 and 375 CSS pixels rendered the interactive demo without horizontal overflow. Enter toggled the parent and focus remained on the summary through a refresh.
- An 18-second isolated worker benchmark used eight idle synthetic threads and a mock local server. Nine two-second samples showed peak sampled RSS of 58.74 MiB and about 0.05% of one CPU core on average after the first interval. The first interval including startup measured 1.21%. The worker sent 16 messages including initialization. The optional dependency occupied 204 KiB. These figures exclude the browser, web service and daemon. The later live trial below adds brief concurrent measurements. Sustained loads remain unmeasured.

## Limited live trial

Only SwarmWatch was enrolled. The observer connected to the existing shared daemon without a launcher, hooks or global changes. Synthetic examples remained separate. The worker immediately projected incoming metadata in memory. Validation used counts, categorical fields, timing and process counters. No conversation or raw daemon capture was retained.

- The ordinary exact-directory listing exposed one root and missed native children. An explicit ancestor query found three loaded children with matching spawn links. The corrected observer supplements the listing for verified roots. Chrome showed four rows and the parent collapsed and reopened. This verifies a single parent level in this client. Other terminal clients and deeper live trees remain unverified.
- The root went from active to awaiting approval and back. Two idle children resumed in parallel. Chrome showed three active threads and one idle. Both children returned to idle with completed last turns of 13.368 and 12.517 seconds. Elapsed time advanced from the root turn start. Idle does not establish termination.
- Unlike the isolated provider, the live daemon exposed a configured model and reasoning effort. The exact model was added to the allowlist. Roles remained unavailable. No usable cumulative token update reached the admitted rows, even across both completions. The isolated child supplied 13 synthetic tokens. Missing live usage is unknown, never zero. No transcript or account fallback was used.
- Across two snapshots with both reviewers active, worker CPU rose from 79,001 to 80,924 microseconds over 8.006 seconds, about 0.024% of one core. Worker RSS was 58.4 MiB. The web process sampled 0.18% to 0.27% of one core and 51.9 to 52.4 MiB RSS. Summed RSS was about 111 MiB and can double-count shared pages. This short sample excludes browser, helper processes and Codex. It measures SwarmWatch processes during review and cannot attribute resources to individual agents or quantify daemon-side query costs.
- Stopping and restarting the local service during the live root turn left Codex responsive. The service started off with zero rows and reconnecting showed the same in-progress turn start timestamp. Disabling from Chrome cleared the hierarchy and observer metrics. These observations complement the isolated owner-connection test above.

## Pre-M3 navigation and integration review

Metaswarm plan reviewers checked feasibility, completeness and alignment. The design review requested distinct loading, failure and empty states with retry. The revised criteria passed all six design roles and the fresh plan review.

Disposable checkout and linked-worktree tests cover registration, subdirectories, duplicate refusal, alias removal after deletion, managed startup, status and shutdown. An occupied port initially left a lock behind. The regression now checks that failure releases it without stopping another service. Synthetic status checks cover unrelated readers, the three-reader cap, disconnected versus off, heartbeat expiry and directory messages.

Chrome showed Alpha, switched to Beta through the hash and warned on an unknown alias. A narrow embedded copy of the demo document fit at 316 CSS pixels. The README screenshot was captured directly from a separate Alpha-only view with no registered projects or observer, above host readings. Navigation testing used the existing dashboard design. The CLI also rejected alias reuse with retained snapshots.

A later review confirmed partial cumulative token coverage and missing native roles. This contrasts with the earlier trial. See the [field matrix](integrations.md) for attribution limits.

## Design review task labels

With Codex 0.177.4 and `multi_agent_v2` enabled, a disposable App Server and local mock provider requested two concurrent spawns named `design_review_security_r1` and `design_review_architect_r2_2`. Using the canonical private socket, the SwarmWatch worker observed both children as active and then idle with Security round 1 and Architecture round 2. Neither child supplied a native role. The Alpha demo reproduces the labels with synthetic data.

This verifies Codex path propagation and observer projection. The provider supplied the tool calls directly. Whether an orchestrator following the proposed Metaswarm instructions chooses those names consistently still needs a fork trial.
