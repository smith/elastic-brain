import { Client } from "@elastic/elasticsearch";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const configPath = resolve(import.meta.dirname, "..", ".env.json");

function loadConfig() {
  try {
    return JSON.parse(readFileSync(configPath, "utf-8"));
  } catch {
    return {};
  }
}

const config = loadConfig();

const ES_URL = config.url ?? process.env.ES_URL ?? "https://localhost:9200";
const ES_USER = config.username ?? process.env.ES_USER ?? "elastic";
const ES_PASS = config.password ?? process.env.ES_PASSWORD ?? "changeme";
const INFERENCE_ID =
  config.inferenceId ??
  process.env.ES_INFERENCE_ID ??
  ".elser-2-elasticsearch";

const USE_SEMANTIC = config.useSemantic ?? process.env.ES_USE_SEMANTIC === "true" ?? false;

export const KNOWLEDGE_INDEX = "knowledge";
export const TRANSCRIPTS_INDEX = "transcripts";

export const client = new Client({
  node: ES_URL,
  auth: { username: ES_USER, password: ES_PASS },
  tls: { rejectUnauthorized: false },
});

export { INFERENCE_ID, USE_SEMANTIC };
