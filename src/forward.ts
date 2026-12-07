/**
 * sectorstories core: a forwarding client for the hosted
 * MCP server at https://everythingmeetsai.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://everythingmeetsai.com/mcp
 * and may be replaced with the SECTORSTORIES_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `sectorstories error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://everythingmeetsai.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/everythingmeetsai-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "description": "Search EverythingMeetsAI's record of AI's impact on real-world sectors: source-linked headlines placed in one of 18 sectors, with outlet, country, development type and time, since 24 June 2026. Filter by sector, country, outlet, development type, headline keyword and date. Returns headline, publisher link, outlet, sector and times; never article text. An empty result means no headline matched, not that nothing happened.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "sector": {
          "description": "Primary sector slugs to include. Sector slugs: see list_sectors (e.g. healthcare_life_sciences, law, retail, regulation_government, financial_services, manufacturing_robotics).",
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "country": {
          "description": "ISO 3166-1 alpha-2 codes (or EU). Set on ~62% of stories.",
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "outlet": {
          "description": "Outlet slugs (see list_outlets).",
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "development_type": {
          "description": "Development-type slugs (see list_types). Set on ~8% of stories; most types are never used.",
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "query": {
          "description": "Headline keyword search (web-search syntax: quotes, OR, -exclude). Not semantic.",
          "type": "string",
          "maxLength": 120
        },
        "from": {
          "description": "ISO date or datetime; stories first reported on or after.",
          "type": "string"
        },
        "to": {
          "description": "ISO date or datetime; stories first reported on or before.",
          "type": "string"
        },
        "paywalled": {
          "description": "Only paywalled (true) or only free-to-read (false) stories.",
          "type": "boolean"
        },
        "sort": {
          "description": "Default newest.",
          "type": "string",
          "enum": [
            "newest",
            "oldest"
          ]
        },
        "limit": {
          "description": "Page size. Anonymous callers get at most 25, keyed 50.",
          "type": "integer",
          "minimum": 1,
          "maximum": 50
        },
        "offset": {
          "description": "Page start, for the next page.",
          "type": "integer",
          "minimum": 0,
          "maximum": 950
        }
      }
    },
    "name": "search_stories",
    "title": "Search AI-in-sector stories"
  },
  {
    "description": "One published story by id (from search_stories or changes_since), with every outlet that covers it and which links are paywalled.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "id": {
          "type": "string",
          "description": "The story id (UUID)."
        }
      },
      "required": [
        "id"
      ]
    },
    "name": "get_story",
    "title": "Get one story with every outlet"
  },
  {
    "description": "Stories we published after a timestamp, oldest first, for polling. Use next_since from the result as the next call's since. Corrections and removals are not conveyed.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "since": {
          "type": "string",
          "description": "ISO datetime. Stories we published after this moment, oldest first. At most 7 days back anonymous, 30 with a key."
        },
        "sector": {
          "description": "Restrict to these sectors. Sector slugs: see list_sectors (e.g. healthcare_life_sciences, law, retail, regulation_government, financial_services, manufacturing_robotics).",
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "limit": {
          "description": "Page size; use next_since from the result to continue.",
          "type": "integer",
          "minimum": 1,
          "maximum": 200
        }
      },
      "required": [
        "since"
      ]
    },
    "name": "changes_since",
    "title": "New stories since a time"
  },
  {
    "description": "The sectors stories are placed in, with slug, name, what each covers, story counts (all time and last 30 days) and the span of publication dates.",
    "inputSchema": {
      "type": "object",
      "properties": {}
    },
    "name": "list_sectors",
    "title": "List the 18 sectors"
  },
  {
    "description": "Outlets that cover at least one published story, with slug, name, homepage and story count; optionally within one sector. Use the slug in search_stories' outlet filter.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "sector": {
          "description": "One sector slug. Sector slugs: see list_sectors (e.g. healthcare_life_sciences, law, retail, regulation_government, financial_services, manufacturing_robotics).",
          "type": "string"
        }
      }
    },
    "name": "list_outlets",
    "title": "List outlets"
  },
  {
    "description": "The development-type vocabulary with how many stories carry each. A type with 0 has never been assigned; treat development_type as a hint, most stories have none.",
    "inputSchema": {
      "type": "object",
      "properties": {}
    },
    "name": "list_types",
    "title": "List development types"
  },
  {
    "description": "What this record is and is not, its coverage and caveats, fair-use limits, how to get a free key, and how to attribute.",
    "inputSchema": {
      "type": "object",
      "properties": {}
    },
    "name": "about",
    "title": "About this archive"
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `sectorstories error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class SectorstoriesClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).SECTORSTORIES_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "sectorstories", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): SectorstoriesClient {
  return new SectorstoriesClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new SectorstoriesClient(deps).callTool(name, args);
}
