// Searching: find, pick, closest, ladders, grids, shapes, guesses and dictionaries, each checked against a slow, plain way.
//   node --test tests/search.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const W = createRequire(import.meta.url)("../anna-gram.js");
const ENABLE = W.list("enable");
const uses = (tiles) => (w) => {
  const left = [...tiles];
  return [...w].every((ch) => {
    const at = left.includes(ch) ? left.indexOf(ch) : left.indexOf("?");
    return at >= 0 && left.splice(at, 1);
  });
};

test("find gives the same words as a plain filter, for every clue", () => {
  const cases = [
    [{ pattern: "?r?n?" }, (w) => /^.r.n.$/.test(w)],
    [{ starts: "qu", ends: "t" }, (w) => w.startsWith("qu") && w.endsWith("t")],
    [{ contains: "m?n", length: 5 }, (w) => w.length === 5 && /m.n/.test(w)],
    [{ min: 20 }, (w) => w.length >= 20],
    [{ max: 2 }, (w) => w.length <= 2],
    [{ tiles: "tinsel" }, uses("tinsel")],
    [{ tiles: "qz??" }, uses("qz??")],
    [{ using: "aeglnpt", including: "g", min: 4 }, (w) => /^[aeglnpt]{4,}$/.test(w) && w.includes("g")],
    [{ including: "zz", without: "aeiou" }, (w) => /z.*z/.test(w) && !/[aeiou]/.test(w)],
    [{ pattern: "s????", without: "ae", ends: "y" }, (w) => /^s[^ae]{3}y$/.test(w)],
    [{ starts: "re", tiles: "retains" }, (w) => w.startsWith("re") && uses("retains")(w)],
    [{ length: 3, where: (w) => w === [...w].reverse().join("") }, (w) => /^(.).\1$/.test(w)],
    [{}, () => true],
    [{ using: "" }, () => false],
    [{ tiles: "" }, () => false],
  ];
  for (const [clues, plain] of cases) assert.deepEqual(W.find(clues), ENABLE.filter(plain), JSON.stringify(clues));
  assert.deepEqual(W.find({ starts: "QU", ends: "T" }), W.find({ starts: "qu", ends: "t" }), "any case");
});

test("find sorts, stops at a limit, and says when a clue is misspelled", () => {
  const all = W.find({ starts: "cr" });
  assert.deepEqual(W.find({ starts: "cr", limit: 3 }), all.slice(0, 3));
  const long = W.find({ starts: "cr", sort: "longest" });
  assert.ok(long.every((w, i) => !i || long[i - 1].length >= w.length));
  assert.equal(long.length, all.length);
  assert.deepEqual(W.find({ starts: "cr", sort: "longest", limit: 2 }), long.slice(0, 2));
  assert.equal(W.find({ starts: "th", sort: "known" })[0], "the");
  assert.equal(W.find({ length: 3, sort: "shortest" }, "everyday").length, W.find({ length: 3 }, "everyday").length);
  assert.throws(() => W.find({ startsWith: "a" }), /no option called "startsWith"/);
  assert.throws(() => W.find({ sort: "size" }), /no sort called "size"/);
});

test("pick is one of the words find gives, chosen by your rng", () => {
  const five = W.find({ length: 5 }, "everyday");
  assert.equal(
    W.pick({ length: 5 }, "everyday", () => 0),
    five[0],
  );
  assert.equal(
    W.pick({ length: 5 }, "everyday", () => 0.99999),
    five[five.length - 1],
  );
  assert.ok(W.isWord(W.pick()));
  assert.equal(W.pick({ pattern: "zzzzz" }), undefined);
});

/* ---------- one letter at a time ---------- */

const off = (a, b) => a.length === b.length && [...a].filter((ch, i) => ch !== b[i]).length;

test("neighbors differ by one letter", () => {
  for (const word of ["cold", "zebra", "qqq", "a", ""])
    assert.deepEqual(
      W.neighbors(word).sort(),
      ENABLE.filter((w) => off(word, w) === 1),
      word,
    );
});

test("a ladder is real, and as short as can be", () => {
  // A plain search out from the first word, over the four-letter words.
  const fours = ENABLE.filter((w) => w.length === 4);
  const far = new Map([["cold", 0]]);
  for (let layer = ["cold"]; layer.length;) {
    const next = [];
    for (const a of layer) for (const b of W.neighbors(a)) if (!far.has(b)) far.set(b, far.get(a) + 1) && next.push(b);
    layer = next;
  }
  for (const goal of fours.filter((w, i) => i % 150 === 0)) {
    const path = W.ladder("cold", goal);
    if (!far.has(goal)) assert.equal(path, null, goal);
    else {
      assert.equal(path.length - 1, far.get(goal), goal);
      assert.ok(path.every((w, i) => !i || (off(path[i - 1], w) === 1 && W.isWord(w))));
      assert.deepEqual([path[0], path[path.length - 1]], ["cold", goal]);
    }
  }
});

test("ladders: the ends needn't be words, rungs can be turned down, and no way is null", () => {
  assert.deepEqual(W.ladder("COLD", "cold"), ["cold"]);
  assert.deepEqual(W.ladder("cold", "cord"), ["cold", "cord"]);
  assert.equal(W.ladder("cold", "colder"), null);
  assert.equal(W.ladder("", ""), null);
  assert.equal(W.ladder("qqqq", "cold"), null);
  const toName = W.ladder("cold", "zard"); // zard isn't a word
  assert.ok(!W.isWord("zard") && toName.at(-1) === "zard" && W.isWord(toName.at(-2)));
  assert.deepEqual(W.ladder("zard", "cold").length, toName.length, "the same length both ways");
  const usual = W.ladder("cold", "warm");
  const other = W.ladder("cold", "warm", "enable", { where: (w) => w !== usual[2] });
  assert.ok(!other.includes(usual[2]) && other.at(-1) === "warm");
});

test("hooks add a letter at either end", () => {
  const { before, after } = W.hooks("lam");
  assert.deepEqual(
    before,
    [..."abcdefghijklmnopqrstuvwxyz"].filter((ch) => W.isWord(ch + "lam")),
  );
  assert.deepEqual(
    after,
    [..."abcdefghijklmnopqrstuvwxyz"].filter((ch) => W.isWord("lam" + ch)),
  );
  assert.ok(before.includes("c") && after.includes("b"));
});

/* ---------- a grid of letters ---------- */

test("grid finds what a word-by-word check finds, with real paths", () => {
  const cells = [..."tesaretlinsd"]; // 4 wide, 3 tall
  const near = (a, b) => a !== b && Math.abs((a % 4) - (b % 4)) < 2 && Math.abs((a >> 2) - (b >> 2)) < 2;
  const can = (word, at, used) =>
    !word ||
    cells.some(
      (ch, i) => ch === word[0] && !used.includes(i) && (at < 0 || near(at, i)) && can(word.slice(1), i, [...used, i]),
    );
  const found = W.grid(cells, 4);
  assert.deepEqual(
    found.map((f) => f.word).sort(),
    ENABLE.filter((w) => w.length > 2 && uses("tesaretlinsd")(w) && can(w, -1, [])),
  );
  for (const { word, path } of found) {
    assert.equal(path.map((i) => cells[i]).join(""), word);
    assert.equal(new Set(path).size, path.length, "each cell once");
    assert.ok(path.every((cell, i) => !i || near(path[i - 1], cell)));
  }
  assert.ok(
    found.every((f, i) => !i || found[i - 1].word.length >= f.word.length),
    "longest first",
  );
});

test("grid takes cells of two letters, empty cells, and boards of any shape", () => {
  assert.deepEqual(
    W.grid(["Qu", "i", "t", ""], 2).map((f) => f.word),
    ["quit"],
  );
  // Three cells in a line: t-a-p, so "pat" and "tap" but never "apt".
  assert.deepEqual(
    W.grid(["t", "a", "p"], [[1], [0, 2], [1]]).map((f) => f.word),
    ["pat", "tap"],
  );
  assert.throws(() => W.grid(["a"]), /number of columns/);
});

/* ---------- shapes, spelling and guesses ---------- */

test("shape names each new letter in turn, and sameShape finds the words that share it", () => {
  assert.equal(W.shape("hello"), "abccd");
  assert.equal(W.shape("Jelly"), W.shape("hello"));
  assert.deepEqual(
    W.sameShape("xqzzp"),
    ENABLE.filter((w) => w.length === 5 && W.shape(w) === "abccd"),
  );
  assert.deepEqual(W.sameShape(""), []);
});

test("closest finds every word within reach, nearest first", () => {
  // The plain table for edit distance, with swaps of neighbors.
  const distance = (a, b) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    return d[a.length][b.length];
  };
  for (const typo of ["recieve", "wierd", "ab", "definately", "hte"]) {
    const got = W.closest(typo, "enable", { limit: Infinity });
    assert.deepEqual(
      [...got].sort(),
      ENABLE.filter((w) => distance(typo, w) <= 2),
      typo,
    );
    assert.ok(
      got.every((w, i) => !i || distance(typo, got[i - 1]) <= distance(typo, w)),
      "nearest first",
    );
  }
  assert.equal(W.closest("recieve")[0], "receive");
  assert.equal(W.closest("zebra")[0], "zebra", "a word is its own nearest");
  assert.equal(W.closest("hte", "enable", { limit: 1, distance: 1 })[0], "the");
});

test("marks count repeated letters the way the game does", () => {
  assert.equal(W.marks("crane", "crane"), "ggggg");
  assert.equal(W.marks("allee", "eagle"), "yy-yg");
  assert.equal(W.marks("speed", "abide"), "--y-y");
  assert.equal(W.marks("SPEED", "erase"), "y-yy-");
  const left = W.fitting([["crane", W.marks("crane", "metre")]]);
  assert.ok(left.includes("metre") && !left.includes("crane") && left.every((w) => w.length === 5));
  assert.deepEqual(W.fitting([["cat", "ggg"]], ["cat", "cot"]), ["cat"]);
});

/* ---------- letters and lists ---------- */

test("clean, mask and maskSize", () => {
  assert.equal(W.clean(" It's 5 o'Clock"), "itsoclock");
  assert.equal(W.clean("a_b.*?", { blanks: true }), "a?b???");
  assert.equal(W.clean("abcdef", { max: 3 }), "abc");
  assert.equal(W.clean(null), "");
  assert.equal(W.mask("abc"), 7);
  assert.equal(W.mask("CAB'"), 7);
  assert.equal(W.maskSize(W.mask("letters")), 5);
});

test("points add up, with your own values too", () => {
  assert.equal(W.points("quiz"), 22);
  assert.equal(W.points("qu?z"), 21);
  assert.equal(W.points("abc", new Array(26).fill(2)), 6);
  assert.equal(
    W.LETTER_TILES.reduce((a, b) => a + b, 0),
    98,
  );
});

test("ranks give a word's place, and follow a list that's replaced", () => {
  const common = W.list("common");
  assert.equal(W.ranks().get(common[100]), 100);
  W.add("order", W.pack(["b", "a"], "spaced"));
  assert.equal(W.ranks("order").get("a"), 1);
  W.add("order", W.pack(["a", "b"], "spaced"));
  assert.equal(W.ranks("order").get("a"), 0);
});

test("fromText reads the kinds of files people have", () => {
  assert.deepEqual(W.fromText('\uFEFFZEBRA an animal\r\nant\n\n  bee, busy\nzebra\nit\'s\nre-do\ncafé\n"cat",1\n'), [
    "ant",
    "bee",
    "cat",
    "zebra",
  ]);
  assert.deepEqual(W.fromText("a\nab\nabc\nabcd", { min: 2, max: 3 }), ["ab", "abc"]);
});

test("a dictionary joins lists and keeps house rules", () => {
  const dict = W.dictionary({ lists: ["enable", "newer"], allow: ["Zoomer", "cat"], deny: ["aa"] });
  assert.ok(dict.has("QI") && dict.has("zoomer") && dict.has("zebra") && !dict.has("aa") && !dict.has("zzz"));
  const all = dict.words();
  assert.equal(all.length, ENABLE.length + W.list("newer").length + 1 - 1);
  assert.deepEqual(all, [...all].sort());
  assert.equal(dict.tries.length, 3);
  assert.ok(!W.dictionary().has("qi") && W.dictionary().has("aa"));
});

test("stats count lengths and letters", () => {
  const s = W.stats(["ab", "abc", "Ba"]);
  assert.deepEqual([s.count, s.shortest, s.longest, s.lengths], [3, 2, 3, { 2: 2, 3: 1 }]);
  assert.deepEqual(s.starts.slice(0, 3), [66.67, 33.33, 0]);
  assert.deepEqual(s.letters.slice(0, 3), [42.86, 42.86, 14.29]);
  assert.equal(W.stats("enable").count, ENABLE.length);
  assert.equal(W.stats([]).count, 0);
});
