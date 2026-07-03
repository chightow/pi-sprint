/**
 * Sprint lifecycle and handoff/task tools.
 *
 * Maps to SprintHandler.cs: sprint lifecycle (start, board, advance_phase, close)
 * plus handoff/task management (update_handoff, add_task, remove_task).
 */

import { Type } from "typebox";
import type { SprintToolDef } from "./helpers.ts";
import { callSprint, Priority } from "./helpers.ts";

const sprintTools: SprintToolDef[] = [
	{
		name: "sprint_start",
		label: "Sprint Start",
		description: "Start a new sprint, optionally with a ticket or resuming an existing one.",
		promptSnippet: "Start a new sprint (planning phase)",
		promptGuidelines: [
			"Use sprint_start before creating tickets to establish a sprint context",
			"Pass a title to create the first ticket automatically, or ticket_id to resume an existing one",
		],
		parameters: Type.Object({
			title: Type.Optional(Type.String({ description: "Title for the first ticket in the sprint" })),
			ticket_id: Type.Optional(Type.String({ description: "Existing ticket ID to resume" })),
			priority: Type.Optional(Priority),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "sprint_start", p, s),
	},

	{
		name: "sprint_board",
		label: "Sprint Board",
		description: "View the sprint board: phase, tickets, handoff document, active tasks, and lock status.",
		promptSnippet: "View the sprint board with all tickets, handoff, and tasks",
		promptGuidelines: [
			"Use sprint_board at the start of every turn to check your current sprint state",
			"The board shows the current phase, all tickets (id/status/priority/tier), handoff document, and active tasks",
		],
		parameters: Type.Object({
			sprint_id: Type.Optional(Type.String({ description: "Sprint ID. Uses active sprint if omitted" })),
		}),
		execute: (c, p, s) => callSprint(c, "sprint_board", p, s),
	},

	{
		name: "sprint_advance_phase",
		label: "Sprint Advance Phase",
		description: "Advance the sprint to the next phase: planning -> executing -> evaluating.",
		promptSnippet: "Advance sprint phase (planning -> executing -> evaluating)",
		promptGuidelines: [
			"Use sprint_advance_phase to move the sprint forward — one step per call",
			"planning -> executing: all planning work (tickets, criteria, decisions, test plan) must be done first",
			"executing -> evaluating: all implementation and testing must be done first",
		],
		parameters: Type.Object({
			sprint_id: Type.Optional(Type.String({ description: "Sprint ID. Uses active sprint if omitted" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "sprint_advance_phase", p, s),
	},

	{
		name: "sprint_close",
		label: "Sprint Close",
		description: "Close a sprint. Validates tickets and eval reports first. Requires evaluating phase.",
		promptSnippet: "Close the sprint (requires evaluating phase, all tickets closed, all evals pass)",
		promptGuidelines: [
			"Use sprint_close only when all tickets are closed and all eval verdicts are pass",
			"Requires evaluating phase — advance to evaluating first",
		],
		parameters: Type.Object({
			sprint_id: Type.Optional(Type.String({ description: "Sprint ID. Uses active sprint if omitted" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "sprint_close", p, s),
	},

	{
		name: "sprint_update_handoff",
		label: "Sprint Update Handoff",
		description: "Update the sprint handoff document with current focus, progress, discoveries, and next steps.",
		promptSnippet: "Update the sprint handoff document (current focus, discoveries, next steps)",
		promptGuidelines: [
			"Use sprint_update_handoff after each significant milestone to record what happened",
			"The handoff is how you communicate context to future work sessions — keep it current",
		],
		parameters: Type.Object({
			current_focus: Type.Optional(Type.String({ description: "What you're currently working on" })),
			in_progress: Type.Optional(Type.String({ description: "Items currently in progress" })),
			discoveries: Type.Optional(Type.String({ description: "Discoveries made during work" })),
			next_steps: Type.Optional(Type.String({ description: "Next steps after the current focus" })),
			sprint_id: Type.Optional(Type.String({ description: "Sprint ID. Uses active sprint if omitted" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "sprint_update_handoff", p, s),
	},

	{
		name: "sprint_add_task",
		label: "Sprint Add Task",
		description: "Add a task reference to a sprint's active tasks list.",
		promptSnippet: "Add an active task to the sprint",
		parameters: Type.Object({
			task_ref: Type.String({ description: "Task reference to add (e.g. ticket ID or description)" }),
			sprint_id: Type.Optional(Type.String({ description: "Sprint ID. Uses active sprint if omitted" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "sprint_add_task", p, s),
	},

	{
		name: "sprint_remove_task",
		label: "Sprint Remove Task",
		description: "Remove a task from a sprint's active tasks list by its task ID.",
		promptSnippet: "Remove an active task from the sprint",
		parameters: Type.Object({
			task_id: Type.Number({ description: "Task ID to remove (from sprint_board active_tasks[].id)" }),
			sprint_id: Type.Optional(Type.String({ description: "Sprint ID. Uses active sprint if omitted" })),
			caused_by: Type.Optional(Type.Array(Type.String(), { description: "Causal references to ledger entries" })),
		}),
		execute: (c, p, s) => callSprint(c, "sprint_remove_task", p, s),
	},
];

export default sprintTools;
