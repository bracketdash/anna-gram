/*!
 * Playset words v1.1.2: word lists for word games, and the code to search them.
 * https://github.com/bracketdash/playset · MIT License · (c) Michael Hatch
 * (The lists have their own licenses: see the README.)
 *
 * A Playset plugin. Load it with Playset, and each list you need, in any order:
 *   <script src="playset.js" defer></script>
 *   <script src="playset-words.js" defer></script>
 *   <script src="lists/enable.js" defer></script>
 * then:
 *   Playset.words.list("enable")            every word, as an array
 *   Playset.words.isWord("zebra")           true
 *   Playset.words.match("h?ll?")            ["hallo", "hello", "hills", …]
 *   Playset.words.anagrams("tinsel")        ["elints", "enlist", "inlets", "listen", …]
 *   Playset.words.startingWith("quiz")      ["quiz", "quizmaster", …]
 * or let it fetch a list when it's first needed:
 *   const words = await Playset.words.load("enable");
 *
 * Lists in the box: "enable" (about 173,000 words for word games) and "common" (the
 * 46,000 most used words, most used first). Add your own with Playset.words.add(name, words).
 *
 * It doesn't need Playset: alone it's the global PlaysetWords, and in Node
 *   const words = require("playset-words");
 *
 * The guide: https://bracketdash.github.io/playset/words.html
 */
(function (root) {
  "use strict";

  const VERSION = "1.1.2";

  // Packed lists live here. Each list file adds itself, whether it loads before this file or after.
  const DATA = (root.PlaysetWordData = root.PlaysetWordData || {});
  // What's been unpacked, with the packed text it came from, so a list that's replaced is unpacked afresh.
  const cache = {}; // name → { from, words }: the list as an array
  const tries = {}; // name → { from, trie }: the list as a flat trie

  /* ---------- tries ----------
     A trie is written as letters: a lowercase letter steps into a child, an
     uppercase letter steps into a child that ends a word, and a number climbs
     back up that many levels. */

  /** Pack a list of words into the trie format. */
  function encodeTrie(words) {
    const trie = {};
    for (const word of [...words].sort()) {
      let node = trie;
      for (const ch of word) node = node[ch] || (node[ch] = {});
      node.$ = 1;
    }
    return JSON.stringify(trie)
      .replace(/"([a-z])":{/g, "$1")
      .replaceAll('"$":1', "$")
      .replace(/(\}+)/g, (c) => c.length)
      .replace(/([0-9]+),/g, "$1")
      .replaceAll("$,", "$")
      .replace(/([a-z])\$/g, (_, c) => c.toUpperCase());
  }

  /** Unpack the trie format into nested objects: { a: { $: 1, b: { ... } } }; $ marks a word's end. */
  function parseTrie(packed) {
    return JSON.parse(
      packed
        .replace(/([A-Z])/g, (c) => c.toLowerCase() + "$")
        .replace(/([a-z])/g, '"$1":{')
        .replace(/([0-9]+)/g, "$1,")
        .slice(0, -1)
        .replace(/\$([^0-9])/g, "$,$1")
        .replace(/([0-9]+)/g, (c) => "}".repeat(parseInt(c, 10)))
        .replaceAll("$", '"$":1'),
    );
  }

  /** Every word in a trie (packed or parsed). */
  function trieWords(trie) {
    const words = [];
    const stack = [[typeof trie === "string" ? parseTrie(trie) : trie, ""]];
    while (stack.length) {
      const [node, prefix] = stack.pop();
      if (node.$) words.push(prefix);
      for (const ch in node) if (ch !== "$") stack.push([node[ch], prefix + ch]);
    }
    return words;
  }

  /* ---------- flat tries ----------
     For solvers that walk a trie millions of times.
     Rather than unpack into objects, the packed text is read straight into
     typed arrays: each node has a letter, whether a word ends there, its
     first child and its next sibling. Node 0 is the root. Children come in
     alphabetical order, because the lists are packed sorted. */

  /**
   * Read a packed trie into flat arrays. With { parents: true } each node also
   * gets its parent, its depth and a bitmask of the letters on its path
   * (bit 0 for a, bit 25 for z), and the trie its deepest depth.
   */
  function compileTrie(packed, { parents = false } = {}) {
    let size = 1;
    for (let i = 0; i < packed.length; i++) {
      const c = packed.charCodeAt(i) | 32;
      if (c >= 97 && c <= 122) size++;
    }
    const letter = new Uint8Array(size);
    const end = new Uint8Array(size);
    const child = new Int32Array(size).fill(-1);
    const next = new Int32Array(size).fill(-1);
    const last = new Int32Array(size).fill(-1); // each node's newest child, to link the next one on
    const parent = parents ? new Int32Array(size).fill(-1) : null;
    const depth = parents ? new Uint8Array(size) : null;
    let maxDepth = 0;
    let count = 1;
    const stack = [0];
    for (let i = 0; i < packed.length; i++) {
      const c = packed.charCodeAt(i);
      if (c >= 48 && c <= 57) {
        let n = c - 48;
        while (i + 1 < packed.length && packed.charCodeAt(i + 1) >= 48 && packed.charCodeAt(i + 1) <= 57) {
          n = n * 10 + packed.charCodeAt(++i) - 48;
        }
        stack.length = Math.max(1, stack.length - n);
        continue;
      }
      const lower = c | 32;
      if (lower < 97 || lower > 122) continue;
      const p = stack[stack.length - 1];
      const node = count++;
      letter[node] = lower - 97;
      end[node] = c < 97 ? 1 : 0;
      if (last[p] < 0) child[p] = node;
      else next[last[p]] = node;
      last[p] = node;
      if (parents) {
        parent[node] = p;
        depth[node] = depth[p] + 1;
        if (depth[node] > maxDepth) maxDepth = depth[node];
      }
      stack.push(node);
    }
    let mask = null;
    if (parents) {
      mask = new Uint32Array(size);
      for (let n = 1; n < size; n++) mask[n] = mask[parent[n]] | (1 << letter[n]);
    }

    /** The child of `node` for the letter code `l` (0 for a to 25 for z), or -1. */
    function step(node, l) {
      for (let c = child[node]; c >= 0; c = next[c]) {
        if (letter[c] === l) return c;
        if (letter[c] > l) return -1;
      }
      return -1;
    }
    /** The node where lowercase `word` ends, or -1 if it isn't a word. */
    function find(word) {
      let node = 0;
      for (let i = 0; i < word.length && node >= 0; i++) {
        const l = word.charCodeAt(i) - 97;
        node = l >= 0 && l < 26 ? step(node, l) : -1;
      }
      return node > 0 && end[node] ? node : -1;
    }
    const has = (word) => find(word) > 0;

    return { size, letter, end, child, next, parent, depth, mask, maxDepth, step, find, has };
  }

  /* ---------- columns ----------
     For lists where every word is the same length. Each word is reversed and
     the list sorted; then each column of letters is written as runs, such as
     "a3b" for a, a, a, b. Columns are separated by semicolons. */

  /** Pack same-length words by column. */
  function encodeColumns(words) {
    const rows = words.map((w) => [...w].reverse().join("")).sort();
    const width = rows.length ? rows[0].length : 0;
    const columns = [];
    for (let i = 0; i < width; i++) {
      let out = "";
      let prev = null;
      let run = 0;
      const flush = () => {
        if (prev !== null) out += prev + (run > 1 ? run : "");
      };
      for (const row of rows) {
        if (row[i] === prev) run++;
        else {
          flush();
          prev = row[i];
          run = 1;
        }
      }
      flush();
      columns.push(out);
    }
    return columns.join(";");
  }

  /** Unpack words packed by column, in their packed order. */
  function decodeColumns(packed) {
    const columns = packed.split(";").map((col) => {
      const letters = [];
      for (const [, ch, n] of col.matchAll(/([a-z])([0-9]+)?/g)) {
        for (let k = n ? parseInt(n, 10) : 1; k > 0; k--) letters.push(ch);
      }
      return letters;
    });
    return columns[0].map((_, row) =>
      columns
        .map((col) => col[row])
        .reverse()
        .join(""),
    );
  }

  /* ---------- the lists ---------- */

  /** The lists that come with the plugin. Each is a file in lists/. */
  const BUILT_IN = ["enable", "common"];

  /** How a packed list is packed: "trie", "columns" or "spaced". */
  function formatOf(packed) {
    if (packed.includes(" ")) return "spaced"; // first, as its words can hold anything else
    if (packed.startsWith("{")) return "trie";
    return packed.includes(";") || /[0-9]/.test(packed) ? "columns" : "spaced";
  }

  /**
   * Pack an array of words. The format is "trie" (the default: smallest for big lists, and
   * searchable while still packed), "columns" (smallest when every word is the same length)
   * or "spaced" (keeps the order, and any characters but spaces). Tries and columns take
   * lowercase a to z only.
   */
  function pack(words, format = "trie") {
    if (format === "spaced") {
      const bad = words.find((w) => /\s/.test(w) || w === "");
      if (bad !== undefined)
        throw new Error(`Playset words: "${bad}" can't go in a spaced list (no spaces or empty words).`);
      const text = words.join(" ");
      // One word alone, such as "mp3", could pass for another format: a space after it settles that.
      return formatOf(text) === "spaced" ? text : text + " ";
    }
    if (format !== "trie" && format !== "columns")
      throw new Error(`Playset words: no format called "${format}" (trie, columns or spaced).`);
    const bad = words.find((w) => !/^[a-z]+$/.test(w));
    if (bad !== undefined)
      throw new Error(`Playset words: "${bad}" can't go in a ${format} list (lowercase a to z only). Use "spaced".`);
    if (format === "columns" && words.some((w) => w.length !== words[0].length))
      throw new Error("Playset words: a columns list needs every word to be the same length.");
    return format === "trie" ? encodeTrie(words) : encodeColumns(words);
  }

  /** Unpack a packed list into an array of words. */
  function unpack(packed) {
    const format = formatOf(packed);
    if (format === "trie") return trieWords(packed).sort();
    if (format === "columns") return decodeColumns(packed);
    return packed.split(" ").filter(Boolean);
  }

  /** The names of the lists that are loaded now. */
  const names = () => Object.keys(DATA);

  /** Is this list loaded? */
  const has = (name) => typeof DATA[name] === "string";

  /**
   * Add a list of your own, or replace one: an array of words, or text that's already packed.
   *   Playset.words.add("animals", ["cat", "dog", "emu"]);
   * An array is packed as a trie when it can be (lowercase a to z), so the lookups work on it.
   */
  function add(name, words) {
    if (typeof name !== "string" || !name) throw new TypeError("Playset words: a list needs a name.");
    let packed = words;
    if (Array.isArray(words)) packed = pack(words, words.every((w) => /^[a-z]+$/.test(w)) ? "trie" : "spaced");
    if (typeof packed !== "string") throw new TypeError("Playset words: add takes an array of words, or packed text.");
    DATA[name] = packed;
  }

  /** The packed text of a list. In Node, a list in the box is read from its file when first asked for. */
  function packed(name) {
    if (!has(name) && BUILT_IN.includes(name) && typeof require === "function" && typeof module === "object") {
      require("./lists/" + name + ".js");
    }
    if (!has(name)) {
      const hint = BUILT_IN.includes(name)
        ? `Load lists/${name}.js, or wait for Playset.words.load("${name}").`
        : `Add it with Playset.words.add("${name}", words), or load its file.`;
      throw new Error(`Playset words: the "${name}" list isn't loaded. ${hint}`);
    }
    return DATA[name];
  }

  /**
   * A list as an array of words: a trie or columns list in alphabetical order, a spaced
   * list in its own order. Unpacked once, then kept, so don't change it.
   */
  function list(name = "enable") {
    const from = packed(name);
    if (!cache[name] || cache[name].from !== from) cache[name] = { from, words: unpack(from) };
    return cache[name].words;
  }

  // Where this file came from, so load() can find lists/ beside it.
  const script = typeof document !== "undefined" && document.currentScript ? document.currentScript.src : "";
  const loading = {};

  /**
   * Fetch a list if it isn't loaded yet, then give it as an array: a Promise.
   *   const words = await Playset.words.load("enable");
   * A list in the box comes from the lists/ folder beside this file (change the folder with
   * Playset.words.base = "https://…/lists/"; an ES module can't tell where it is, so there
   * it's lists/ beside the page until you set it). For your own, pass its address:
   *   await Playset.words.load("animals", "words/animals.js");
   * made with the packing tool (see the README). In Node it reads the file.
   */
  function load(name = "enable", url) {
    if (has(name)) return Promise.resolve(list(name));
    if (typeof document === "undefined") {
      return new Promise((resolve) => {
        if (url && typeof require === "function") require(url);
        resolve(list(name));
      });
    }
    if (!loading[name]) {
      loading[name] = new Promise((resolve, reject) => {
        const el = document.createElement("script");
        el.src = url || api.base + name + ".js";
        el.onload = () =>
          has(name)
            ? resolve()
            : reject(new Error(`Playset words: ${el.src} loaded, but it isn't the "${name}" list.`));
        el.onerror = () => reject(new Error(`Playset words: couldn't load the "${name}" list from ${el.src}.`));
        document.head.appendChild(el);
      }).finally(() => delete loading[name]);
    }
    return loading[name].then(() => list(name));
  }

  /* ---------- looking things up ----------
     These walk the list as a flat trie, so they're quick even on the biggest list. They
     take lowercase or capital letters, and work on any list of plain a-to-z words. */

  /** A list as a flat trie (see compileTrie): made once, then kept. */
  function trie(name = "enable") {
    const from = packed(name);
    if (!tries[name] || tries[name].from !== from) {
      const text = formatOf(from) === "trie" ? from : encodeTrie(unpack(from).filter((w) => /^[a-z]+$/.test(w)));
      tries[name] = { from, trie: compileTrie(text) };
    }
    return tries[name].trie;
  }

  /** Is this a word in the list? */
  function isWord(word, name = "enable") {
    return trie(name).has(String(word).toLowerCase());
  }

  const LETTERS = "abcdefghijklmnopqrstuvwxyz";

  /** Every word under `node`, whose letters so far are `prefix`, in alphabetical order. */
  function collect(t, node, prefix, out, limit) {
    if (out.length >= limit) return;
    if (t.end[node]) out.push(prefix);
    for (let c = t.child[node]; c >= 0 && out.length < limit; c = t.next[c])
      collect(t, c, prefix + LETTERS[t.letter[c]], out, limit);
  }

  /** The words that start with `prefix` (the prefix itself too, if it's a word), in alphabetical order. */
  function startingWith(prefix, name = "enable", { limit = Infinity } = {}) {
    const t = trie(name);
    const start = String(prefix).toLowerCase();
    let node = 0;
    for (const ch of start) {
      const l = ch.charCodeAt(0) - 97;
      node = l >= 0 && l < 26 ? t.step(node, l) : -1;
      if (node < 0) return [];
    }
    const out = [];
    if (node === 0) for (let c = t.child[0]; c >= 0; c = t.next[c]) collect(t, c, LETTERS[t.letter[c]], out, limit);
    else collect(t, node, start, out, limit);
    return out;
  }

  /**
   * The words that fit a pattern of letters and blanks: match("h?ll?") gives hello, hills
   * and so on. A blank is ?, _ or a dot, and stands for any one letter.
   */
  function match(pattern, name = "enable") {
    const t = trie(name);
    const want = String(pattern).toLowerCase();
    const out = [];
    (function walk(node, i, sofar) {
      if (i === want.length) {
        if (t.end[node]) out.push(sofar);
        return;
      }
      const ch = want[i];
      if (ch === "?" || ch === "_" || ch === ".") {
        for (let c = t.child[node]; c >= 0; c = t.next[c]) walk(c, i + 1, sofar + LETTERS[t.letter[c]]);
        return;
      }
      const l = ch.charCodeAt(0) - 97;
      const c = l >= 0 && l < 26 ? t.step(node, l) : -1;
      if (c >= 0) walk(c, i + 1, sofar + ch);
    })(0, 0, "");
    return out;
  }

  /**
   * The words that can be made from some letters, each used at most once: longest first,
   * then alphabetical. A ? is a blank tile, any letter.
   *   anagrams("tinsel")                          every word of 2 letters or more
   *   anagrams("tinsel", "enable", { min: 6 })    only the ones that use them all
   */
  function anagrams(letters, name = "enable", { min = 2, max = Infinity } = {}) {
    const t = trie(name);
    const have = new Array(26).fill(0);
    let blanks = 0;
    for (const ch of String(letters).toLowerCase()) {
      const l = ch.charCodeAt(0) - 97;
      if (l >= 0 && l < 26) have[l]++;
      else if (ch === "?") blanks++;
    }
    const out = [];
    (function walk(node, sofar) {
      if (t.end[node] && sofar.length >= min) out.push(sofar);
      if (sofar.length >= max) return;
      for (let c = t.child[node]; c >= 0; c = t.next[c]) {
        const l = t.letter[c];
        if (have[l] > 0) {
          have[l]--;
          walk(c, sofar + LETTERS[l]);
          have[l]++;
        } else if (blanks > 0) {
          blanks--;
          walk(c, sofar + LETTERS[l]);
          blanks++;
        }
      }
    })(0, "");
    return [...new Set(out)].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
  }

  /** Common English contractions, for games that accept words like don't. */
  const CONTRACTIONS = `
don't doesn't didn't can't couldn't won't wouldn't shouldn't isn't aren't wasn't weren't hasn't haven't
hadn't i'm i've i'll i'd you're you've you'll you'd he's he'll he'd she's she'll she'd it's it'll we're
we've we'll we'd they're they've they'll they'd that's there's what's who's let's here's where's ain't
o'clock mustn't needn't`
    .trim()
    .split(/\s+/);

  /* ---------- how likely a word is ---------- */

  /** How often each letter turns up in English text, in percent, a to z. */
  const LETTER_FREQ = [
    8.2, 1.5, 2.8, 4.3, 12.7, 2.2, 2.0, 6.1, 7.0, 0.15, 0.8, 4.0, 2.4, 6.7, 7.5, 1.9, 0.1, 6.0, 6.3, 9.1, 2.8, 1.0, 2.4,
    0.15, 2.0, 0.07,
  ];

  /**
   * A cost for every word, about how surprising it is in bits: the most used
   * words cost the least. By Zipf's law surprise grows by one each time a
   * word's rank doubles, so a ranked word costs `rank` × log2(its rank).
   *   ranked        the most used words, most used first (words.list("common"))
   *   contractions  words like don't (words.CONTRACTIONS)
   *   all           every other word allowed (a bigger list, such as words.list("enable"))
   *   rank, contraction, rare   the costs; rare is for words only in `all`
   *   rareMinLength skip words in `all` shorter than this (short rare words are mostly noise)
   *   decimals      round ranked costs to this many places (leave out to keep them exact)
   * A word in more than one list keeps its lowest cost. Returns a Map of word to cost.
   */
  function wordCosts({
    ranked = [],
    contractions = [],
    all = [],
    rank = 1,
    contraction = 4,
    rare = 16,
    rareMinLength = 0,
    decimals,
  } = {}) {
    const cost = new Map();
    const put = (w, c) => {
      if (!/^[a-z]+(?:'[a-z]+)?$/.test(w)) return;
      const old = cost.get(w);
      if (old === undefined || c < old) cost.set(w, c);
    };
    const round = decimals === undefined ? (x) => x : (x) => Math.round(x * 10 ** decimals) / 10 ** decimals;
    all.forEach((w) => {
      if (w.length >= rareMinLength) put(w, rare);
    });
    contractions.forEach((w) => put(w, contraction));
    ranked.forEach((w, i) => put(w, round(rank * Math.log2(i + 1))));
    return cost;
  }

  /* ---------- the plugin ---------- */

  const api = {
    version: VERSION,
    list,
    load,
    add,
    has,
    names,
    packed,
    trie,
    isWord,
    match,
    anagrams,
    startingWith,
    pack,
    unpack,
    formatOf,
    encodeTrie,
    parseTrie,
    trieWords,
    compileTrie,
    encodeColumns,
    decodeColumns,
    wordCosts,
    CONTRACTIONS,
    LETTER_FREQ,
    /** The folder load() fetches the lists in the box from. Set it to move them. */
    base: script ? script.slice(0, script.lastIndexOf("/") + 1) + "lists/" : "lists/",
  };

  /** The Playset plugin: Playset.words is everything above. */
  api.plugin = { name: "words", version: VERSION, install: () => api };

  if (typeof module === "object" && module.exports) module.exports = api;
  root.PlaysetWords = api;
  // Install into Playset now, or as soon as it loads.
  (root.PlaysetPlugins = root.PlaysetPlugins || []).push(api.plugin);
})(typeof globalThis !== "undefined" ? globalThis : this);
