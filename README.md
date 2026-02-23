# elastic-brain

> **This is a personal tool, published for reference only.** It is not designed to be installed or used by others. There is no support, no stability guarantee, and no intent to make it general-purpose. If you find something useful in here, feel free to take it — that's what the MIT license is for.

Elasticsearch-backed knowledge store and session transcript indexer for AI coding agents (currently [Cursor](https://cursor.com)).

Indexes agent session transcripts into Elasticsearch so they're searchable across projects. Also maintains a `knowledge` index for curated facts, corrections, and conventions that agents can query at the start of a session — a persistent memory layer.

## How it works

- **`knowledge` index** — curated facts stored with key-based upsert (topic, tags, confidence). Agents write here when they learn something durable; agents read here before acting.
- **`transcripts` index** — agent session exchanges parsed from Cursor's `.cursor/projects/*/agent-transcripts/*.jsonl` files. Each user/assistant turn pair becomes a searchable document.
- Supports both BM25 text search (local Elasticsearch) and `semantic_text` with ELSER (Elastic Cloud / serverless).

## Setup

Requires a running Elasticsearch instance.

```bash
cp .env.json.example .env.json   # edit with your ES connection details
npm install
npm run setup                    # create indices
npm run index-transcripts        # index all agent session transcripts
```

## Search

```bash
node search.mjs "your query"
INDEX=knowledge node search.mjs "PR conventions"
INDEX=transcripts node search.mjs "typescript patterns"
```

## Configuration

Create `.env.json` in the project root:

```json
{
  "url": "https://localhost:9200",
  "username": "elastic",
  "password": "changeme",
  "inferenceId": ".elser-2-elasticsearch",
  "useSemantic": false
}
```

Set `useSemantic: true` when pointing at an instance with ELSER available.

## License

MIT
