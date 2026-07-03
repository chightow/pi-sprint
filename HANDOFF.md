# pi-sprint — Handoff

## State

- **Repo**: `/home/charles/pi/pi-sprint`
- **sprint-mcp**: cloned at `/home/charles/sprint-mcp`, branch `master` at `2d43665`
- **MCP client**: `@modelcontextprotocol/client` v2.0.0-beta.2 (npm)
- **MCP server**: `SprintMcp.Server` v1.0.0, uses `ModelContextProtocol` v2.0.0-preview.1 (NuGet)
- **Pi version**: `@earendil-works/pi-coding-agent` v0.80.3

## Code Review: Issues Fixed

All edits are in `index.ts`, `src/client.ts`, `src/tools/event.ts`:

| File | What | Why |
|---|---|---|
| `src/client.ts` | `withTimeout` now uses `await Promise.race()` | `try { return X } finally { Y }` clears timer before it fires — timeout was a no-op |
| `index.ts` | Removed `import { VERSION }` | Unused import |
| `index.ts` | Added `isSprintTool()` helper | Centralises detection of sprint/ticket/event tools |
| `index.ts` | Moved `tool_result` handler to top-level | Was inside `session_start`, registered a new listener on every session — memory leak |
| `index.ts` | `tool_result` now refreshes for `propose_event` + `list_events` | These change server state too |
| `index.ts` | `registerTool` calls moved **before** `connectSprintMcp` | Agent can see sprint tools even if sprint-mcp is unreachable (shows "not connected") |
| `index.ts` | `warnedTools.clear()` in `session_shutdown` | Prevent unbounded Set growth across sessions |
| `index.ts` | `ctx.ui.notify()` in `before_agent_start` catch | Was silently swallowing connection/parse errors |
| `src/tools/event.ts` | `caused_by` kept as `Type.String()` | Server's `propose_event` handler takes comma-separated `string`, not `string[]` (unlike sprint/ticket handlers) |

## Integration Tests

`test/integration/sprint-lifecycle.test.ts` — 7 tests, all passing.

Run with: `npm test` or `npm run test:integration`

| Test | What it verifies |
|---|---|
| `sprint_board without sprint → error` | Connectivity, error response shape |
| `list_events without sprint → response` | Server responds (even if an error) |
| `sprint_start attempts to create sprint` | ✅ Now succeeds (was blocked by DI issues) |
| `listTools returns sprint tools` | All 22 tools discovered |
| `sprint_start has parameters defined` | Tool schema has parameter defs |
| `connectSprintMcp returns connected client` | Client helper works |
| `client.getServerVersion returns version` | Version info available |

### sprint-mcp PR merged ([`2d43665`](https://github.com/chightow/sprint-mcp/commit/2d43665))

All four asks resolved:

| Ask | Status |
|-----|--------|
| 1. Wrap `projectRoot` in typed `ProjectRoot` record | Done — `ProjectRoot.cs` with `sealed record ProjectRoot(string Value)` |
| 2. Register `TimeProvider.System` | Done — `.AddSingleton(TimeProvider.System)` in Program.cs |
| 3. `SPRINTMCP_PROJECT_ROOT` env var | Done — `Environment.GetEnvironmentVariable("SPRINTMCP_PROJECT_ROOT")` with fallback to `FindProjectRoot` |
| 4. Upgrade to MCP SDK v2 | Done — `ModelContextProtocol` v2.0.0-preview.1 |

`sprint_start` now succeeds end-to-end. The `ProjectRoot` wrapper prevents the bare-string DI leakage, `TimeProvider` activation is fixed, and MCP SDK v2 handles protocol negotiation.

## Project structure

```
pi-sprint/
  index.ts             — Pi extension entry point (phase gates, context injection, lifecycle)
  src/
    client.ts          — MCP stdio client, config resolution, connectSprintMcp()
    tools/
      index.ts         — createToolDefinitions() assembly
      helpers.ts       — SprintToolDef type, wrap(), callSprint(), formatSprintResult(), Priority
      sprint.ts        — sprint_* tool definitions (7 tools)
      ticket.ts        — ticket_* tool definitions (13 tools)
      event.ts         — propose_event, list_events tool definitions
  test/
    integration/
      sprint-lifecycle.test.ts  — Integration tests (7 passing)
  package.json         — peer deps: pi-coding-agent, typebox; dep: @modelcontextprotocol/client
  tsconfig.json        — strict, bundler resolution, includes test dir
```
