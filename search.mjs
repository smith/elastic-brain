import { client, KNOWLEDGE_INDEX, TRANSCRIPTS_INDEX, USE_SEMANTIC } from "./lib/es.mjs";

const query = process.argv.slice(2).join(" ");
if (!query) {
  console.error("Usage: node search.mjs <query>");
  process.exit(1);
}

const index = process.env.INDEX ?? `${KNOWLEDGE_INDEX},${TRANSCRIPTS_INDEX}`;
const size = parseInt(process.env.SIZE ?? "10", 10);

async function main() {
  const queryDsl = USE_SEMANTIC
    ? { semantic: { field: "content", query } }
    : {
        multi_match: {
          query,
          fields: ["content", "key^2", "topic^2", "tags^2"],
          type: "best_fields",
          fuzziness: "AUTO",
        },
      };

  const result = await client.search({
    index,
    body: {
      size,
      query: queryDsl,
      highlight: {
        fields: { content: { number_of_fragments: 2, fragment_size: 200 } },
      },
    },
  });

  const hits = result.hits.hits;
  if (hits.length === 0) {
    console.log("No results.");
    return;
  }

  console.log(`${hits.length} results:\n`);
  for (const hit of hits) {
    const src = hit._source;
    const score = hit._score?.toFixed(3);
    const idx = hit._index;

    if (idx === KNOWLEDGE_INDEX) {
      console.log(`[knowledge] ${src.key} (${score})`);
      console.log(`  topic: ${src.topic}  tags: ${(src.tags ?? []).join(", ")}`);
      console.log(`  ${src.content}\n`);
    } else {
      console.log(`[transcript] ${src.project}/${src.session_id}:${src.turn_index} (${score})`);
      const preview = (src.content ?? "").slice(0, 300);
      console.log(`  ${preview}...\n`);
    }
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
