// Work with word lists in Node: read, clean, filter, combine, rank and pack them.
//   import { readList, cleanWords, countWords, fileFor } from "anna-gram/tools";
// The command line tool (cli.mjs) is a thin layer over these.
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { createRequire } from "node:module";

const words = createRequire(import.meta.url)("../anna-gram.js");

/** Words from text: one per line, blank lines and spaces around them dropped. Nothing else is changed. */
export const readWords = (text) =>
  text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((w) => w.trim())
    .filter(Boolean);

/** The text of a list file: a comment, then one line that adds the list. */
export function fileFor(name, list, format = "trie", note = "") {
  const packed = words.pack(list, format);
  const back = words.unpack(packed);
  const same =
    format === "spaced" ? back.join(" ") === list.join(" ") : [...back].sort().join(" ") === [...list].sort().join(" ");
  if (!same) throw new Error(`${name}: unpacking did not give the same words back (are there repeats?)`);
  // The note mustn't end the comment early.
  const about = (note || `The "${name}" word list`).replace(/\*\//g, "* /");
  const comment = `/* ${about}: ${list.length} words, packed by anna-gram. */\n`;
  return `${comment}(globalThis.AnnaGramData = globalThis.AnnaGramData || {})[${JSON.stringify(name)}] = ${JSON.stringify(packed)};\n`;
}

/** The lists in a list file's text: { name: packed }. */
export function listsIn(text) {
  const out = {};
  for (const [, name, packed] of text.matchAll(/\)\[("(?:[^"\\]|\\.)*")\] = ("(?:[^"\\]|\\.)*");/g))
    out[JSON.parse(name)] = JSON.parse(packed);
  return out;
}

/**
 * A list from wherever it is: a list in the box ("enable"), a packed .js file, a text file,
 * or "-" for what's piped in. A file wins over a list in the box with the same name only if it has an ending (enable.txt).
 */
export function readList(from) {
  if (from === "-") return readWords(readFileSync(0, "utf8"));
  if (!extname(from) && words.BUILT_IN.includes(from)) return words.list(from);
  if (!existsSync(from))
    throw new Error(`There's no file "${from}", and it isn't a list in the box (${words.BUILT_IN.join(", ")}).`);
  const text = readFileSync(from, "utf8");
  if (extname(from) !== ".js") return readWords(text);
  const lists = Object.values(listsIn(text));
  if (!lists.length) throw new Error(`${from} has no packed word list in it.`);
  return lists.flatMap((packed) => words.unpack(packed));
}

/**
 * Tidy a rough list: lowercase, one of each, only words in plain letters a to z. A line's meaning, count or
 * other notes after the first word are dropped. Options:
 *   accents  "fold" (the default) turns é into e; "drop" leaves such words out
 *   names    false leaves out words written with a capital (ALL CAPS lists are fine)
 *   min, max the shortest and longest words to keep
 *   sort     true (the default) sorts A to Z; false keeps the order
 */
export function cleanWords(lines, { accents = "fold", names = true, min = 1, max = Infinity, sort = true } = {}) {
  const out = new Set();
  for (const line of lines) {
    let word =
      line
        .trim()
        .split(/[\s,;\t"]+/)
        .filter(Boolean)[0] || "";
    if (!names && /^\p{Lu}\p{Ll}/u.test(word)) continue;
    if (accents === "fold")
      word = word
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replace(/ß/g, "ss")
        .replace(/æ/gi, "ae")
        .replace(/œ/gi, "oe")
        .replace(/ø/gi, "o");
    word = word.toLowerCase();
    if (/^[a-z]+$/.test(word) && word.length >= min && word.length <= max) out.add(word);
  }
  return sort ? [...out].sort() : [...out];
}

/** Every word in any of the lists, once: the first list's order, then the new ones from the next. */
export const anyOf = (...lists) => [...new Set(lists.flat())];

/** The words in every list, in the first list's order. */
export function allOf(first, ...rest) {
  const sets = rest.map((list) => new Set(list));
  return [...new Set(first)].filter((w) => sets.every((set) => set.has(w)));
}

/** The first list without the words in the others. */
export function without(first, ...rest) {
  const gone = new Set(rest.flat());
  return first.filter((w) => !gone.has(w));
}

/** The list in another list's order (such as "common", most used first). Words the other list doesn't have go last, in the order they had. */
export function rankBy(list, order) {
  const place = new Map();
  order.forEach((w, i) => place.has(w) || place.set(w, i));
  const of = (w) => (place.has(w) ? place.get(w) : Infinity);
  return list
    .map((w, i) => [of(w), i, w])
    .sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]))
    .map(([, , w]) => w);
}

/**
 * The words in ordinary writing (a book, say) and how often each is used, most used first: [["the", 1204], …].
 * Words joined by an apostrophe or hyphen (don't, well-known) are left out unless `joined` is true.
 * `min` is the fewest times a word must turn up.
 */
export function countWords(text, { min = 1, joined = false } = {}) {
  const counts = new Map();
  for (const [found] of text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .matchAll(/[\p{L}\p{M}]+(?:['-][\p{L}\p{M}]+)*/gu)) {
    if (!joined && !/^[a-z]+$/.test(found)) continue;
    counts.set(found, (counts.get(found) || 0) + 1);
  }
  return [...counts].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** Words found in several ways that are the same letters rearranged: [["enlist", "listen", "silent"], …], biggest groups first. */
export function anagramSets(list, { min = 2 } = {}) {
  const groups = new Map();
  for (const w of new Set(list)) {
    const key = [...w].sort().join("");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(w);
  }
  return [...groups.values()]
    .filter((g) => g.length >= min)
    .sort((a, b) => b.length - a.length || (a[0] < b[0] ? -1 : 1));
}
