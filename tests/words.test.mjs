// Packing, the lists in the box, lookups and the packing tool.
//   node --test tests/words.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { LISTS, rudeWords } from "../tools/build.mjs";
import { fileFor, listsIn } from "../tools/lists.mjs";

const require = createRequire(import.meta.url);
const W = require("../anna-gram.js");
const WORDS = fileURLToPath(new URL("../", import.meta.url));
const sorted = (a) => [...a].sort();

/* ---------- packing ---------- */

test("a spaced list keeps words with digits and other symbols", () => {
  for (const words of [["r2d2", "c3po"], ["a;b", "{hi"], ["{x", "y"], ["mp3"], ["{x"], ["a;b"], ["don't", "Paris"]]) {
    const packed = W.pack(words, "spaced");
    assert.equal(W.formatOf(packed), "spaced", packed);
    assert.deepEqual(W.unpack(packed), words);
  }
  W.add("test-bots", ["r2d2", "c3po"]);
  assert.deepEqual(W.list("test-bots"), ["r2d2", "c3po"]);
});

test("a trie packs and unpacks", () => {
  const sample = ["a", "an", "ant", "be", "bee", "zoo"];
  const packed = W.encodeTrie(sample);
  assert.equal(packed, "{ANT3bEE3zoO4");
  assert.deepEqual(sorted(W.trieWords(packed)), sample);
});

test("a parsed trie marks word ends", () => {
  const trie = W.parseTrie(W.encodeTrie(["at", "ate"]));
  assert.equal(trie.a.t.$, 1);
  assert.equal(trie.a.t.e.$, 1);
  assert.equal(trie.a.$, undefined);
});

test("words packed by column come back in the same order", () => {
  const sample = ["crane", "slate", "abbey", "stare", "trace"];
  const packed = W.encodeColumns(sample);
  assert.equal(packed.split(";").length, 5);
  const back = W.decodeColumns(packed);
  assert.deepEqual(sorted(back), sorted(sample));
  // Reversed words, sorted: abbey's "yebba" is last.
  assert.equal(back[back.length - 1], "abbey");
});

test("pack and unpack: each format is told apart by its text", () => {
  const five = ["crane", "slate", "abbey"];
  for (const [format, words] of [
    ["trie", ["an", "ant", "bee"]],
    ["columns", five],
    ["spaced", ["the", "don't", "Zoë", "a"]],
  ]) {
    const packed = W.pack(words, format);
    assert.equal(W.formatOf(packed), format, format);
    const back = W.unpack(packed);
    if (format === "spaced") assert.deepEqual(back, words, "a spaced list keeps its order");
    else assert.deepEqual(sorted(back), sorted(words), format);
  }
  assert.deepEqual(W.unpack(W.pack([], "spaced")), []);
  assert.deepEqual(W.unpack(W.pack(["solo"], "spaced")), ["solo"]);
});

test("pack says what's wrong with words a format can't take", () => {
  assert.throws(() => W.pack(["ok", "Not"], "trie"), /"Not" can't go in a trie list/);
  assert.throws(() => W.pack(["don't"], "columns"), /lowercase a to z only/);
  assert.throws(() => W.pack(["abc", "de"], "columns"), /same length/);
  assert.throws(() => W.pack(["two words"], "spaced"), /can't go in a spaced list/);
  assert.throws(() => W.pack(["a"], "zip"), /no format called "zip"/);
});

/* ---------- the lists in the box ---------- */

test("the list files are what the build tool makes from their sources", () => {
  assert.deepEqual(
    LISTS.map((l) => l.name),
    W.BUILT_IN,
  );
  for (const { name, format, note, words } of LISTS) {
    const list = words();
    const file = readFileSync(join(WORDS, "lists", name + ".js"), "utf8");
    assert.equal(file, fileFor(name, list, format, note), name + ": run npm run lists");
    assert.deepEqual(W.list(name), format === "spaced" ? list : sorted(list), name);
    assert.deepEqual(Object.keys(listsIn(file)), [name]);
  }
});

test("everyday has the common words that enable has, less the rude ones, and newer has none of enable's", () => {
  const enable = new Set(W.list("enable"));
  assert.deepEqual(
    W.list("everyday"),
    W.list("common").filter((w) => enable.has(w) && !W.isRude(w)),
  );
  assert.ok(W.isWord("qi", "newer") && W.list("newer").every((w) => !enable.has(w)));
});

test("isRude knows its list, and leaves innocent look-alikes alone", () => {
  const rude = rudeWords();
  assert.ok(
    rude.length > 500 && rude.every((w) => /^[a-z]+$/.test(w) && W.isRude(w)),
    "npm run lists packs the source",
  );
  assert.ok(W.isRude("Shit") && !W.isRude("") && !W.isRude("zzzz"));
  const innocent =
    "arsenal assassin assess bass bitcoin booby brass button circumstance class cockpit cocktail cucumber dickens " +
    "document grape hello jackass montenegro peacock pissarro raccoon scrape shiitake shitake snigger swank title " +
    "therapist analysis analyst titan titter saltwater scunthorpe sussex pakistan japan gypsum gypsy hoe damn";
  for (const w of innocent.split(" ")) assert.equal(W.isRude(w), false, w);
});

test("the common list starts with the most used words, and holds only plain words", () => {
  const common = W.list("common");
  assert.ok(common.length > 40000);
  assert.ok(common.indexOf("the") < 10 && common.indexOf("you") < 10);
  assert.ok(common.every((w) => /^[a-z]+$/.test(w)));
  assert.equal(new Set(common).size, common.length, "each once");
});

test("lists are unpacked once, a list in the box loads itself in Node, and an unknown one is an error", () => {
  assert.equal(W.list("enable"), W.list("enable"));
  assert.equal(W.list(), W.list("enable"), "enable is the default");
  assert.ok(W.has("enable") && W.names().includes("common"));
  assert.throws(() => W.list("nope"), /the "nope" list isn't loaded\. Add it with/);
  assert.equal(W.has("nope"), false);
});

test("load gives a list that's already here, and reads one in the box", async () => {
  assert.equal(await W.load("enable"), W.list("enable"));
  assert.equal(await W.load(), W.list("enable"));
  await assert.rejects(W.load("nope"), /isn't loaded/);
});

/* ---------- your own lists ---------- */

test("add takes an array or packed text, and replaces a list of the same name", () => {
  W.add("pets", ["dog", "cat", "emu"]);
  assert.deepEqual(W.list("pets"), ["cat", "dog", "emu"]);
  assert.equal(W.formatOf(W.packed("pets")), "trie");
  assert.ok(W.isWord("emu", "pets") && !W.isWord("cow", "pets"));
  W.add("pets", ["cow"]);
  assert.deepEqual(W.list("pets"), ["cow"]);
  assert.ok(W.isWord("cow", "pets") && !W.isWord("emu", "pets"), "the lookups see the new list");
  W.add("sayings", ["don't", "Stop"]);
  assert.equal(W.formatOf(W.packed("sayings")), "spaced", "words a trie can't take are kept as they are");
  assert.deepEqual(W.list("sayings"), ["don't", "Stop"]);
  W.add("packed", W.pack(["abc", "abd"], "columns"));
  assert.deepEqual(sorted(W.list("packed")), ["abc", "abd"]);
  assert.ok(W.isWord("abd", "packed"), "lookups work on any format");
  assert.throws(() => W.add("", ["a"]), /needs a name/);
  assert.throws(() => W.add("bad", 5), /an array of words, or packed text/);
});

/* ---------- looking things up ---------- */

test("isWord takes any case, and only whole words", () => {
  assert.ok(W.isWord("zebra") && W.isWord("Zebra") && W.isWord("ZEBRA"));
  assert.ok(!W.isWord("zebr") && !W.isWord("zzzz") && !W.isWord("") && !W.isWord("it's"));
  assert.ok(W.isWord("the", "common"));
});

test("match fills the blanks, whichever way they're written", () => {
  const got = W.match("h?ll?");
  assert.ok(got.includes("hello") && got.includes("hills") && !got.includes("halls ".trim() + "x"));
  assert.deepEqual(got, sorted(got), "in alphabetical order");
  assert.ok(got.every((w) => /^h.ll.$/.test(w)));
  assert.deepEqual(W.match("h_ll."), got);
  assert.deepEqual(W.match("H?LL?"), got);
  assert.deepEqual(W.match("zebra"), ["zebra"]);
  assert.deepEqual(W.match("zzzzz"), []);
  assert.deepEqual(W.match("?????").length, W.list("enable").filter((w) => w.length === 5).length);
});

test("anagrams uses each letter once, blanks as any letter, longest first", () => {
  const got = W.anagrams("tinsel");
  assert.deepEqual(got.slice(0, 6), ["elints", "enlist", "inlets", "listen", "silent", "tinsel"]);
  const brute = W.list("enable").filter((w) => {
    if (w.length < 2 || w.length > 6) return false;
    const left = [..."tinsel"];
    return [...w].every((ch) => left.includes(ch) && left.splice(left.indexOf(ch), 1));
  });
  assert.deepEqual(sorted(got), sorted(brute), "the same words a slow check finds");
  assert.ok(got.every((w, i) => i === 0 || got[i - 1].length >= w.length));
  assert.deepEqual(W.anagrams("tinsel", "enable", { min: 6 }).length, 6);
  assert.ok(W.anagrams("tinsel", "enable", { max: 3 }).every((w) => w.length <= 3));
  const blank = W.anagrams("ca?", "enable", { min: 3 });
  assert.ok(blank.includes("cat") && blank.includes("arc") && blank.includes("ace"));
  assert.equal(new Set(blank).size, blank.length, "each word once");
  assert.deepEqual(W.anagrams("zzz"), []);
});

test("startingWith lists a prefix's words in order, up to a limit", () => {
  const got = W.startingWith("quiz");
  assert.equal(got[0], "quiz");
  assert.deepEqual(
    got,
    W.list("enable").filter((w) => w.startsWith("quiz")),
  );
  assert.deepEqual(W.startingWith("Quiz", "enable", { limit: 3 }), got.slice(0, 3));
  assert.deepEqual(W.startingWith("qzx"), []);
  assert.deepEqual(W.startingWith("", "enable", { limit: 2 }), W.list("enable").slice(0, 2));
});

/* ---------- flat tries ---------- */

test("a flat trie finds exactly the words it was packed from", () => {
  const sample = ["a", "an", "ant", "be", "bee", "zoo"];
  const trie = W.compileTrie(W.encodeTrie(sample));
  for (const w of sample) assert.ok(trie.has(w), w);
  for (const w of ["", "b", "ants", "zo", "zooo", "c", "A", "an-"]) assert.ok(!trie.has(w), w);
  assert.equal(trie.size, 10, "a root and nine letters");
});

test("a flat trie steps letter by letter, in alphabetical order", () => {
  const trie = W.compileTrie(W.encodeTrie(["cab", "cat", "do"]));
  const c = trie.step(0, 2);
  assert.ok(c > 0 && !trie.end[c]);
  const a = trie.step(c, 0);
  assert.deepEqual([trie.step(a, 1) > 0, trie.step(a, 19) > 0, trie.step(a, 4)], [true, true, -1]);
  const kids = [];
  for (let n = trie.child[0]; n >= 0; n = trie.next[n]) kids.push(trie.letter[n]);
  assert.deepEqual(kids, [2, 3]);
});

test("with parents, each node knows its parent, depth and letters", () => {
  const trie = W.compileTrie(W.encodeTrie(["cab", "cat"]), { parents: true });
  const node = trie.find("cat");
  assert.equal(trie.depth[node], 3);
  assert.equal(trie.maxDepth, 3);
  assert.equal(trie.mask[node], (1 << 2) | (1 << 0) | (1 << 19));
  assert.equal(trie.depth[trie.parent[node]], 2);
});

test("the flat trie of the enable list matches the list", () => {
  const trie = W.trie("enable");
  assert.equal(trie, W.trie(), "made once, and enable is the default");
  const words = W.list("enable");
  let ends = 0;
  for (let n = 0; n < trie.size; n++) ends += trie.end[n];
  assert.equal(ends, words.length);
  for (let i = 0; i < words.length; i += 997) assert.ok(trie.has(words[i]), words[i]);
});

/* ---------- how likely a word is ---------- */

test("ranked words cost log2 of their rank, the first nothing", () => {
  const cost = W.wordCosts({ ranked: ["the", "of", "and", "to"] });
  assert.deepEqual([cost.get("the"), cost.get("of"), cost.get("to")], [0, 1, 2]);
  assert.equal(W.wordCosts({ ranked: ["a", "b", "c"], rank: 0.6, decimals: 2 }).get("c"), 0.95);
});

test("a word keeps its lowest cost, and odd entries are skipped", () => {
  const cost = W.wordCosts({
    ranked: ["the", "don't"],
    contractions: ["don't", "o'clock"],
    all: ["the", "zyzzyva", "x-ray", "ab"],
    rare: 17,
    rareMinLength: 3,
  });
  assert.equal(cost.get("the"), 0);
  assert.equal(cost.get("don't"), 1);
  assert.equal(cost.get("o'clock"), 4);
  assert.equal(cost.get("zyzzyva"), 17);
  assert.ok(!cost.has("x-ray") && !cost.has("ab"));
});

test("contractions have one apostrophe, and letter frequencies cover a to z", () => {
  assert.ok(W.CONTRACTIONS.length > 40);
  for (const w of W.CONTRACTIONS) assert.match(w, /^[a-z]+'[a-z]+$/);
  assert.equal(W.LETTER_FREQ.length, 26);
  const total = W.LETTER_FREQ.reduce((a, b) => a + b, 0);
  assert.ok(total > 99 && total < 101, String(total));
});

/* ---------- the plugin, the module and the tool ---------- */

test("it's a Playset plugin, and a module with the same exports", async () => {
  const Playset = require("playset");
  assert.ok(Playset.has("annagram"));
  assert.equal(Playset.AnnaGram, W);
  assert.equal(Playset.plugins.annagram.version, W.version);
  assert.equal(Playset.words, W); // the old name
  const mod = await import("../anna-gram.mjs");
  assert.equal(mod.default, W);
  assert.equal(mod.isWord, W.isWord);
  for (const key of Object.keys(W)) if (key !== "base") assert.equal(mod[key], W[key], key);
});

test("the tool packs a text file into a list file a page can load, and unpacks it again", () => {
  const dir = mkdtempSync(join(tmpdir(), "anna-gram-"));
  const tool = join(WORDS, "tools", "cli.mjs");
  const run = (...args) => spawnSync(process.execPath, [tool, ...args], { cwd: dir, encoding: "utf8" });
  try {
    writeFileSync(join(dir, "pets.txt"), "dog\r\ncat\n\n  emu  \n");
    const packed = run("pack", "pets.txt");
    assert.equal(packed.status, 0, packed.stderr);
    assert.match(packed.stdout, /pets\.js: the "pets" list, 3 words/);
    const file = readFileSync(join(dir, "pets.js"), "utf8");
    assert.deepEqual(W.unpack(listsIn(file).pets), ["cat", "dog", "emu"]);
    // Loading the file, as a page would, adds the list.
    require(join(dir, "pets.js"));
    assert.deepEqual(W.list("pets"), ["cat", "dog", "emu"]);
    assert.equal(run("unpack", "pets.js").stdout.trim().split("\n").join(), "cat,dog,emu");

    writeFileSync(join(dir, "order.txt"), "zebra\napple\nit's\n");
    const spaced = run("pack", "order.txt", "--name", "my-list", "--format", "spaced", "--out", "o.js");
    assert.equal(spaced.status, 0, spaced.stderr);
    assert.deepEqual(W.unpack(listsIn(readFileSync(join(dir, "o.js"), "utf8"))["my-list"]), ["zebra", "apple", "it's"]);

    const bad = run("pack", "order.txt");
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /"it's" can't go in a trie list/);
    assert.equal(run().status, 1, "no arguments: usage");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("list files packed under the library's old name, playset-words, still work", () => {
  const load = (...files) => {
    const page = createContext({});
    for (const code of files) runInContext(code, page);
    return runInContext("AnnaGram.names().join() + ':' + AnnaGram.list('old').join()", page);
  };
  const library = readFileSync(join(WORDS, "anna-gram.js"), "utf8");
  const fresh = fileFor("new", ["elk"]);
  const old = fileFor("old", ["cat", "dog"]).replaceAll("AnnaGramData", "PlaysetWordData");
  assert.match(load(old, fresh, library), /old.*:cat,dog$/);
  assert.match(load(library, old, fresh), /new.*:cat,dog$/);
});
