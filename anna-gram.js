/*!
 * AnnaGram v1.2.0: word lists for word games, and the code to search them.
 * https://github.com/bracketdash/anna-gram · MIT License · (c) Michael Hatch
 * (The lists have their own licenses: see the README.)
 *
 * It works alone, and it's a Playset plugin: with Playset on the page, it's Playset.AnnaGram.
 * Load it and each list you need, in any order:
 *   <script src="anna-gram.js" defer></script>
 *   <script src="lists/enable.js" defer></script>
 * then:
 *   AnnaGram.list("enable")            every word, as an array
 *   AnnaGram.isWord("zebra")           true
 *   AnnaGram.match("h?ll?")            ["hallo", "halls", "hello", …]
 *   AnnaGram.anagrams("tinsel")        ["elints", "enlist", "inlets", "listen", …]
 *   AnnaGram.startingWith("quiz")      ["quiz", "quizmaster", …]
 *   AnnaGram.find({ starts: "qu", ends: "t", length: 5 })
 * or let it fetch a list when it's first needed:
 *   const words = await AnnaGram.load("enable");
 *
 * Lists in the box: "enable" (about 173,000 words for word games), "common" (the 46,000
 * most used words, most used first), "everyday" (the words in both, most used first, less the rude ones) and
 * "newer" (words that came along after enable). Add your own with AnnaGram.add(name, words).
 *
 * In Node:
 *   const words = require("anna-gram");
 *
 * The guide: https://bracketdash.github.io/anna-gram/guide.html
 */
(function (root) {
  "use strict";

  const VERSION = "1.2.0";

  // Packed lists live here. Each list file adds itself, whether it loads before this file or after.
  // PlaysetWordData is the name files packed by playset-words use (this library's old name), so it's the same object.
  const DATA = Object.assign(root.AnnaGramData || {}, root.PlaysetWordData);
  root.AnnaGramData = root.PlaysetWordData = DATA;
  // What's been unpacked, with the packed text it came from, so a list that's replaced is unpacked afresh.
  const cache = {}; // name → { from, words }: the list as an array
  const tries = {}; // name → { from, trie }: the list as a flat trie
  const places = {}; // name → { from, map }: each word's place in the list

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
  const BUILT_IN = ["enable", "common", "everyday", "newer"];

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
        throw new Error(`AnnaGram: "${bad}" can't go in a spaced list (no spaces or empty words).`);
      const text = words.join(" ");
      // One word alone, such as "mp3", could pass for another format: a space after it settles that.
      return formatOf(text) === "spaced" ? text : text + " ";
    }
    if (format !== "trie" && format !== "columns")
      throw new Error(`AnnaGram: no format called "${format}" (trie, columns or spaced).`);
    const bad = words.find((w) => !/^[a-z]+$/.test(w));
    if (bad !== undefined)
      throw new Error(`AnnaGram: "${bad}" can't go in a ${format} list (lowercase a to z only). Use "spaced".`);
    if (format === "columns" && words.some((w) => w.length !== words[0].length))
      throw new Error("AnnaGram: a columns list needs every word to be the same length.");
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
   *   AnnaGram.add("animals", ["cat", "dog", "emu"]);
   * An array is packed as a trie when it can be (lowercase a to z), so the lookups work on it.
   */
  function add(name, words) {
    if (typeof name !== "string" || !name) throw new TypeError("AnnaGram: a list needs a name.");
    let packed = words;
    if (Array.isArray(words)) packed = pack(words, words.every((w) => /^[a-z]+$/.test(w)) ? "trie" : "spaced");
    if (typeof packed !== "string") throw new TypeError("AnnaGram: add takes an array of words, or packed text.");
    DATA[name] = packed;
  }

  /** The packed text of a list. In Node, a list in the box is read from its file when first asked for. */
  function packed(name) {
    if (!has(name) && BUILT_IN.includes(name) && typeof require === "function" && typeof module === "object") {
      require("./lists/" + name + ".js");
    }
    if (!has(name)) {
      const hint = BUILT_IN.includes(name)
        ? `Load lists/${name}.js, or wait for AnnaGram.load("${name}").`
        : `Add it with AnnaGram.add("${name}", words), or load its file.`;
      throw new Error(`AnnaGram: the "${name}" list isn't loaded. ${hint}`);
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
   *   const words = await AnnaGram.load("enable");
   * A list in the box comes from the lists/ folder beside this file (change the folder with
   * AnnaGram.base = "https://…/lists/"; an ES module can't tell where it is, so there
   * it's lists/ beside the page until you set it). For your own, pass its address:
   *   await AnnaGram.load("animals", "words/animals.js");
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
          has(name) ? resolve() : reject(new Error(`AnnaGram: ${el.src} loaded, but it isn't the "${name}" list.`));
        el.onerror = () => reject(new Error(`AnnaGram: couldn't load the "${name}" list from ${el.src}.`));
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

  /* ---------- searching a list ----------
     These take the list's name last (or just before their options), like the lookups above. */

  const codeOf = (ch) => ch.charCodeAt(0) - 97;
  const isBlank = (ch) => ch === "?" || ch === "_" || ch === ".";

  /** Just the letters of some typed text, in lowercase. With { blanks: true }, ? stays, and _ . * and spaces become ?. */
  function clean(text, { blanks = false, max = Infinity } = {}) {
    let out = String(text == null ? "" : text).toLowerCase();
    out = blanks ? out.replace(/[\s_.*]/g, "?").replace(/[^a-z?]/g, "") : out.replace(/[^a-z]/g, "");
    return out.slice(0, max);
  }

  /** A bit for each letter in a word: 1 for a, 2 for b, 4 for c and so on. Quick to compare: a word fits in `all` when !(mask(word) & ~all). */
  function mask(word) {
    let m = 0;
    for (let i = 0; i < word.length; i++) {
      const l = (word.charCodeAt(i) | 32) - 97;
      if (l >= 0 && l < 26) m |= 1 << l;
    }
    return m;
  }

  /** How many different letters a mask holds. */
  function maskSize(m) {
    let n = 0;
    for (; m; m &= m - 1) n++;
    return n;
  }

  // The words isRude() knows, packed. Made from sources/rude.rot13.txt by npm run lists; don't edit it here.
  const RUDE =
    "{abOS3naLlY4tinegrOisM8porNographiC2Y13uSeS5rsED1holES5S1Y4sSeS2holES5wipE7badasSeS6starDieS3lY2S1Y6tshiT6estialitY9itcHeD1N1rieS3Y2S2ieR1sT3lY2NesSeS5G3S1Y5lowjoBS7ollocKS6neRS4oBieS3S4rainfaG7uggeReD2ieS2nG3S1Y5llshiTS1teD1R2inG10ttheaDS4olE8chickenshiTS9namaN2eN4KS1Y5liToraL2ideS3SeS6S4ocKheaD4SuckeRS3inG9ocHeS2iE4liES4NS4uM1nnilinguSeS10TS4yberporNS10dagOeS2S3rkeYS3iES3Y4icKeD2heaDS5inG3S3ldOES2S4pshiTS7ogshiT6umbasS6ykES1Y5ejaculatED1S2inG2oNS3vE3oRS1Y11faGgeD1RY3ieR1sT3nGlY5oTeD2inGS4rieS3Y2S1Y3Y2oTeD1RS3inGS4S1Y3S3elcH2latED1S2inG2ONS2S3oRS3riceS3XeS9minazIS8ucKeD1RS3facE4heaD4iNG3ofFS4S1uPS3wiT7gangbanGeD1RS3inG3S8obshitES7oKS4yPpeD1RS3inG4S4handjoB5rdasSeS8omOS3nkeYS3iES3Y3rnY2seshiTS10incesTS1uouSlY2nesSeS14juNS6jaPS3eweD2inG5igaboOS6sMS3zZ4kaffiRS4iRS5ickasS5kES5labiA4esbOS4ZeS2zA1eS2iES3O1Y5masturbatED1S2inG2oNaL2S4oRS1Y11ingE4ofoS3lesTatioNS6eD1RS3fuLlY5inG3S5ngoloiDS8therfucKeRS3iNG12ulattOeS2isM3S8nazIficatioNS7eD1S3YinG5isM3SM5egresS3OdoM3eS2fY2heaD3ooD4iDaL2S2sH1M2zatioN5E3likE3oiD4phiLE1isM1T3S3obES2iAC1S2sT7S1tiC7iggArDeD2inG2zE3linesSeS5G3Y2nesS4S3S2eRdoM3fisH4goosE5heaD4isH1M3linG4S1toE3weeD4Y7orgasMeD2iC1nG3S4ieS3Y3utbitcHeD1S2inG10verfaGgeD10paederasT5ophilES9kI3ederasTiCallY5eS3S1Y6ophilES2iAC1S2C8nilE2SeS6hallIC2uSeS8ickaninnieS3Y8sSanTS4eD1RS2S2inG3Y4ooftaHS3eRS5ntanGS6vES2Y3rNerastiC7ieR1sT4OcraT4grapHeRS3iCallY5eS2sT3Y6logicaL7S2S1Y4ronegrOisM10ussieS3Y5quimS5rapED1RS2S2inG2sTS6edskiNS6tarDeD2S7sambOS5crotAL2uMS7emeN2inegrO5pornographiC1eS3Y14heeneyS3iES3Y3getZ5icksAS5TbaG3E1faceD5heaDS4olE2usE5lesS3isTS4oaDS5StorM5teD1R2ieR1sT3NG3Y5kanKeD1RS3ieR1sT3nG3S1Y5luThooD4S1teRY3ieR1sT3kiN3sHlY2nesSeS9Y5martasSeS8egmAS6odomisTS3tESS4zED1S2inG5Y4nofabitcH8uvabitcH10pastiCS5ZeS2ZeS5iCKS2S4quaWS5uperbitcHeS12testiclES8iTS1tiES3Y4rannieS3Y5urDS4waTS5unfaggeD3oteD7negrO7vaginAE1LlY3S6ulvAE1L1S6wanKeD1RS3inG3S1Y4etbacKS7horEDoMS4housES6likE4masteRlY2S1Y6ongeRS3inG7ShiP3oNS5inG2sHlY2nesS10iseasSeS8oGgisH4S2PS4yiDS5";
  let rude = null;

  /**
   * Is this a word to keep off the page unless the player typed it: swearing, slurs and crude words?
   * The lists have them, since word games allow many of them. Nothing else here leaves them out for you:
   *   words.find({ using: "aeglnpt", where: (w) => !words.isRude(w) })
   * Some have an innocent meaning too. Needs no list loaded.
   */
  function isRude(word) {
    if (!rude) rude = new Set(trieWords(RUDE));
    return rude.has(clean(word));
  }

  /** Each word's place in a list, from 0, as a Map: in "common", how well known a word is. Made once, then kept. */
  function ranks(name = "common") {
    const from = packed(name);
    if (!places[name] || places[name].from !== from) {
      const map = new Map();
      list(name).forEach((w, i) => map.has(w) || map.set(w, i));
      places[name] = { from, map };
    }
    return places[name].map;
  }

  const az = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const SORTS = {
    az: () => az,
    longest: () => (a, b) => b.length - a.length || az(a, b),
    shortest: () => (a, b) => a.length - b.length || az(a, b),
    known: () => {
      const rank = ranks("common");
      const of = (w) => (rank.has(w) ? rank.get(w) : Infinity);
      return (a, b) => (of(a) === of(b) ? az(a, b) : of(a) - of(b));
    },
  };

  /**
   * Every word that fits all the clues you give, in alphabetical order:
   *   pattern    the whole word, with ? for any letter: "h?ll?"
   *   starts, ends, contains   a piece of the word (contains may have ? too)
   *   length, min, max         how many letters
   *   tiles      made from these letters, each used at most once; ? is a blank tile
   *   using      made only of these letters, each as often as you like
   *   including  has all of these letters (twice, if given twice)
   *   without    has none of these letters
   *   where      a function of your own: (word) => true to keep it
   *   sort       "az", "longest", "shortest" or "known" (best known first; needs the common list)
   *   limit      stop after this many
   *   words.find({ using: "aeglnpt", including: "g", min: 4 })
   */
  function find(options = {}, name = "enable") {
    const { where, sort = "az", limit = Infinity } = options;
    if (!SORTS[sort]) throw new Error(`AnnaGram: no sort called "${sort}" (az, longest, shortest or known).`);
    const known = ["pattern", "starts", "ends", "contains", "length", "min", "max", "tiles", "using", "including"];
    known.push("without", "where", "sort", "limit");
    const odd = Object.keys(options).find((key) => !known.includes(key));
    if (odd) throw new Error(`AnnaGram: find has no option called "${odd}" (${known.join(", ")}).`);
    const text = (key) => (options[key] ? String(options[key]).toLowerCase() : "");
    const pattern = text("pattern");
    const starts = text("starts");
    const ends = text("ends");
    const contains = text("contains");
    const tiles = text("tiles");
    const using = options.using === undefined ? -1 : mask(text("using"));
    const without = mask(text("without"));
    const must = new Array(26).fill(0);
    for (const ch of clean(text("including"))) must[codeOf(ch)]++;
    const needs = must.map((n, l) => [l, n]).filter(([, n]) => n);
    const have = new Array(26).fill(0);
    let blanks = 0;
    for (const ch of tiles) {
      if (isBlank(ch)) blanks++;
      else if (ch >= "a" && ch <= "z") have[codeOf(ch)]++;
    }
    const min = Math.max(options.min || 0, options.length || 0, pattern.length);
    const max = Math.min(
      options.max || Infinity,
      options.length || Infinity,
      pattern.length || Infinity,
      options.tiles === undefined ? Infinity : have.reduce((a, b) => a + b, blanks),
    );
    const piece = contains
      ? new RegExp([...contains].map((ch) => (isBlank(ch) ? "." : ch.replace(/[^a-z]/, "\\$&"))).join(""))
      : null;

    const t = trie(name);
    const out = [];
    const stop = sort === "az" ? limit : Infinity;
    // Which letters may go at each depth: the pattern's, the start's, and never one that's ruled out.
    const allowed = (l, depth) => {
      if (without & (1 << l) || !(using & (1 << l))) return false;
      if (depth < starts.length && codeOf(starts[depth]) !== l) return false;
      return depth >= pattern.length || isBlank(pattern[depth]) || codeOf(pattern[depth]) === l;
    };
    (function walk(node, word) {
      const size = word.length;
      if (
        t.end[node] &&
        size >= min &&
        size >= starts.length &&
        word.endsWith(ends) &&
        (!piece || piece.test(word)) &&
        needs.every(([l, n]) => word.split(LETTERS[l]).length > n) &&
        (!where || where(word))
      )
        out.push(word);
      if (size >= max) return;
      for (let c = t.child[node]; c >= 0 && out.length < stop; c = t.next[c]) {
        const l = t.letter[c];
        if (!allowed(l, size)) continue;
        if (options.tiles === undefined) walk(c, word + LETTERS[l]);
        else if (have[l]) {
          have[l]--;
          walk(c, word + LETTERS[l]);
          have[l]++;
        } else if (blanks) {
          blanks--;
          walk(c, word + LETTERS[l]);
          blanks++;
        }
      }
    })(0, "");
    if (sort !== "az") out.sort(SORTS[sort]());
    return out.length > limit ? out.slice(0, limit) : out;
  }

  /** One random word that fits the clues find() takes, or undefined if none does. Pass your own `rng` (such as a seeded one) for a daily puzzle. */
  function pick(options = {}, name = "enable", rng = Math.random) {
    const from = find(options, name);
    return from[Math.floor(rng() * from.length)];
  }

  /** The words you get by changing one letter of `word`, which needn't be a word itself. */
  function neighbors(word, name = "enable") {
    const t = trie(name);
    const w = clean(word);
    const out = [];
    let before = 0; // the node for the letters before place i
    for (let i = 0; i < w.length && before >= 0; i++) {
      for (let c = t.child[before]; c >= 0; c = t.next[c]) {
        if (LETTERS[t.letter[c]] === w[i]) continue;
        let node = c;
        for (let k = i + 1; k < w.length && node >= 0; k++) node = t.step(node, codeOf(w[k]));
        if (node >= 0 && t.end[node]) out.push(w.slice(0, i) + LETTERS[t.letter[c]] + w.slice(i + 1));
      }
      before = t.step(before, codeOf(w[i]));
    }
    return out;
  }

  /**
   * A shortest word ladder, changing one letter at a time: ["cold", "cord", "card", "ward", "warm"].
   * null if there isn't one. The two ends needn't be words. `where` can turn down rungs: (word) => false.
   */
  function ladder(from, to, name = "enable", { where } = {}) {
    const start = clean(from);
    const goal = clean(to);
    if (!start || start.length !== goal.length) return null;
    const came = new Map([[start, null]]);
    const goalNear = new Set(neighbors(goal, name)); // the end may not be a word, so it's reached from beside it
    let one = 0;
    for (let i = 0; i < start.length; i++) if (start[i] !== goal[i]) one++;
    if (one === 1) return [start, goal];
    for (let layer = [start]; layer.length && !came.has(goal);) {
      const next = [];
      for (const word of layer) {
        const steps = neighbors(word, name).filter((w) => w === goal || !where || where(w));
        if (goalNear.has(word)) steps.push(goal);
        for (const w of steps) {
          if (came.has(w)) continue;
          came.set(w, word);
          next.push(w);
        }
      }
      layer = next;
    }
    if (!came.has(goal)) return null;
    const path = [];
    for (let w = goal; w !== null; w = came.get(w)) path.unshift(w);
    return path;
  }

  /** The letters that make a new word when added before or after one: hooks("lam") gives { before: ["b", "c", "f", "s"], after: ["a", "b", …] }. */
  function hooks(word, name = "enable") {
    const t = trie(name);
    const w = clean(word);
    const fits = (make) => [...LETTERS].filter((ch) => t.has(make(ch)));
    return { before: fits((ch) => ch + w), after: fits((ch) => w + ch) };
  }

  /**
   * Every word in a grid of letters, stepping from cell to touching cell and using each cell once,
   * with one way to spell it: [{ word, path }, …], longest first. `cells` is a flat array, one string
   * for each cell ("qu" is fine). `near` is how many columns the grid has, or, for a board of any
   * other shape, an array of the cells that touch each cell.
   */
  function grid(cells, near, name = "enable", { min = 3 } = {}) {
    const t = trie(name);
    const n = cells.length;
    let touching = near;
    if (!Array.isArray(near)) {
      if (!(near >= 1))
        throw new Error("AnnaGram: grid needs the number of columns, or the cells that touch each cell.");
      touching = cells.map((_, i) => {
        const out = [];
        for (let r = -1; r <= 1; r++) {
          for (let c = -1; c <= 1; c++) {
            const col = (i % near) + c;
            const at = i + r * near + c;
            if ((r || c) && col >= 0 && col < near && at >= 0 && at < n) out.push(at);
          }
        }
        return out;
      });
    }
    const letters = cells.map((cell) => clean(cell));
    const used = new Uint8Array(n);
    const path = [];
    const found = new Map();
    const visit = (cell, from, sofar) => {
      if (!letters[cell]) return; // an empty cell
      let node = from;
      for (const ch of letters[cell]) {
        node = t.step(node, codeOf(ch));
        if (node < 0) return;
      }
      const word = sofar + letters[cell];
      used[cell] = 1;
      path.push(cell);
      if (t.end[node] && word.length >= min && !found.has(word)) found.set(word, path.slice());
      for (const next of touching[cell]) if (!used[next]) visit(next, node, word);
      path.pop();
      used[cell] = 0;
    };
    for (let i = 0; i < n; i++) visit(i, 0, "");
    return [...found].map(([word, p]) => ({ word, path: p })).sort((a, b) => SORTS.longest()(a.word, b.word));
  }

  /** Which letters of a word repeat, as a pattern: "hello" and "jelly" are both "abccd". */
  function shape(word) {
    const seen = new Map();
    let out = "";
    for (const ch of String(word).toLowerCase()) {
      if (!seen.has(ch)) seen.set(ch, seen.size);
      out += LETTERS[seen.get(ch)] || "?";
    }
    return out;
  }

  /** The words a coded word could be, if each letter stands for another: sameShape("xqzzp") gives hello, jelly, … */
  function sameShape(word, name = "enable") {
    const want = shape(clean(word));
    return want ? find({ length: want.length, where: (w) => shape(w) === want }, name) : [];
  }

  /**
   * The nearest words to a misspelled one, for "did you mean". Adding, dropping or changing a letter, or
   * swapping two side by side, is one step. Fewest steps first, then the best known if the common list is loaded.
   */
  function closest(word, name = "enable", { limit = 5, distance = 2 } = {}) {
    const t = trie(name);
    const w = clean(word);
    const out = [];
    const width = w.length + 1;
    // A row of the edit table for each letter of the word in hand; a branch stops when its row is all too far.
    (function walk(node, sofar, row, above) {
      if (t.end[node] && row[w.length] <= distance) out.push([row[w.length], sofar]);
      for (let c = t.child[node]; c >= 0; c = t.next[c]) {
        const ch = LETTERS[t.letter[c]];
        const next = new Array(width);
        next[0] = row[0] + 1;
        let low = next[0];
        for (let i = 1; i < width; i++) {
          next[i] = Math.min(row[i] + 1, next[i - 1] + 1, row[i - 1] + (w[i - 1] === ch ? 0 : 1));
          if (above && i > 1 && w[i - 1] === sofar[sofar.length - 1] && w[i - 2] === ch)
            next[i] = Math.min(next[i], above[i - 2] + 1);
          low = Math.min(low, next[i]);
        }
        // A swap reaches back a row, so allow one more.
        if (low <= distance + 1 && next[0] <= w.length + distance) walk(c, sofar + ch, next, row);
      }
    })(
      0,
      "",
      Array.from({ length: width }, (_, i) => i),
      null,
    );
    const order = has("common") ? SORTS.known() : az;
    return out
      .sort((a, b) => a[0] - b[0] || order(a[1], b[1]))
      .slice(0, limit)
      .map(([, found]) => found);
  }

  /* ---------- guessing games ---------- */

  /**
   * The marks a five-letter guessing game (or one of any length) gives a guess: g for the right letter in
   * the right place, y for a letter that's somewhere else, - for no. A letter is marked only as many times
   * as the answer has it.
   */
  function marks(guess, answer) {
    const g = String(guess).toLowerCase();
    const a = String(answer).toLowerCase();
    const out = new Array(g.length).fill("-");
    const left = {};
    for (let i = 0; i < a.length; i++) {
      if (g[i] === a[i]) out[i] = "g";
      else left[a[i]] = (left[a[i]] || 0) + 1;
    }
    for (let i = 0; i < g.length; i++) {
      if (out[i] === "g" || !left[g[i]]) continue;
      out[i] = "y";
      left[g[i]]--;
    }
    return out.join("");
  }

  /** The words that would have given every guess the marks it got: fitting([["crane", "-y--g"]], "enable"). Takes a list's name or an array. */
  function fitting(guesses, from = "enable") {
    const size = guesses.length ? guesses[0][0].length : 0;
    return (Array.isArray(from) ? from : list(from)).filter(
      (w) => (!size || w.length === size) && guesses.every(([guess, got]) => marks(guess, w) === got),
    );
  }

  /* ---------- letter tiles ---------- */

  /** What each letter scores in the usual English crossword tile game, a to z. */
  const LETTER_POINTS = [1, 3, 3, 2, 1, 4, 2, 4, 1, 8, 5, 1, 3, 1, 1, 3, 10, 1, 1, 1, 1, 4, 4, 8, 4, 10];
  /** How many tiles of each letter its set has, a to z. (It has two blanks as well.) */
  const LETTER_TILES = [9, 2, 2, 4, 12, 2, 3, 2, 9, 1, 1, 4, 2, 6, 8, 2, 1, 6, 4, 6, 4, 2, 2, 1, 2, 1];

  /** The points for a word's letters, by LETTER_POINTS or your own 26 numbers. Anything but a letter, such as ?, scores nothing. */
  function points(word, values = LETTER_POINTS) {
    let total = 0;
    for (const ch of clean(word)) total += values[codeOf(ch)];
    return total;
  }

  /* ---------- lists of your own ---------- */

  /**
   * The words in some text, such as a file a player picked: the first word on each line, in lowercase, sorted,
   * each once. Lines with capitals, or with meanings after the word, are fine. Words with an apostrophe,
   * hyphen or accent are left out.
   */
  function fromText(text, { min = 1, max = Infinity } = {}) {
    const words = new Set();
    for (const line of String(text)
      .replace(/^\uFEFF/, "")
      .split(/[\r\n]+/)) {
      const found = /^\s*["']?([A-Za-z]+)(?![\p{L}\p{M}\d'’-])/u.exec(line);
      if (found && found[1].length >= min && found[1].length <= max) words.add(found[1].toLowerCase());
    }
    return [...words].sort();
  }

  /**
   * Several lists as one, with words of your own added or left out, for house rules:
   *   const dict = words.dictionary({ lists: ["enable", "newer"], allow: ["zoomer"], deny: ["aa"] });
   *   dict.has("qi")   true
   *   dict.words()     them all, as an array
   *   dict.tries       a flat trie for each list, for a search of your own (check dict.denied too)
   */
  function dictionary({ lists = ["enable"], allow = [], deny = [] } = {}) {
    const denied = new Set(deny.map((w) => clean(w)));
    const tries = lists.map((name) => trie(name));
    const extra = [...new Set(allow.map((w) => clean(w)))].filter((w) => w && !tries.some((t) => t.has(w)));
    if (extra.length) tries.push(compileTrie(encodeTrie(extra)));
    const inAny = (w) => !denied.has(w) && tries.some((t) => t.has(w));
    return {
      tries,
      denied,
      has: (word) => inAny(String(word).toLowerCase()),
      words() {
        const all = new Set(extra);
        for (const name of lists) for (const w of list(name)) all.add(w);
        return [...all].filter((w) => !denied.has(w)).sort();
      },
    };
  }

  /**
   * What a list is made of: { count, shortest, longest, lengths: { 5: 8636, … }, letters, starts, ends }.
   * `letters` is each letter's share of all the letters, in percent, a to z; `starts` and `ends` are the
   * share of words that begin and end with it. Takes a list's name or an array.
   */
  function stats(from = "enable") {
    const all = Array.isArray(from) ? from : list(from);
    const zero = () => new Array(26).fill(0);
    const letters = zero();
    const starts = zero();
    const ends = zero();
    const lengths = {};
    let total = 0;
    let count = 0;
    for (const word of all) {
      const w = clean(word);
      if (!w) continue;
      count++;
      lengths[w.length] = (lengths[w.length] || 0) + 1;
      starts[codeOf(w[0])]++;
      ends[codeOf(w[w.length - 1])]++;
      for (const ch of w) letters[codeOf(ch)]++;
      total += w.length;
    }
    const share = (counts, of) => counts.map((n) => (of ? Math.round((n / of) * 10000) / 100 : 0));
    const sizes = Object.keys(lengths).map(Number);
    return {
      count,
      shortest: count ? Math.min(...sizes) : 0,
      longest: count ? Math.max(...sizes) : 0,
      lengths,
      letters: share(letters, total),
      starts: share(starts, count),
      ends: share(ends, count),
    };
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
    find,
    pick,
    closest,
    neighbors,
    ladder,
    hooks,
    grid,
    shape,
    sameShape,
    marks,
    fitting,
    clean,
    mask,
    maskSize,
    ranks,
    isRude,
    points,
    fromText,
    dictionary,
    stats,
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
    LETTER_POINTS,
    LETTER_TILES,
    BUILT_IN,
    /** The folder load() fetches the lists in the box from. Set it to move them. */
    base: script ? script.slice(0, script.lastIndexOf("/") + 1) + "lists/" : "lists/",
  };

  /** The Playset plugin: Playset.AnnaGram is everything above. */
  api.plugin = {
    name: "annagram",
    version: VERSION,
    install(Playset) {
      Playset.AnnaGram = api;
    },
  };
  // Pages written for playset-words, this library's old name, look for a plugin called "words".
  const oldPlugin = { name: "words", version: VERSION, install: () => api };

  if (typeof module === "object" && module.exports) module.exports = api;
  root.AnnaGram = api;
  // Install into Playset now, or as soon as it loads.
  (root.PlaysetPlugins = root.PlaysetPlugins || []).push(api.plugin, oldPlugin);
})(typeof globalThis !== "undefined" ? globalThis : this);
