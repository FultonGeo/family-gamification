import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const envPath = path.join(process.cwd(), ".env.local");
if (!fs.existsSync(envPath)) {
  console.error("Missing .env.local — copy .env.example to .env.local first.");
  process.exit(1);
}

const DEPLOY_ONLY_KEYS = new Set([
  "GCP_PROJECT_ID",
  "GCP_REGION",
  "CLOUD_RUN_SERVICE",
]);

const entries = [];
const fileEnv = {};
for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line || line.startsWith("#")) continue;
  const eqIdx = line.indexOf("=");
  if (eqIdx === -1) continue;
  const key = line.slice(0, eqIdx).trim();
  let val = line.slice(eqIdx + 1).trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1);
  }
  if (!key || !val) continue;
  fileEnv[key] = val;
  if (!DEPLOY_ONLY_KEYS.has(key)) {
    entries.push([key, val]);
  }
}

const PROJECT_ID = process.env.GCP_PROJECT_ID || fileEnv.GCP_PROJECT_ID;
const REGION = process.env.GCP_REGION || fileEnv.GCP_REGION || "us-east1";
const SERVICE =
  process.env.CLOUD_RUN_SERVICE || fileEnv.CLOUD_RUN_SERVICE || "family-quest-hub";

if (!PROJECT_ID) {
  console.error(
    "Missing GCP_PROJECT_ID. Set GCP_PROJECT_ID in your shell or .env.local before running npm run sync:env."
  );
  process.exit(1);
}

if (entries.length === 0) {
  console.error("No non-empty runtime variables found in .env.local.");
  process.exit(1);
}

const yamlContent = entries
  .map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
  .join("\n");

const tmpFile = path.join(
  os.tmpdir(),
  `fqh-cloudrun-env-${Date.now()}.yaml`
);

try {
  fs.writeFileSync(tmpFile, yamlContent + "\n", "utf8");
  console.log(
    `Syncing ${entries.length} env var(s) from .env.local to Cloud Run (${SERVICE}, ${REGION}, project ${PROJECT_ID})...`
  );
  const gcloudCmd = process.platform === "win32" ? "gcloud.cmd" : "gcloud";
  execFileSync(
    gcloudCmd,
    [
      "run",
      "services",
      "update",
      SERVICE,
      `--project=${PROJECT_ID}`,
      `--region=${REGION}`,
      `--env-vars-file=${tmpFile}`,
      "--quiet",
    ],
    { stdio: "inherit", shell: process.platform === "win32" }
  );
  console.log("Done! Cloud Run environment variables updated.");
} finally {
  if (fs.existsSync(tmpFile)) {
    fs.unlinkSync(tmpFile);
  }
}
