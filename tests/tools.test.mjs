// The command line tool and the functions behind it.
//   node --test tests/tools.test.mjs
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as T from "../tools/lists.mjs";

const CLI = fileURLToPath(new URL("../tools/cli.mjs", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "anna-gram-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const run = (args, input = "") => {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: "utf8", input });
  return { ...r, lines: r.stdout.split("\n").filter(Boolean) };
};

test("cleanWords tidies a rough list", () => {
  const rough = ["Zebra", "zebra", "Café, a place", "it's", "ant 12", "", "Paris", "x"];
  assert.deepEqual(T.cleanWords(rough), ["ant", "cafe", "paris", "x", "zebra"]);
  assert.deepEqual(T.cleanWords(rough, { accents: "drop", min: 2 }), ["ant", "paris", "zebra"]);
  assert.deepEqual(T.cleanWords(rough, { names: false }), ["ant", "x", "zebra"]);
  assert.deepEqual(T.cleanWords(["LOUD", "cat"], { names: false }), ["cat", "loud"]);
  assert.deepEqual(T.cleanWords(["b", "a", "b"], { sort: false }), ["b", "a"]);
});

test("lists combine", () => {
  const [a, b] = [
    ["c", "a", "b"],
    ["b", "d", "c"],
  ];
  assert.deepEqual(T.anyOf(a, b), ["c", "a", "b", "d"]);
  assert.deepEqual(T.allOf(a, b), ["c", "b"]);
  assert.deepEqual(T.without(a, b), ["a"]);
  assert.deepEqual(T.rankBy(["x", "a", "y", "b"], ["b", "a"]), ["b", "a", "x", "y"]);
});

test("countWords counts ordinary writing", () => {
  const text = "The cat, the dog. Don’t! The CAT sat. Well-known café.";
  assert.deepEqual(T.countWords(text).slice(0, 3), [
    ["the", 3],
    ["cat", 2],
    ["dog", 1],
  ]);
  assert.ok(!T.countWords(text).some(([w]) => /don|known|caf/.test(w)));
  assert.ok(T.countWords(text, { joined: true }).some(([w]) => w === "don't"));
  assert.deepEqual(T.countWords(text, { min: 2 }).length, 2);
});

test("anagramSets groups rearranged words", () => {
  assert.deepEqual(T.anagramSets(["listen", "cat", "silent", "act", "enlist", "dog"]), [
    ["listen", "silent", "enlist"],
    ["cat", "act"],
  ]);
});

test("readList says when there's no such list", () => {
  assert.equal(T.readList("newer").includes("qi"), true);
  assert.throws(() => T.readList("nope"), /no file "nope", and it isn't a list in the box/);
});

test("commands can be chained through a pipe", () => {
  const clean = run(["clean", "-"], "Zebra\nzebra\nqi\nCat,1\n");
  assert.deepEqual(clean.lines, ["cat", "qi", "zebra"]);
  assert.deepEqual(run(["both", "-", "enable"], clean.stdout).lines, ["cat", "zebra"]);
  assert.deepEqual(run(["without", "-", "enable"], clean.stdout).lines, ["qi"]);
  assert.deepEqual(run(["any", "-", "newer"], clean.stdout).lines.slice(0, 3), ["cat", "qi", "zebra"]);
  assert.deepEqual(run(["rank", "-"], "zyzzyva\ncat\nthe\n").lines, ["the", "cat", "zyzzyva"]);
});

test("find keeps the list's order unless asked to sort", () => {
  assert.deepEqual(run(["find", "-", "--ends", "t"], "rat\ncat\ndog\n").lines, ["rat", "cat"]);
  assert.deepEqual(run(["find", "-", "--ends", "t", "--sort", "az"], "rat\ncat\ndog\n").lines, ["cat", "rat"]);
  assert.deepEqual(run(["find", "enable", "--length", "5", "--limit", "2"]).lines, ["aahed", "aalii"]);
});

test("--out saves text, or a packed list for a .js name", () => {
  assert.equal(run(["clean", "-", "--out", "a.txt"], "b\na\n").status, 0);
  assert.equal(readFileSync(join(dir, "a.txt"), "utf8"), "a\nb\n");
  run(["any", "a.txt", "newer", "--out", "mine.js"]);
  assert.deepEqual(run(["unpack", "mine.js"]).lines.slice(0, 2), ["a", "b"]);
  run(["rank", "-", "--out", "ranked.js"], "qi\ncat\nthe\n");
  assert.deepEqual(run(["unpack", "ranked.js"]).lines, ["the", "cat", "qi"], "a list in its own order keeps it");
});

test("count, stats, anagrams and check", () => {
  writeFileSync(join(dir, "book.txt"), "the cat and the dog");
  assert.deepEqual(run(["count", "book.txt", "--counts"]).lines[0], "the\t2");
  assert.deepEqual(run(["count", "book.txt", "--min", "2"]).lines, ["the"]);
  assert.match(run(["stats", "enable"]).stdout, /^172,823 words, 2 to 28 letters/);
  assert.deepEqual(run(["anagrams", "-"], "act\ncat\ndog\n").lines, ["act cat"]);
  assert.deepEqual(run(["check", "enable", "zebra", "recieve"]).lines, [
    "zebra: yes",
    "recieve: no (receive, relieve, believe?)",
  ]);
});

test("slips are pointed out, with exit code 1", () => {
  for (const [args, says] of [
    [["zip", "enable"], /no command called "zip"/],
    [["find", "enable", "--min", "x"], /--min takes a whole number/],
    [["stats", "enable", "--min", "2"], /stats doesn't take --min/],
    [["any", "enable"], /needs two lists/],
    [["pack", "-"], /--name/],
    [["pack", "a.txt", "b.txt"], /takes one list/],
    [["unpack", "missing.js"], /no file "missing\.js"/],
  ]) {
    const r = run(args);
    assert.equal(r.status, 1, args.join(" "));
    assert.match(r.stderr, says);
    assert.ok(!/\n\s+at /.test(r.stderr), "no stack trace");
  }
  assert.equal(run(["--help"]).status, 0);
});
