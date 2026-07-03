/**
 * MCP stdio client for sprint-mcp.
 *
 * Lifted from pi-mcp's transport.ts but simplified — sprint-mcp is always
 * a local stdio process. No HTTP/SSE needed.
 */

import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type { jsonSchemaValidator, JsonSchemaValidator } from "@modelcontextprotocol/client";

// ---------------------------------------------------------------------------
// No-op JSON Schema validator (avoids loading ajv + ajv-formats ~3.7MB)
// ---------------------------------------------------------------------------

const noopJsonValidator: jsonSchemaValidator = {
	getValidator<T>(): JsonSchemaValidator<T> {
		return (input: unknown) => ({
			valid: true as const,
			data: input as T,
			errorMessage: undefined,
		});
	},
};

// ---------------------------------------------------------------------------
// Transport errors
// ---------------------------------------------------------------------------

export class SprintTransportError extends Error {
	declare readonly cause: unknown;
	constructor(message: string, cause?: unknown) {
		super(message);
		this.cause = cause;
		this.name = "SprintTransportError";
	}
}

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

export interface SprintServerConfig {
	/** The command to run sprint-mcp (e.g. ["dotnet", "run", "--project", "..."]) */
	command: string[];
	/** Optional environment variables to pass to the sprint-mcp process */
	env?: Record<string, string>;
	/** Optional working directory for the sprint-mcp process */
	cwd?: string;
}

// ---------------------------------------------------------------------------
// Connect
// ---------------------------------------------------------------------------

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

/**
 * Parse sprint-mcp server config from the project's `.pi/sprint.json`.
 */
export function readSprintConfig(cwd: string): SprintServerConfig | undefined {
	try {
		const configPath = join(cwd, ".pi", "sprint.json");
		if (!existsSync(configPath)) return undefined;
		const raw = readFileSync(configPath, "utf-8");
		const parsed = JSON.parse(raw);

		if (!Array.isArray(parsed.command) || parsed.command.length === 0) {
			console.warn("pi-sprint: .pi/sprint.json missing 'command' array");
			return undefined;
		}

		return {
			command: parsed.command.map(String),
			env: parsed.env ?? undefined,
			cwd: parsed.cwd ?? undefined,
		};
	} catch {
		return undefined;
	}
}

/**
 * Build a SprintServerConfig from env vars as fallback:
 *   PI_SPRINT_COMMAND = dotnet,run,--project,/path (comma-separated)
 *   SPRINTMCP_DB_PATH, SPRINTMCP_AGENT_ID injected as env
 */
function configFromEnv(): SprintServerConfig | undefined {
	const cmd = process.env.PI_SPRINT_COMMAND;
	if (!cmd) return undefined;
	return {
		command: cmd.split(",").map((s) => s.trim()).filter(Boolean),
		env: {
			...(process.env.SPRINTMCP_DB_PATH ? { SPRINTMCP_DB_PATH: process.env.SPRINTMCP_DB_PATH } : {}),
			...(process.env.SPRINTMCP_AGENT_ID ? { SPRINTMCP_AGENT_ID: process.env.SPRINTMCP_AGENT_ID } : {}),
		},
	};
}

/**
 * Resolve sprint-mcp server config. Priority:
 *   1. .pi/sprint.json in the project root
 *   2. PI_SPRINT_COMMAND env var
 */
export function resolveSprintConfig(cwd: string): SprintServerConfig | undefined {
	return readSprintConfig(cwd) ?? configFromEnv();
}

// ---------------------------------------------------------------------------
// Connect to sprint-mcp via stdio
// ---------------------------------------------------------------------------

const CONNECT_TIMEOUT_MS = 30_000;

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const timeout = new Promise<never>((_, reject) => {
		timer = setTimeout(() => {
			reject(new SprintTransportError(`Connection to "${label}" timed out after ${ms}ms`));
		}, ms);
	});
	try {
		return await Promise.race([promise, timeout]);
	} finally {
		clearTimeout(timer);
	}
}

export interface ConnectResult {
	client: Client;
}

/**
 * Spawn sprint-mcp as a child process and connect via stdio MCP transport.
 */
export async function connectSprintMcp(config: SprintServerConfig): Promise<ConnectResult> {
	const baseEnv: Record<string, string> = {};
	for (const key of Object.keys(process.env)) {
		const val = process.env[key];
		if (val !== undefined) baseEnv[key] = val;
	}
	const env = config.env ? { ...baseEnv, ...config.env } : baseEnv;

	const transport = new StdioClientTransport({
		command: config.command[0],
		args: config.command.slice(1),
		cwd: config.cwd,
		env,
	});

	const client = new Client(
		{ name: "pi-sprint", version: "0.1.0" },
		{ capabilities: {}, jsonSchemaValidator: noopJsonValidator },
	);

	const connect = client.connect(transport);
	const suppressed = connect.catch(() => {});

	try {
		await withTimeout(connect, CONNECT_TIMEOUT_MS, "sprint-mcp");
		return { client };
	} catch (err) {
		await transport.close().catch(() => {});
		await suppressed;
		throw new SprintTransportError("Failed to connect to sprint-mcp", err);
	}
}
