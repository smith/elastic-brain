import {
  client,
  KNOWLEDGE_INDEX,
  TRANSCRIPTS_INDEX,
  INFERENCE_ID,
  USE_SEMANTIC,
} from "./lib/es.mjs";

function contentField() {
  if (USE_SEMANTIC) {
    return { type: "semantic_text", inference_id: INFERENCE_ID };
  }
  return { type: "text", analyzer: "standard" };
}

const knowledgeMapping = {
  mappings: {
    properties: {
      key: { type: "keyword" },
      content: contentField(),
      topic: { type: "keyword" },
      tags: { type: "keyword" },
      source: { type: "keyword" },
      confidence: { type: "keyword" },
      created_at: { type: "date" },
      updated_at: { type: "date" },
    },
  },
};

const transcriptsMapping = {
  mappings: {
    properties: {
      session_id: { type: "keyword" },
      project: { type: "keyword" },
      turn_index: { type: "integer" },
      content: contentField(),
      timestamp: { type: "date" },
      file_path: { type: "keyword" },
    },
  },
};

async function createIndex(name, body) {
  const exists = await client.indices.exists({ index: name });
  if (exists) {
    console.log(`  ${name}: already exists, skipping`);
    return;
  }
  await client.indices.create({ index: name, body });
  console.log(`  ${name}: created`);
}

async function main() {
  console.log("Creating indices...");
  await createIndex(KNOWLEDGE_INDEX, knowledgeMapping);
  await createIndex(TRANSCRIPTS_INDEX, transcriptsMapping);
  console.log("Done.");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
