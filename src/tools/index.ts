/**
 * Tool assembly point.
 *
 * Imports tools from domain-grouped files (matching sprint-mcp's handler
 * structure) and exports createToolDefinitions().
 */

import type { Client } from "@modelcontextprotocol/client";
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { wrap } from "./helpers.ts";
import sprintTools from "./sprint.ts";
import ticketTools from "./ticket.ts";
import eventTools from "./event.ts";

/**
 * All sprint-mcp tool definitions, wrapped with the MCP client getter.
 * Each maps 1:1 to a tool on the sprint-mcp server.
 */
export function createToolDefinitions(getClient: () => Client | undefined): ToolDefinition[] {
	const w = (def: (typeof sprintTools | typeof ticketTools | typeof eventTools)[number]) =>
		wrap(def, getClient);

	return [
		...sprintTools.map(w),
		...ticketTools.map(w),
		...eventTools.map(w),
	];
}
