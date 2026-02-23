import { readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { client, TRANSCRIPTS_INDEX } from "./lib/es.mjs";

const TRANSCRIPT_DIRS = [
  "/Users/smith/.cursor/projects/Users-smith-Code-an-elastic-app/agent-transcripts",
  "/Users/smith/.cursor/projects/Users-smith-Code-cursor-commander/agent-transcripts",
  "/Users/smith/.cursor/projects/Users-smith-Code-elastic-stack-docker-compose/agent-transcripts",
  "/Users/smith/.cursor/projects/Users-smith-Code-kibana/agent-transcripts",
  "/Users/smith/.cursor/projects/Users-smith-Code-weaver/agent-transcripts",
  "/Users/smith/.cursor/projects/Users-smith-Documents/agent-transcripts",
];

function projectFromDir(dir) {
  const match = dir.match(/Users-smith-Code-([^/]+)/);
  if (match) return match[1];
  if (dir.includes("Users-smith-Documents")) return "documents";
  return "unknown";
}

function extractText(content) {
  if (!content) return "";
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("\n");
  }
  return String(content);
}

/** Strip cursor system framing to get the actual user query */
function cleanUserText(text) {
  const match = text.match(/<user_query>\s*([\s\S]*?)\s*<\/user_query>/);
  return match ? match[1].trim() : text.trim();
}

/** Remove thinking/reasoning preamble from assistant text */
function cleanAssistantText(text) {
  return text
    .replace(/<system_reminder>[\s\S]*?<\/system_reminder>/g, "")
    .trim();
}

function parseTranscriptFile(filePath) {
  const raw = readFileSync(filePath, "utf-8").trim();
  if (!raw) return [];

  const lines = raw.split("\n").map((line) => {
    try {
      return JSON.parse(line);
    } catch {
      return null;
    }
  }).filter(Boolean);

  const exchanges = [];
  let currentUser = null;
  let assistantParts = [];
  let turnIndex = 0;

  for (const line of lines) {
    const text = extractText(line.message?.content);
    if (!text) continue;

    if (line.role === "user") {
      if (currentUser !== null) {
        exchanges.push({
          turn_index: turnIndex++,
          content: formatExchange(currentUser, assistantParts),
        });
      }
      currentUser = cleanUserText(text);
      assistantParts = [];
    } else if (line.role === "assistant") {
      assistantParts.push(cleanAssistantText(text));
    }
  }

  if (currentUser !== null) {
    exchanges.push({
      turn_index: turnIndex++,
      content: formatExchange(currentUser, assistantParts),
    });
  }

  return exchanges;
}

function formatExchange(userMsg, assistantParts) {
  const assistantMsg = assistantParts.filter(Boolean).join("\n\n");
  return `User: ${userMsg}\n\nAssistant: ${assistantMsg}`;
}

async function deleteExistingTranscripts() {
  try {
    const exists = await client.indices.exists({ index: TRANSCRIPTS_INDEX });
    if (!exists) return 0;
    const result = await client.deleteByQuery({
      index: TRANSCRIPTS_INDEX,
      body: { query: { match_all: {} } },
      refresh: true,
    });
    return result.deleted ?? 0;
  } catch {
    return 0;
  }
}

async function main() {
  console.log("Clearing existing transcripts...");
  const deleted = await deleteExistingTranscripts();
  if (deleted > 0) console.log(`  Removed ${deleted} existing docs`);

  let totalExchanges = 0;
  const allOps = [];

  for (const dir of TRANSCRIPT_DIRS) {
    let files;
    try {
      files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
    } catch {
      console.log(`  Skipping ${dir} (not found)`);
      continue;
    }

    const project = projectFromDir(dir);
    console.log(`  ${project}: ${files.length} transcript files`);

    for (const file of files) {
      const filePath = join(dir, file);
      const sessionId = basename(file, ".jsonl");
      const stat = statSync(filePath);
      const timestamp = stat.mtime.toISOString();

      const exchanges = parseTranscriptFile(filePath);
      for (const exchange of exchanges) {
        const docId = `${sessionId}_${exchange.turn_index}`;
        allOps.push(
          { index: { _index: TRANSCRIPTS_INDEX, _id: docId } },
          {
            session_id: sessionId,
            project,
            turn_index: exchange.turn_index,
            content: exchange.content,
            timestamp,
            file_path: filePath,
          }
        );
        totalExchanges++;
      }
    }
  }

  if (allOps.length === 0) {
    console.log("No transcripts to index.");
    return;
  }

  console.log(`Indexing ${totalExchanges} exchanges...`);

  // Bulk in batches of 50 (semantic_text inference is slow for large batches)
  const BATCH_SIZE = 50;
  let indexed = 0;
  let errors = 0;

  for (let i = 0; i < allOps.length; i += BATCH_SIZE * 2) {
    const batch = allOps.slice(i, i + BATCH_SIZE * 2);
    const result = await client.bulk({ operations: batch });

    if (result.errors) {
      const failed = result.items.filter((item) => item.index?.error);
      errors += failed.length;
      for (const item of failed.slice(0, 3)) {
        console.error(`    Error: ${item.index.error.reason}`);
      }
    }
    indexed += result.items.filter((item) => !item.index?.error).length;
    process.stdout.write(
      `  Progress: ${indexed}/${totalExchanges} indexed\r`
    );
  }

  console.log(`\n  Indexed: ${indexed}, Errors: ${errors}`);
  console.log("Done.");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
