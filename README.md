# sectorstories

Search a published archive of AI's impact on real-world sectors: headlines, outlets, sectors. sectorstories is a local forwarding client for the hosted MCP service at everythingmeetsai.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`search_stories`** — Search EverythingMeetsAI's record of AI's impact on real-world sectors: source-linked headlines placed in one of 18 sectors, with outlet, country, development type and time, since 24 June 2026.
- **`get_story`** — One published story by id (from search_stories or changes_since), with every outlet that covers it and which links are paywalled. Required: `id`.
- **`changes_since`** — Stories we published after a timestamp, oldest first, for polling. Required: `since`.
- **`list_sectors`** — The sectors stories are placed in, with slug, name, what each covers, story counts (all time and last 30 days) and the span of publication dates.
- **`list_outlets`** — Outlets that cover at least one published story, with slug, name, homepage and story count; optionally within one sector.
- **`list_types`** — The development-type vocabulary with how many stories carry each.
- **`about`** — What this record is and is not, its coverage and caveats, fair-use limits, how to get a free key, and how to attribute.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/sectorstories mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "sectorstories": {
      "command": "npx",
      "args": ["-y", "@reneturcios/sectorstories", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/sectorstories
docker run --rm ghcr.io/cloudcorprecords/sectorstories search_stories '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
sectorstories search_stories '{}'
sectorstories get_story '{"id":"test id"}'
sectorstories --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `SECTORSTORIES_MCP_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://everythingmeetsai.com/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so sectorstories sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `sectorstories error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The full captured surface is 7 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
