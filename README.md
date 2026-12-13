# SwarmWatch

SwarmWatch is a local dashboard for developers running AI agents across projects. See what needs your approval, which agents are working, and how much memory, CPU and disk space your machine is using.

![SwarmWatch showing the synthetic Alpha project, a pending owner decision, two review rounds and an expandable agent tree](docs/dashboard.png)

## What you can see

- **Project health** · Switch projects and see which ones are registered, monitored or actively running agents.
- **Work waiting on you** · Trace blockers, dependencies and review rounds from recorded workflow snapshots.
- **Agent activity** · Expand an optional Codex session tree to see active, waiting and idle threads, turn duration and available usage.
- **Resource use** · Check host pressure and measure registered worktrees, caches and build directories without deleting anything.

## Try it locally

With Node.js 26 installed, run the following commands. The tested platform is macOS.

```sh
git clone https://github.com/jlm429/SwarmWatch.git
cd SwarmWatch
node server.mjs
```

Open [SwarmWatch](http://127.0.0.1:4317/). Alpha and Beta use synthetic project data alongside real host readings. No install or account is needed for the demo. Press Ctrl+C to stop.

[Use the CLI from your own checkout](docs/cli.md) or [configure an external registry](docs/operations.md#register-local-projects). Registration alone never connects to Codex. Read the [privacy boundary](docs/codex-observer.md#privacy-boundary) before enabling live monitoring. The reader can receive sensitive metadata transiently and discards unwanted fields.

## What’s next

Workflow intake, verified agent-to-task links and container metrics are planned. Native specialist identity is the next research priority. Codex and Metaswarm integration options are [under review](docs/integrations.md).

[Roadmap](docs/roadmap.md) · [Architecture and limitations](docs/operations.md) · [Verification](docs/verification.md)
