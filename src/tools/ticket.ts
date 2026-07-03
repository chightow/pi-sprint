/**
 * Ticket management tools.
 *
 * Maps to TicketHandler.cs: create, get, list, status, criteria, plan,
 * decisions, test plan, summary, and eval.
 */

import { Type } from "typebox";
import type { SprintToolDef } from "./helpers.ts";
import { callSprint, Priority } from "./helpers.ts";

const ticketTools: SprintToolDef[] = [
	{
		name: "ticket_create",
		label: "Ticket Create",
		description: "Create a new ticket in the sprint's planning phase. Phase-locked: requires planning phase.",
		promptSnippet: "Create a new ticket (planning phase only)",
		promptGuidelines: [
			"Use ticket_create during the planning phase to define work items",
			"Maximum 50 tickets per sprint",
		],
		parameters: Type.Object({
			title: Type.String({ description: "Ticket title" }),
			priority: Type.Optional(Priority),
			description: Type.Optional(Type.String({ description: "Ticket description" })),
			idempotency_key: Type.Optional(Type.String({ description: "Idempotency key to prevent duplicates" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
			sprint_id: Type.Optional(Type.String({ description: "Sprint ID. Uses active sprint if omitted" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_create", p, s),
	},

	{
		name: "ticket_get",
		label: "Ticket Get",
		description: "Get detailed ticket info including acceptance criteria, decisions, test plan, and eval report.",
		promptSnippet: "Get detailed ticket info with criteria, decisions, test plan, and eval report",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_get", p, s),
	},

	{
		name: "ticket_list",
		label: "Ticket List",
		description: "List all tickets across all sprints with optional pagination.",
		promptSnippet: "List all tickets",
		parameters: Type.Object({
			skip: Type.Optional(Type.Number({ description: "Number of tickets to skip" })),
			take: Type.Optional(Type.Number({ description: "Number of tickets to return (max 100)" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_list", p, s),
	},

	{
		name: "ticket_status",
		label: "Ticket Status",
		description: "Update ticket status. Requires executing phase. Enforces transition matrix.",
		promptSnippet: "Update ticket status (executing phase only)",
		promptGuidelines: [
			"Use ticket_status during the executing phase",
			"Transitions: open -> in_progress -> closed/cancelled -> archived",
		],
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			new_status: Type.Union([
				Type.Literal("open"),
				Type.Literal("in_progress"),
				Type.Literal("closed"),
				Type.Literal("cancelled"),
				Type.Literal("archived"),
			], { description: "New status" }),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_status", p, s),
	},

	{
		name: "ticket_add_criterion",
		label: "Ticket Add Criterion",
		description: "Add an acceptance criterion to a ticket. Requires planning phase.",
		promptSnippet: "Add an acceptance criterion to a ticket (planning phase only)",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			criterion: Type.String({ description: "Criterion text" }),
			idempotency_key: Type.Optional(Type.String({ description: "Idempotency key to prevent duplicates" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_add_criterion", p, s),
	},

	{
		name: "ticket_check_criterion",
		label: "Ticket Check Criterion",
		description: "Mark a criterion as satisfied or unsatisfied. Requires executing phase.",
		promptSnippet: "Check/uncheck an acceptance criterion (executing phase only)",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			criterion_id: Type.Optional(Type.Number({ description: "Criterion ID to toggle" })),
			ordinal: Type.Optional(Type.Number({ description: "Criterion ordinal to toggle" })),
			satisfied: Type.Optional(Type.Boolean({ description: "Satisfied state (default: true)" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_check_criterion", p, s),
	},

	{
		name: "ticket_set_plan",
		label: "Ticket Set Plan",
		description: "Set or approve the plan for a ticket (tier, approach, files). Requires planning phase.",
		promptSnippet: "Set or approve the ticket plan (planning phase only)",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			tier: Type.Optional(Type.Union([
				Type.Literal("trivial"),
				Type.Literal("regular"),
				Type.Literal("complex"),
			], { description: "Ticket tier" })),
			approach: Type.Optional(Type.String({ description: "Plan approach description" })),
			files: Type.Optional(Type.String({ description: "Plan files" })),
			approve: Type.Optional(Type.Boolean({ description: "Approve the plan" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_set_plan", p, s),
	},

	{
		name: "ticket_add_decision",
		label: "Ticket Add Decision",
		description: "Record a structured decision made during planning. Requires planning phase.",
		promptSnippet: "Record a design decision (planning phase only)",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			decision_title: Type.String({ description: "Decision title" }),
			rationale: Type.Optional(Type.String({ description: "Decision rationale" })),
			idempotency_key: Type.Optional(Type.String({ description: "Idempotency key to prevent duplicates" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_add_decision", p, s),
	},

	{
		name: "ticket_add_test",
		label: "Ticket Add Test",
		description: "Add a test plan item to a ticket. Requires planning phase.",
		promptSnippet: "Add a test plan item (planning phase only)",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			test_description: Type.String({ description: "Test description" }),
			expected: Type.Optional(Type.String({ description: "Expected result" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_add_test", p, s),
	},

	{
		name: "ticket_update_test",
		label: "Ticket Update Test",
		description: "Update test plan item status. Requires executing phase.",
		promptSnippet: "Update test plan status (executing phase only)",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			ordinal: Type.Number({ description: "Test ordinal" }),
			test_status: Type.Union([
				Type.Literal("pending"),
				Type.Literal("pass"),
				Type.Literal("fail"),
				Type.Literal("blocked"),
			], { description: "Test status" }),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_update_test", p, s),
	},

	{
		name: "ticket_set_summary",
		label: "Ticket Set Summary",
		description: "Set the summary prose for a ticket. Requires evaluating phase.",
		promptSnippet: "Set a ticket's summary (evaluating phase only)",
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			summary: Type.String({ description: "Summary text" }),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_set_summary", p, s),
	},

	{
		name: "ticket_set_eval",
		label: "Ticket Set Eval",
		description: "Set evaluation report for a ticket. Validates subagent run-id immediately. Requires evaluating phase.",
		promptSnippet: "Submit an evaluation for a ticket (evaluating phase only)",
		promptGuidelines: [
			"Use ticket_set_eval during the evaluating phase to record pass/fail for each ticket",
			"Set run_id to the epoch-slug from the subagent run, verdict to pass/fail/pending",
		],
		parameters: Type.Object({
			ticket_id: Type.String({ description: "The ticket ID" }),
			run_id: Type.String({ description: "Eval run ID (format: <epoch>-<slug>)" }),
			verdict: Type.Union([
				Type.Literal("pass"),
				Type.Literal("fail"),
				Type.Literal("pending"),
			], { description: "Eval verdict" }),
			content: Type.Optional(Type.String({ description: "Eval content" })),
			idempotency_key: Type.Optional(Type.String({ description: "Idempotency key to prevent duplicates" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "ticket_set_eval", p, s),
	},
];

export default ticketTools;
