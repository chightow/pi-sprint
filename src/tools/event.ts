/**
 * Event ledger tools.
 *
 * Maps to EventToolHandler.cs: propose_event (agent action logging) and
 * list_events (cursor-based event query).
 */

import { Type } from "typebox";
import type { SprintToolDef } from "./helpers.ts";
import { callSprint } from "./helpers.ts";

const eventTools: SprintToolDef[] = [
	{
		name: "propose_event",
		label: "Propose Event",
		description:
			"Propose an agent-action event to the sprint ledger. " +
			"Validated through the invariant engine before acceptance. " +
			"Write-type events (FileWrite, EditString, RunTerminal) require executing phase.",
		promptSnippet: "Propose an agent event to the sprint ledger (FileRead, FileWrite, RunTerminal, etc.)",
		promptGuidelines: [
			"Use propose_event to log agent actions in the sprint event ledger for traceability",
			"Write-type events (FileWrite, EditString, RunTerminal) require executing phase",
		],
		parameters: Type.Object({
			event_type: Type.Union([
				Type.Literal("FileRead"),
				Type.Literal("FileWrite"),
				Type.Literal("EditString"),
				Type.Literal("RunTerminal"),
				Type.Literal("TerminalOutput"),
				Type.Literal("GrepSearch"),
				Type.Literal("FileSearch"),
				Type.Literal("ToolResult"),
				Type.Literal("Decision"),
				Type.Literal("TaskComplete"),
				Type.Literal("AskQuestions"),
				Type.Literal("FetchWebpage"),
			], { description: "Event type" }),
			aggregate_id: Type.String({
				description: "Aggregate ID: ticket ID being worked on, or '<sprint_id>:system' for non-ticket actions",
			}),
			event_data: Type.Record(Type.String(), Type.Unknown(), { description: "Event payload as JSON object" }),
			caused_by: Type.Optional(
				Type.String({ description: "Comma-separated causal references to ledger entries" }),
			),
		}),
		execute: (c, p, s) => callSprint(c, "propose_event", p, s),
	},

	{
		name: "list_events",
		label: "List Events",
		description: "List events from the sprint event ledger with optional pagination and filtering.",
		promptSnippet: "List events from the sprint event ledger",
		parameters: Type.Object({
			since: Type.Optional(
				Type.Number({ description: "Version cursor. Returns events with version > this value" }),
			),
			type: Type.Optional(Type.String({ description: "Filter by event type" })),
			aggregate_id: Type.Optional(Type.String({ description: "Filter by aggregate ID" })),
			take: Type.Optional(
				Type.Number({ description: "Max events to return (default 100, max 1000)" }),
			),
		}),
		execute: (c, p, s) => callSprint(c, "list_events", p, s),
	},
];

export default eventTools;
