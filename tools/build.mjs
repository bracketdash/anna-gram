// Rebuild the lists in the box (lists/*.js) from their sources (sources/*.txt): npm run lists.
// After changing a source, run this, then the tests.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { allOf, fileFor, readWords } from "./lists.mjs";

const source = (name) => readWords(readFileSync(new URL(`../sources/${name}.txt`, import.meta.url), "utf8"));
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
    note: `The most used words that are also in ENABLE, most used first. ${FREQUENCY}`,
    words: () => allOf(source("common"), source("enable")),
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
}
