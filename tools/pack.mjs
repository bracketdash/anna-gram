#!/usr/bin/env node
// Pack a word list (a text file, one word per line) into a file a page can load.
//
//   npx playset-words pack animals.txt                  writes animals.js, the list "animals"
//   npx playset-words pack words.txt --name five --format columns --out lists/five.js
//   npx playset-words unpack animals.js                 prints the words, one per line
//
// Formats: trie (the default), columns (every word the same length) or spaced (keeps the
// order, takes any characters but spaces). Each list is unpacked again to check nothing
// was lost, and only then written. Then, in the page:
//
//   <script src="animals.js"></script>
//   Playset.words.list("animals")
import { readFileSync, writeFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const words = createRequire(import.meta.url)("../playset-words.js");

const USAGE = `Usage:
  playset-words pack <words.txt> [--name <name>] [--format trie|columns|spaced] [--out <file.js>] [--note <text>]
  playset-words unpack <file.js>`;

/** Words from text: one per line, blank lines and spaces around them dropped. */
export const readWords = (text) =>
  text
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
  const comment = `/* ${note || `The "${name}" word list`}: ${list.length} words, packed by playset-words. */\n`;
  return `${comment}(globalThis.PlaysetWordData = globalThis.PlaysetWordData || {})[${JSON.stringify(name)}] = ${JSON.stringify(packed)};\n`;
}

/** The lists in a list file's text: { name: packed }. */
export function listsIn(text) {
  const out = {};
  for (const [, name, packed] of text.matchAll(/\)\[("(?:[^"\\]|\\.)*")\] = ("(?:[^"\\]|\\.)*");/g))
    out[JSON.parse(name)] = JSON.parse(packed);
  return out;
}

function main(args) {
  const [command, file, ...rest] = args;
  const option = (flag) => (rest.includes(flag) ? rest[rest.indexOf(flag) + 1] : undefined);
  if (command === "pack" && file) {
    const name = option("--name") || basename(file, extname(file));
    const format = option("--format") || "trie";
    const out = option("--out") || name + ".js";
    const list = readWords(readFileSync(file, "utf8"));
    const text = fileFor(name, list, format, option("--note"));
    writeFileSync(out, text);
    console.log(
      `${out}: the "${name}" list, ${list.length} words, ${Math.round(text.length / 1024)} KB as a ${format}`,
    );
  } else if (command === "unpack" && file) {
    for (const packed of Object.values(listsIn(readFileSync(file, "utf8"))))
      console.log(words.unpack(packed).join("\n"));
  } else {
    console.error(USAGE);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
