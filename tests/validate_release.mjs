import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";

const ROOT = path.resolve(import.meta.dirname, "..");
const DOCS = path.join(ROOT, "docs");

// 1. Core static files exist
const requiredFiles = [
  "docs/index.html",
  "docs/styles.css",
  "docs/app.js",
  "docs/cv-engine.js",
  "docs/manifest.webmanifest",
  "docs/.nojekyll",
  "docs/vendor/qrcode.min.js",
  "docs/data/reference_db.json",
  "docs/assets/kona-logo.png",
  "README.md",
  "README_ZH.md",
  "LICENSE",
  "PRIVACY.md",
  "CITATION.cff",
];
for (const rel of requiredFiles) {
  assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing required file: ${rel}`);
}

// 2. Validate reference_db.json schema and 118 SKU integrity
const db = JSON.parse(fs.readFileSync(path.join(DOCS, "data/reference_db.json"), "utf-8"));
assert.equal(db.gridSize, 48, "Expected 48x48 descriptor grid");
assert.ok(Array.isArray(db.models) && db.models.length >= 100, `Expected >=100 SKUs, got ${db.models?.length}`);
assert.equal(db.count, db.models.length, "db.count must match db.models.length");

const seenCodes = new Set();
for (const m of db.models) {
  assert.ok(m.code && !seenCodes.has(m.code), `Duplicate or missing code: ${m.code}`);
  seenCodes.add(m.code);
  assert.ok(Array.isArray(m.desc48) && m.desc48.length === 48 * 48, `Invalid desc48 length on ${m.code}`);
  assert.ok(typeof m.aspect === "number" && m.aspect > 0, `Invalid aspect on ${m.code}`);
  assert.ok(typeof m.url === "string" && m.url.startsWith("https://www.konacn.com/"), `Invalid URL on ${m.code}`);
  assert.ok(fs.existsSync(path.join(DOCS, m.thumb)), `Missing thumbnail for ${m.code}: ${m.thumb}`);
}

// 3. Verify all sample photos referenced in app.js exist inside docs/
const appJs = fs.readFileSync(path.join(DOCS, "app.js"), "utf-8");
const sampleMatches = [...appJs.matchAll(/src:\s*"(assets\/samples\/[^"]+)"/g)].map((m) => m[1]);
assert.ok(sampleMatches.length === 5, `Expected 5 sample paths in app.js, got ${sampleMatches.length}`);
for (const sp of sampleMatches) {
  assert.ok(fs.existsSync(path.join(DOCS, sp)), `Missing sample image: ${sp}`);
}

// 4. Verify zero external CDN scripts in docs/index.html
const html = fs.readFileSync(path.join(DOCS, "index.html"), "utf-8");
assert.ok(!/<script[^>]+src="https?:\/\//i.test(html), "External CDN <script> is disallowed");
assert.ok(html.includes("BETA v0.1.0"), "Expected Beta v0.1.0 label in docs/index.html");

// 5. Privacy, isolation, and redline scan across text files
const forbiddenPatterns = [
  new RegExp("/Us" + "ers/", "i"),
  new RegExp("\\bbri" + "ton\\b", "i"),
  new RegExp("\\bAS" + "TM\\b", "i"),
  new RegExp("\\bISO\\s*90" + "01\\b", "i"),
  new RegExp("\\bkg" + "f\\b", "i"),
  new RegExp("海利" + "源|heng" + "liyuan", "i"),
];

function walkText(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === ".git" || ent.name === "node_modules") continue;
    const fp = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkText(fp));
    else if (/\.(html|css|js|json|md|cff|txt|yml|yaml|webmanifest)$/i.test(ent.name)) out.push(fp);
  }
  return out;
}

for (const fp of walkText(ROOT)) {
  const txt = fs.readFileSync(fp, "utf-8");
  for (const rx of forbiddenPatterns) {
    assert.ok(!rx.test(txt), `Forbidden pattern ${rx} matched in ${path.relative(ROOT, fp)}`);
  }
}

console.log(`PASS: Verified ${db.models.length} SKUs, ${sampleMatches.length} samples, 0 CDN scripts, 0 compliance/leak hits.`);
