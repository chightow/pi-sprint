# pi-sprint

First-class sprint/ticket management tools for the [Pi coding agent](https://github.com/earendil-works/pi-mono), backed by [sprint-mcp](https://github.com/chightow/sprint-mcp).

Registers sprint-mcp tools as individual pi-native tools with proper TypeBox
schemas, wires phase gates into pi's event system, and injects sprint context
into the system prompt automatically.

## Architecture

```
pi (agent harness)
│
├── Gondolin VM (isolates bash/read/write)
│
└── pi-sprint (this package)
    │
    ├── ticket_create, sprint_board, sprint_advance_phase, ...
    │     (registered via pi.registerTool — first-class pi tools)
    │
    ├── tool_call event → phase gates on built-in tools
    ├── before_agent_start → inject sprint board + handoff
    └── status bar → current sprint phase
            │
            │ MCP stdio
            ▼
    sprint-mcp (.NET MCP server)
      - Sprint/ticket state machine
      - Phase gates + invariants
      - Event ledger (causal chains)
      - Handoff document
      - Agent identity + locks
      - SQLite persistence
```

Other MCP clients (Claude Desktop, Cursor, another pi) can connect to the
same sprint-mcp server simultaneously — multi-agent coordination through
the shared SQLite database.

## Requirements

- [sprint-mcp](https://github.com/chightow/sprint-mcp) — .NET MCP server
- .NET SDK 10+
- Node.js >= 22
- Pi coding agent (any version)

## Install

### 1. Clone and build sprint-mcp

```bash
git clone https://github.com/chightow/sprint-mcp.git
cd sprint-mcp
dotnet build
```

### 2. Clone and install pi-sprint

```bash
git clone https://github.com/chightow/pi-sprint.git
cd pi-sprint
npm install --ignore-scripts
```

### 3. Configure

Create `.pi/sprint.json` in your **project root** (not the pi-sprint repo):

```json
{
  "command": ["dotnet", "run", "--project", "/path/to/SprintMcp.Server", "--no-build"],
  "env": {
    "SPRINTMCP_DB_PATH": "/path/to/.tickets/sprint.db",
    "SPRINTMCP_AGENT_ID": "pi"
  }
}
```

After sprint-mcp is published, use the DLL directly (faster):

```json
{
  "command": ["dotnet", "/path/to/SprintMcp.Server.dll"],
  ...
}
```

Or configure via environment variables:

```
PI_SPRINT_COMMAND=dotnet,run,--project,/path/to/SprintMcp.Server,--no-build
SPRINTMCP_DB_PATH=/path/to/.tickets/sprint.db
SPRINTMCP_AGENT_ID=pi
```

### 4. Verify

```bash
# TypeScript compiles
npm run check

# Integration tests (requires sprint-mcp built)
npm test

# Launch pi with the extension
pi -e /path/to/pi-sprint

# In pi, check connection status
/sprint
```

For persistent use, link or copy into your pi extensions directory:

```bash
ln -s /path/to/pi-sprint ~/.pi/agent/extensions/pi-sprint
```

## Tools

All sprint-mcp tools are registered as first-class pi tools:

### Sprint lifecycle

| Tool | Phase | Description |
|------|-------|-------------|
| `sprint_start` | — | Start a new sprint (planning phase) |
| `sprint_board` | any | View sprint board with tickets, handoff, tasks |
| `sprint_advance_phase` | any | Advance phase: planning → executing → evaluating |
| `sprint_close` | evaluating | Close sprint (validates tickets + evals) |

### Handoff & tasks

| Tool | Phase | Description |
|------|-------|-------------|
| `sprint_update_handoff` | any | Update focus, progress, discoveries, next steps |
| `sprint_add_task` | any | Add active task reference |
| `sprint_remove_task` | any | Remove active task |

### Ticket management

| Tool | Phase | Description |
|------|-------|-------------|
| `ticket_create` | planning | Create a new ticket |
| `ticket_get` | any | Get detailed ticket info |
| `ticket_list` | any | List all tickets |
| `ticket_set_plan` | planning | Set tier/approach/files, optionally approve |
| `ticket_add_criterion` | planning | Add acceptance criterion |
| `ticket_add_decision` | planning | Record design decision |
| `ticket_add_test` | planning | Add test plan item |
| `ticket_status` | executing | Update ticket status (transition matrix enforced) |
| `ticket_check_criterion` | executing | Mark criterion satisfied/unsatisfied |
| `ticket_update_test` | executing | Update test plan status |
| `ticket_set_summary` | evaluating | Set ticket summary |
| `ticket_set_eval` | evaluating | Set evaluation report (validates run-id) |

### Event ledger

| Tool | Phase | Description |
|------|-------|-------------|
| `propose_event` | varies | Propose agent action event (write events need executing) |
| `list_events` | any | List events from the ledger |

## Phase Gates

When a sprint is active, pi-sprint enforces phase gates on **all** pi tools
(not just sprint tools):

| Phase | Blocked built-in tools |
|-------|----------------------|
| planning | `bash`, `write`, `edit`, `grep`, `find` |
| executing | (none — all tools allowed) |
| evaluating | `bash`, `write`, `edit` |

This means during planning, the LLM can only use sprint tools to define
tickets and plans. During executing, it can code freely. During evaluating,
it can review results and run evaluation tools.

The phase gate is implemented as a `tool_call` event handler, so it fires
before the tool executes — no wasted round-trips.

## Context Injection

On every turn, pi-sprint calls `sprint_board` and injects a compact
`<sprint_context>` block into the system prompt showing:

- Current sprint ID, phase, status
- Handoff document (focus, in progress, discoveries, next steps)
- Active tickets (non-terminal only)
- Active tasks

This means the LLM always knows its sprint state without spending a tool
call to check.


