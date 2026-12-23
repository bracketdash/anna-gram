// Rebuild the lists in the box (lists/*.js) from their sources (sources/*.txt): npm run lists.
// After changing a source, run this, then the tests.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import words from "../anna-gram.mjs";
import { allOf, fileFor, readWords, without } from "./lists.mjs";

const source = (name) => readWords(readFileSync(new URL(`../sources/${name}.txt`, import.meta.url), "utf8"));
/** The words isRude() knows. Kept in ROT13, so nobody has to read them by accident. */
export const rudeWords = () =>
  source("rude.rot13").map((w) => w.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 84) % 26) + 97)));
const FREQUENCY = "From hermitdave/FrequencyWords (en_50k), CC BY-SA 4.0";

export const LISTS = [
  {
    name: "enable",
    format: "trie",
    note: "ENABLE, a word list for word games (public domain)",
    words: () => source("enable"),
  },
  {
    name: "common",
    format: "spaced",
    note: `The most used English words, most used first. ${FREQUENCY}`,
    words: () => source("common"),
  },
  {
    name: "everyday",
    format: "spaced",
    note: `The most used words that are also in ENABLE, less the rude ones, most used first. ${FREQUENCY}`,
    words: () => without(allOf(source("common"), source("enable")), rudeWords()),
  },
  {
    name: "newer",
    format: "trie",
    note: "Words that word games have taken in since ENABLE was made (MIT)",
    words: () => source("newer"),
  },
];

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const { name, format, note, words } of LISTS) {
    const list = words();
    const text = fileFor(name, list, format, note);
    writeFileSync(new URL(`../lists/${name}.js`, import.meta.url), text);
    console.log(`lists/${name}.js: ${list.length} words, ${Math.round(text.length / 1024)} KB`);
  }
  // The rude words go into the library itself, so isRude() needs nothing loaded.
  const library = new URL("../anna-gram.js", import.meta.url);
  const rude = rudeWords();
  const line = /const RUDE =\s*"[^"]*";/;
  writeFileSync(
    library,
    readFileSync(library, "utf8").replace(line, () => `const RUDE = ${JSON.stringify(words.pack(rude, "trie"))};`),
  );
  console.log(`isRude: ${rude.length} words`);
}
