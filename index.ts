/**
 * pi-sprint — First-class sprint/ticket management for pi.
 *
 * Registers sprint-mcp tools as individual pi-native tools with proper
 * TypeBox schemas, wires phase gates into pi's event system, and injects
 * sprint board context automatically.
 *
 * Requires sprint-mcp (.NET MCP server) running locally via stdio.
 * Configure in .pi/sprint.json or set PI_SPRINT_COMMAND env var.
 *
 * Usage:
 *   pi -e /path/to/pi-sprint
 *
 * Config (.pi/sprint.json):
 *   {
 *     "command": ["dotnet", "run", "--project", "path/to/SprintMcp.Server"],
 *     "env": {
 *       "SPRINTMCP_DB_PATH": "/path/to/.tickets/sprint.db",
 *       "SPRINTMCP_AGENT_ID": "pi"
 *     }
 *   }
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import type { Client } from "@modelcontextprotocol/client";
import { connectSprintMcp, resolveSprintConfig } from "./src/client.ts";
import { createToolDefinitions } from "./src/tools/index.ts";
import type { SprintServerConfig } from "./src/client.ts";

export default function sprintExtension(pi: ExtensionAPI) {
	let client: Client | undefined;
	let config: SprintServerConfig | undefined;
	let currentPhase: string | undefined;
	let currentSprintId: string | undefined;
	let toolDefsRegistered = false;

	// ======================================================================
	// State helpers
	// ======================================================================

	function getClient(): Client | undefined {
		return client;
	}

	/**
	 * Refresh cached sprint state from the server.
	 */
	async function refreshSprintState(ctx: ExtensionContext): Promise<void> {
		if (!client) return;
		try {
			const result = await client.callTool({ name: "sprint_board", arguments: {} });
			const blocks = Array.isArray(result.content) ? result.content : [result.content];
			const textBlock = blocks.find((b: { type?: string; text?: string }) => b.type === "text") as
				| { text: string }
				| undefined;
			if (!textBlock) return;

			const parsed = JSON.parse(textBlock.text);
			if (parsed.status === "ok" && parsed.data) {
				currentPhase = parsed.data.phase;
				currentSprintId = parsed.data.sprint_id;
				updateStatus(ctx);
			}
		} catch {
			// silently ignore — sprint may not be started yet
		}
	}

	function updateStatus(ctx: ExtensionContext): void {
		if (!currentSprintId) {
			ctx.ui.setStatus("sprint", undefined);
			return;
		}
		const phase = currentPhase ?? "?";
		ctx.ui.setStatus(
			"sprint",
			ctx.ui.theme.fg("accent", `sprint: ${currentSprintId} [${phase}]`),
		);
	}

	// ======================================================================
	// Sprint tool detection
	// ======================================================================

	/**
	 * Check whether a tool name belongs to pi-sprint (any registered sprint/ticket/event tool).
	 */
	function isSprintTool(toolName: string): boolean {
		return (
			toolName.startsWith("sprint_") ||
			toolName.startsWith("ticket_") ||
			toolName === "propose_event" ||
			toolName === "list_events"
		);
	}

	// ======================================================================
	// Phase gate — block built-in tools based on sprint phase
	// ======================================================================

	/**
	 * Which built-in tool categories are allowed per sprint phase.
	 * "read" tools are always allowed. "write" tools are gated.
	 */
	const PHASE_TOOL_RULES: Record<string, { blocked: string[]; reason: string }> = {
		planning: {
			blocked: ["bash", "write", "edit", "grep", "find"],
			reason: "Sprint is in planning phase. Only planning tools (ticket_create, ticket_set_plan, etc.) are allowed. Advance the phase with sprint_advance_phase to begin execution.",
		},
		executing: {
			blocked: [],
			reason: "",
		},
		evaluating: {
			blocked: ["bash", "write", "edit"],
			reason: "Sprint is in evaluating phase. Write tools are blocked. Use ticket_set_summary, ticket_set_eval, and sprint_close.",
		},
	};

	// Track which tools we've already warned about to avoid spam
	const warnedTools = new Set<string>();

	pi.on("tool_call", async (event, ctx) => {
		if (!currentPhase || !currentSprintId) return; // no active sprint, no gating

		const rules = PHASE_TOOL_RULES[currentPhase];
		if (!rules || rules.blocked.length === 0) return;

		if (rules.blocked.includes(event.toolName)) {
			if (!warnedTools.has(event.toolName)) {
				warnedTools.add(event.toolName);
				ctx.ui.notify(
					`Phase gate: blocked "${event.toolName}" during ${currentPhase} phase`,
					"warning",
				);
			}
			return { block: true, reason: rules.reason };
		}
	});

	// Refresh sprint state after each sprint/ticket/event tool call
	pi.on("tool_result", async (event, ctx) => {
		if (!client || !currentSprintId) return;
		if (isSprintTool(event.toolName)) {
			await refreshSprintState(ctx);
		}
	});

	// ======================================================================
	// Context injection — sprint board into system prompt
	// ======================================================================

	pi.on("before_agent_start", async (event, ctx) => {
		if (!client || !currentSprintId) return;

		try {
			const result = await client.callTool({ name: "sprint_board", arguments: {} });
			const blocks = Array.isArray(result.content) ? result.content : [result.content];
			const textBlock = blocks.find((b: { type?: string; text?: string }) => b.type === "text") as
				| { text: string }
				| undefined;
			if (!textBlock) return;

			const parsed = JSON.parse(textBlock.text);
			if (parsed.status !== "ok" || !parsed.data) return;

			const board = parsed.data;

			// Build a compact sprint context block
			const lines: string[] = [];
			lines.push("<sprint_context>");
			lines.push(`Sprint: ${board.sprint_id}  Phase: ${board.phase}  Status: ${board.status}`);

			if (board.handoff) {
				const h = board.handoff;
				if (h.current_focus) lines.push(`Current focus: ${h.current_focus}`);
				if (h.in_progress) lines.push(`In progress: ${h.in_progress}`);
				if (h.discoveries) lines.push(`Discoveries: ${h.discoveries}`);
				if (h.next_steps) lines.push(`Next steps: ${h.next_steps}`);
			}

			if (board.tickets && board.tickets.length > 0) {
				const active = board.tickets.filter((t: { status: string }) =>
					t.status !== "closed" && t.status !== "cancelled" && t.status !== "archived",
				);
				if (active.length > 0) {
					lines.push(`Active tickets (${active.length}):`);
					for (const t of active) {
						const approved = t.plan_approved ? " [plan approved]" : "";
						lines.push(`  ${t.id}: ${t.title} (${t.status}, ${t.tier})${approved}`);
					}
				}
			}

			if (board.active_tasks && board.active_tasks.length > 0) {
				lines.push(`Active tasks:`);
				for (const t of board.active_tasks) {
					lines.push(`  ${t.task_ref}`);
				}
			}

			lines.push("</sprint_context>");
			lines.push("");

			const contextBlock = lines.join("\n");
			return { systemPrompt: event.systemPrompt + "\n\n" + contextBlock };
		} catch {
			ctx.ui.notify("pi-sprint: sprint board unavailable for context injection", "warning");
		}
	});

	// ======================================================================
	// Lifecycle
	// ======================================================================

	pi.on("session_start", async (_event, ctx) => {
		// Resolve config
		config = resolveSprintConfig(ctx.cwd);
		if (!config) {
			ctx.ui.notify(
				"pi-sprint: no sprint-mcp config found. Create .pi/sprint.json or set PI_SPRINT_COMMAND.",
				"warning",
			);
			return;
		}

		// Register all sprint tools (once per extension lifetime) — before connect
		// so the agent can see them even if sprint-mcp is unreachable.
		if (!toolDefsRegistered) {
			const defs = createToolDefinitions(getClient);
			for (const def of defs) {
				pi.registerTool(def);
			}
			toolDefsRegistered = true;
		}

		// Connect to sprint-mcp
		try {
			const result = await connectSprintMcp(config);
			client = result.client;
			ctx.ui.notify(
				`pi-sprint: connected to sprint-mcp (v${client.getServerVersion()?.version ?? "?"})`,
				"info",
			);
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			ctx.ui.notify(`pi-sprint: failed to connect: ${message}`, "error");
			return;
		}

		// Cache initial sprint state
		await refreshSprintState(ctx);
	});

	pi.on("session_shutdown", async (_event, _ctx) => {
		warnedTools.clear();
		if (client) {
			try {
				await client.close();
			} catch {
				// ignore
			}
			client = undefined;
		}
		currentPhase = undefined;
		currentSprintId = undefined;
	});

	// Register /sprint command for status
	pi.registerCommand("sprint", {
		description: "Show pi-sprint connection status",
		handler: async (_args, ctx) => {
			if (client && currentSprintId) {
				ctx.ui.notify(
					`pi-sprint: connected\nSprint: ${currentSprintId}\nPhase: ${currentPhase ?? "?"}`,
					"info",
				);
			} else if (config) {
				ctx.ui.notify("pi-sprint: sprint-mcp not yet connected", "warning");
			} else {
				ctx.ui.notify("pi-sprint: no config (.pi/sprint.json or PI_SPRINT_COMMAND)", "warning");
			}
		},
	});
}
