// Rebuild the lists in the box (lists/*.js) from their sources (sources/*.txt).
//   node plugins/words/tools/build.mjs          (or: npm run words)
// After changing a source, run this, then the tests.
import { readFileSync, writeFileSync } from "node:fs";
import { fileFor, readWords } from "./pack.mjs";

const LISTS = [
  { name: "enable", format: "trie", note: "ENABLE, a word list for word games (public domain)" },
  {
    name: "common",
    format: "spaced",
    note: "The most used English words, most used first. From hermitdave/FrequencyWords (en_50k), CC BY-SA 4.0",
  },
];

for (const { name, format, note } of LISTS) {
  const words = readWords(readFileSync(new URL(`../sources/${name}.txt`, import.meta.url), "utf8"));
  const text = fileFor(name, words, format, note);
  writeFileSync(new URL(`../lists/${name}.js`, import.meta.url), text);
  console.log(`lists/${name}.js: ${words.length} words, ${Math.round(text.length / 1024)} KB`);
}
