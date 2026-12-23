// The package: versions agree, every file is there, and docs links lead somewhere.
//   node --test tests/package.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const pkg = JSON.parse(read("package.json"));
const W = createRequire(import.meta.url)("../anna-gram.js");

test("the files that show the version agree", () => {
  assert.equal(W.version, pkg.version);
  assert.ok(read("anna-gram.js").includes(`AnnaGram v${pkg.version}`));
  assert.ok(read("anna-gram.d.ts").startsWith(`// Type definitions for AnnaGram ${pkg.version}`));
});

test("every file the package names is there", () => {
  const exported = Object.values(pkg.exports).flatMap((e) => (typeof e === "string" ? [e] : Object.values(e)));
  for (const file of [...pkg.files, ...exported, ...Object.values(pkg.bin), pkg.main, pkg.module, pkg.types])
    if (!file.includes("*")) assert.ok(existsSync(join(ROOT, file)), file);
});

test("the types, the module and the guide cover everything the library has", () => {
  const types = read("anna-gram.d.ts");
  const guide = read("docs/guide.html");
  for (const key of Object.keys(W)) {
    if (key !== "base") assert.ok(types.includes(`export const ${key}:`), key + " has a type");
    assert.ok(new RegExp(`\\b${key}\\b`).test(guide), key + " is in the guide");
  }
});

test("links in the docs lead somewhere", () => {
  const walk = (dir) =>
    readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
  for (const file of walk(join(ROOT, "docs")).filter((f) => f.endsWith(".html"))) {
    const html = readFileSync(file, "utf8");
    for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|data:|mailto:)/.test(link)) continue;
      const [path, id] = link.split("#");
      const target = path ? join(dirname(file), path) : file;
      assert.ok(existsSync(target), `${file}: ${link}`);
      if (id) assert.ok(readFileSync(target, "utf8").includes(`id="${id}"`), `${file}: ${link}`);
    }
  }
});
