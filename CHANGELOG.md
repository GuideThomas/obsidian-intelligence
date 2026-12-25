# Changelog

## 1.3.0 — 2026-12-25

### Fixed

- **Re-indexing no longer deletes embeddings, enrichments and change history.**
  Every changed note lost them, `index --force` lost all of them. They are kept
  now; stale embeddings are still recomputed by the next `embed` run.
- **Gemini embeddings only talk to Google.** With `LLM_API_URL` and
  `GEMINI_API_KEY` both set, the Gemini key and the note texts went to
  `LLM_API_URL`. If this was your setup, rotate the Gemini key. A different
  Gemini endpoint is now set with `GEMINI_API_URL`. The key travels in a header
  instead of the URL.
- **`watch` works again for vaults on disk.** Since chokidar 4 it reported
  "Watching" but never saw a change. It also updates full-text search now; with
  CouchDB as the source, search kept serving the old text. If you used `watch`
  with CouchDB, run `index --rebuild-fts` once.

## 1.2.1 — 2026-11-19

Documentation and packaging only, no code changes.

- README: the footer no longer refers to a project family.
- `package.json`: `bin` path without the leading `./`. npm 11 warned about it
  on publish and normalised it; the published 1.2.0 installs the
  `vault-intelligence` command correctly.
- `ARCHITECTURE.md`: source adapters live in `lib/adapters/`.

## 1.2.0 — 2026-10-18

A maintenance and hardening release. No new MCP tools, no schema changes —
but one configuration change you need to check before upgrading.

### ⚠️ Configuration change: `LLM_API_URL` is now required for OpenAI-compatible providers

Until 1.1.0, an `OPENAI_API_KEY` or `LLM_API_KEY` on its own was enough:
`auto` mode picked OpenAI and silently sent every chat, catalyst, enrichment
and embedding call to `https://api.openai.com/v1` — even if you meant to go
through a gateway or a local server. There is no default endpoint anymore.

**What to do:** if you use an OpenAI-compatible provider, set the endpoint
explicitly, e.g.

```bash
LLM_API_URL=https://api.openai.com/v1      # OpenAI directly
LLM_API_URL=http://localhost:4000/v1       # your own gateway
```

Without it, `auto` resolves to `none` (LLM features off, with a clear
message), and `LLM_PROVIDER=openai` fails with a configuration error before
any request is made. Ollama and Gemini are unaffected — they carry their own
endpoint. Embeddings fall back to `LLM_API_URL` unless `EMBEDDINGS_API_URL`
is set.

### Security

- **No silent direct route to OpenAI** (see above).
- **Browser open without a shell:** `report.js` used `exec()` with an
  interpolated path when opening the HTML report; a crafted `--output` value
  could inject shell commands. It now uses `execFile` with an argument array.
- **MCP SDK 1.32.1** (was 1.29.0): fixes an advisory in the SDK's OAuth client
  and pulls patched transitive dependencies. `npm audit --omit=dev` reports
  0 vulnerabilities as of 18.10.2026.
- Dev dependencies: vitest 3 → 4 (critical/high advisories in the test
  tooling). One moderate advisory in vitest remains until vitest 5; it
  affects the test runner only, not the published package.

### Changed

- Error messages for an unconfigured LLM/embeddings provider now name the
  endpoint variable, not just the key.
- README: tool table lists all 14 MCP tools (`find_similar` was missing),
  positioning as an **OKF-shaped** local reader, badges, screenshots,
  acknowledgements.
- `docs/ARCHITECTURE.md` and `docs/DISTRIBUTION.md` added; `glama.json` for
  the Glama MCP directory.
- CI: the vitest step is skipped on Node 18 (vitest 4 needs Node 20+); the
  package itself still supports Node ≥ 18.

## 1.1.0 — 2026-04-08

The MCP-first release. Adds semantic search, hybrid search, LLM enrichment,
provider abstraction for any LLM/embeddings backend, and an optional document
ingestion subpackage.

### Added

- **MCP server: 13 tools** (was 10). New tools:
  - `search_content` — FTS5 full-text search with BM25 ranking and snippets
  - `find_similar` — vector similarity (semantic) by note id
  - `semantic_search` — vector similarity (semantic) by query string
  - `hybrid_search` — keyword + semantic via Reciprocal Rank Fusion (RRF)
- **FTS5 full-text search** (`vault-intelligence search "query"`)
  - Phrases, AND/OR/NOT, folder/tag filters
  - Falls back to literal phrase on FTS5 syntax errors
  - `index --rebuild-fts` to migrate from 1.0 databases
- **Semantic search via vector embeddings**
  - `vault-intelligence embed run|stats|similar|search`
  - Vectors stored as Float32Array BLOBs in SQLite
  - Pure-JS cosine similarity (no extension needed, scales to ~50k notes)
  - Refuses to mix vectors of different dimensions/models
- **Hybrid search via RRF (k=60)** combining FTS and semantic results
  - `vault-intelligence search --hybrid "query"`
  - Falls back to keyword-only when no embeddings provider is available
- **LLM enrichment** (`vault-intelligence enrich run`)
  - Extracts category, summary, entities, language per note
  - Robust JSON parser handles markdown fences, leading prose, missing fields
  - Surfaces the privacy implication explicitly in the CLI
- **Provider abstraction (`lib/adapters/`)**
  - LLM adapters: OpenAI-compatible, Ollama (local), None
  - Embeddings adapters: OpenAI, Gemini (free tier), Ollama, None
  - Auto-detection: `LLM_API_KEY` set => OpenAI, otherwise None
  - One OpenAI key unlocks both LLM and embeddings features
- **`vault-intelligence proactive [summary|active|revival]`**
  - Compact "what to look at right now" view
- **Document ingestion subpackage** (`packages/docs-ingest/`)
  - Published as `obsidian-intelligence-docs` (separate npm package)
  - Pure-Node text/markdown/html ingestion in v0.1
  - PDF and DOCX support coming in v0.2 via peer dependencies
  - Word-aware chunker with paragraph -> sentence -> hard-split fallback
  - Lazy schema (creates `documents`/`document_chunks`/`chunks_fts` on first use)
- **Snapshot v1.1**: now includes `indexes` section reporting FTS, embeddings,
  and enrichment stats. Backwards-compatible with 1.0 databases (null fields).

### Changed

- `package.json`: workspaces, expanded keywords (mcp, claude-code, openwebui,
  rag, etc.), files whitelist, real author email
- `mcp-server.mjs` version bumped to 1.1.0
- `vault-intelligence test` and `vault-intelligence status` now report the
  configured LLM/embeddings provider and FTS index size

### Migration from 1.0

If you have a database from 1.0:
1. Upgrade: `npm install -g obsidian-intelligence@1.1.0`
2. Run `vault-intelligence index --rebuild-fts` once to populate the new
   FTS index from existing notes
3. Optional: configure an embeddings provider and run `embed run`
4. Optional: configure an LLM provider and run `enrich run`

No data is lost. The 1.0 schema is a strict subset of 1.1.

### Tests

- 255 passing (was 122 in 1.0)

## 1.0.0 (2026-02-16)

First public release.

- Filesystem adapter as default source
- CouchDB adapter for LiveSync users
- HTML report with Chart.js visualizations
- MCP server (10 tools)
- Test suite (vitest, 122 tests)

## 0.3.0 (2026-02-10)

- HTML report generator (dark theme, embedded charts)
- Engagement thresholds now configurable via env vars
- Revival candidates in snapshot output

## 0.2.0 (2026-02-05)

- CouchDB adapter for Obsidian LiveSync
- MCP server (first working version)
- Watch mode for both filesystem and CouchDB
- Catalyst generation with any OpenAI-compatible API

## 0.1.0 (2026-01-28)

- Initial prototype
- Filesystem indexing, SQLite storage
- Basic graph queries (orphans, hubs, backlinks, tags)
- Engagement classification
