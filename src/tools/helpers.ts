/**
 * Shared plumbing for pi-sprint tool definitions.
 *
 * All sprint tools share the same MCP call/response pattern. This module
 * provides callSprint(), formatSprintResult(), the SprintToolDef type,
 * the wrap() closure helper, and the Priority enum schema.
 *
 * Maps to sprint-mcp's HandlerUtils.cs.
 */

import type { Client } from "@modelcontextprotocol/client";
import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

// ============================================================================
// Type
// ============================================================================

/** A tool definition that takes an MCP client instead of resolving it. */
export type SprintToolDef = Omit<ToolDefinition, "execute"> & {
	execute: (client: Client, params: Record<string, unknown>, signal?: AbortSignal) => Promise<any>;
};

// ============================================================================
// Wrapper
// ============================================================================

/**
 * Wrap a SprintToolDef into a pi ToolDefinition by closing over the client getter.
 * Each tool's execute() calls getClient() to resolve the current MCP client.
 */
export function wrap(
	def: SprintToolDef,
	getClient: () => Client | undefined,
): ToolDefinition {
	return {
		...def,
		execute: async (_id, params, signal, _onUpdate, _ctx) => {
			const client = getClient();
			if (!client) {
				return {
					content: [{ type: "text" as const, text: "sprint-mcp is not connected. Configure it in .pi/sprint.json or set PI_SPRINT_COMMAND." }],
					details: {},
				};
			}
			return def.execute(client, params as Record<string, unknown>, signal);
		},
	};
}

// ============================================================================
// MCP call helper
// ============================================================================

/**
 * Call a tool on the sprint-mcp server and map the result to pi's format.
 */
export async function callSprint(
	client: Client,
	toolName: string,
	args: Record<string, unknown>,
	signal?: AbortSignal,
): Promise<any> {
	try {
		const result = await client.callTool({ name: toolName, arguments: args }, { signal });

		const blocks = Array.isArray(result.content) ? result.content : [result.content];
		const textBlock = blocks.find((b: { type?: string; text?: string }) => b.type === "text") as
			| { text: string }
			| undefined;

		if (!textBlock) {
			return {
				content: [{ type: "text" as const, text: "Tool returned no text content" }],
				details: {},
			};
		}

		let parsed: { status: string; data?: unknown; message?: string; event_id?: number };
		try {
			parsed = JSON.parse(textBlock.text);
		} catch {
			return {
				content: [{ type: "text" as const, text: textBlock.text }],
				details: {},
			};
		}

		if (parsed.status === "error") {
			return {
				content: [{ type: "text" as const, text: parsed.message ?? "Unknown error" }],
				details: { error: parsed.message },
			};
		}

		const formatted = formatSprintResult(parsed.data, parsed.message);
		return {
			content: [{ type: "text" as const, text: formatted }],
			details: { data: parsed.data, eventId: parsed.event_id },
		};
	} catch (err) {
		if (signal?.aborted) {
			return {
				content: [{ type: "text" as const, text: "Tool call was cancelled." }],
				details: {},
			};
		}
		const message = err instanceof Error ? err.message : String(err);
		return {
			content: [{ type: "text" as const, text: `sprint-mcp error: ${message}` }],
			details: { error: message },
		};
	}
}

/**
 * Format a sprint-mcp success response for the LLM.
 */
function formatSprintResult(data: unknown, message?: string): string {
	const parts: string[] = [];
	if (message) parts.push(message);
	if (data !== null && data !== undefined) {
		if (typeof data === "string") {
			parts.push(data);
		} else if (typeof data === "object") {
			parts.push(JSON.stringify(data, null, 2));
		} else {
			parts.push(String(data));
		}
	}
	return parts.join("\n") || "OK";
}

// ============================================================================
// Shared schemas
// ============================================================================

export const Priority = Type.Union([
	Type.Literal("low"),
	Type.Literal("medium"),
	Type.Literal("high"),
	Type.Literal("critical"),
]);
