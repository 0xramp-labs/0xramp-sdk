// Validate what a partner installs. Never publish or open a live session.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const read = path => readFileSync(path, "utf8");
const json = path => JSON.parse(read(path));
const pkg = json("package.json");
const lock = json("package-lock.json");
const spec = pkg.name + "@" + pkg.version;
const tag = "v" + pkg.version;
assert.equal(pkg.name, "@0xramp/sdk");
for (const entry of [lock, lock.packages[""]]) {
  assert.equal(entry.name, pkg.name);
  assert.equal(entry.version, pkg.version);
}
if (process.env.GITHUB_REF_TYPE === "tag") assert.equal(process.env.GITHUB_REF_NAME, tag);
const heading = "## [" + pkg.version + "] — ";
const dates = read("CHANGELOG.md").split(/\r?\n/).filter(line => line.startsWith(heading));
assert.equal(dates.length, 1, "Expected one dated changelog entry for " + spec);
const date = dates[0].slice(heading.length);
assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
assert.equal(new Date(date).toISOString().slice(0, 10), date);

const work = mkdtempSync(join(tmpdir(), "0xramp-sdk-"));
const node = (args, cwd) => execFileSync(process.execPath, args, { cwd, encoding: "utf8" });
const npm = (args, cwd) => node([process.env.npm_execpath, ...args, "--ignore-scripts", "--prefer-offline"], cwd);
try {
  const [pack] = JSON.parse(npm(["pack", "--json", "--pack-destination", work], process.cwd()));
  assert.equal(pack.id, spec);
  const tar = join(work, pack.filename);
  writeFileSync(join(work, "package.json"), '{"private":true,"type":"module"}\n');
  npm(["install", "--no-audit", "--no-fund", "--no-save", tar], work);
  const installed = join(work, "node_modules", pkg.name);
  assert.equal(json(join(installed, "package.json")).version, pkg.version);
  const imports = Object.keys(pkg.exports).map(key => pkg.name + key.slice(1));
  const statements = imports.map((name, i) => `import * as mod${i} from "${name}";`);
  const consumer = `${statements.join("\n")}
import { createRampClient, buildZecSendReply, buildZecSendResumeUrl, PSP_VERSION } from "@0xramp/sdk";
if (PSP_VERSION !== 1) throw Error("unexpected protocol version");
for (const fn of [createRampClient, buildZecSendReply, buildZecSendResumeUrl]) {
  if (typeof fn !== "function") throw Error("missing wallet integration API");
}
for (const entry of [${imports.map((_, i) => "mod" + i).join(", ")}]) {
  if (!Object.keys(entry).length) throw Error("empty entry point");
}
`;
  writeFileSync(join(work, "consumer.mts"), consumer);
  writeFileSync(join(work, "consumer.mjs"), consumer);
  node([resolve("node_modules/typescript/bin/tsc"), "--strict", "--noEmit", "--module", "NodeNext",
    "--target", "ES2022", "consumer.mts"], work);
  node(["consumer.mjs"], work);

  const fixtures = "fixtures/psp-v1";
  const manifest = json(join(fixtures, "manifest.json"));
  assert.equal(manifest.version, 1);
  const vectors = readdirSync(fixtures).filter(f => f.endsWith(".json") && f !== "manifest.json").sort();
  assert.deepEqual([...manifest.files].sort(), vectors);
  for (const file of ["manifest.json", ...vectors]) {
    const path = join(fixtures, file);
    assert.equal(read(join(installed, path)), read(path), "Package changed " + path);
  }
  for (const file of ["docs/partner-guide.md", "docs/SPEC.md", "CHANGELOG.md", "sandbox/sandbox-pane.html"]) {
    assert.ok(read(join(installed, file)).length, "Missing " + file);
  }
  const checksum = createHash("sha256").update(readFileSync(tar)).digest("hex") + "  " + pack.filename + "\n";
  console.log(spec, "installed with", imports.length, "entry points and", vectors.length, "PSP-v1 vectors");
  console.log(checksum.trim());
  if (process.argv.includes("--output")) {
    mkdirSync("release", { recursive: true });
    copyFileSync(tar, join("release", pack.filename));
    writeFileSync(join("release", pack.filename + ".sha256"), checksum);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
