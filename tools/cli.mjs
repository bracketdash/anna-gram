#!/usr/bin/env node
// Make, check and pack word lists from the command line. `npx anna-gram` lists the commands.
//
// A <list> is a list in the box (enable), a text file with a word on each line, a packed .js file,
// or - for what's piped in, so commands can be chained:
//
//   npx anna-gram clean raw.txt | npx anna-gram both - common | npx anna-gram pack - --name mine
import { writeFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { createRequire } from "node:module";
import { parseArgs } from "node:util";
import { allOf, anagramSets, anyOf, cleanWords, countWords, fileFor, rankBy, readList, without } from "./lists.mjs";
import { readFileSync } from "node:fs";

const words = createRequire(import.meta.url)("../anna-gram.js");

const USAGE = `Make, check and pack word lists.

  anna-gram <command> <list>… [options]

A <list> is enable, common, everyday or newer (the lists in the box), a text file with one word per
line, a packed .js file, or - for what's piped in. Results are printed, or saved with --out <file>.

Pack
  pack <list>        Pack a list into a small .js file a page can load
                       --name <name>   the list's name (otherwise the file's)
                       --format        trie, columns (all one length) or spaced (keeps the order)
                       --note <text>   a line for the file's comment, such as the source
  unpack <file.js>   Print a packed list's words

Make
  clean <list>       Tidy a rough list: lowercase, plain letters, one of each, sorted
                       --min <n> --max <n> --no-names --drop-accents --keep-order
  find <list>        The words that fit: --pattern h?ll? --starts --ends --contains --length
                       --min --max --tiles --using --including --without --sort known --limit
  any <list> <list>…     Every word in any of them
  both <list> <list>…    The words in all of them, in the first one's order
  without <list> <list>… The first list, less the words in the others
  rank <list> [by]   Put a list in order of how well known its words are (by "common", or your own)
  count <text file>  The words in ordinary writing, most used first
                       --min <n>       used at least this often
                       --counts        print how often, too

Look
  stats <list>       How many words, how long, and which letters
  anagrams <list>    Words that are the same letters rearranged (--min <n> in a set)
  check <list> <word>…   Whether each word is in the list, and the nearest ones if not`;

const number = (value, flag) => {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new Error(`--${flag} takes a whole number, not "${value}".`);
  return Number(value);
};

const TEXT = ["name", "format", "out", "note", "min", "max", "length", "limit", "pattern", "starts", "ends"];
TEXT.push("contains", "tiles", "using", "including", "without", "sort");
const SWITCHES = ["no-names", "drop-accents", "keep-order", "counts", "help"];
const TAKES = {
  pack: ["name", "format", "note"],
  unpack: [],
  clean: ["min", "max", "no-names", "drop-accents", "keep-order"],
  find: [
    "pattern",
    "starts",
    "ends",
    "contains",
    "length",
    "min",
    "max",
    "tiles",
    "using",
    "including",
    "without",
  ].concat(["sort", "limit"]),
  any: [],
  both: [],
  without: [],
  rank: [],
  count: ["min", "counts"],
  stats: [],
  anagrams: ["min"],
  check: [],
};

function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: Object.fromEntries([
      ...TEXT.map((name) => [name, { type: "string" }]),
      ...SWITCHES.map((name) => [name, { type: "boolean" }]),
    ]),
  });
  const [command, ...lists] = positionals;
  if (values.help) return console.log(USAGE);
  if (!TAKES[command] || !lists.length) {
    if (command && !TAKES[command]) console.error(`There's no command called "${command}".\n`);
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  const odd = Object.keys(values).find((flag) => flag !== "out" && !TAKES[command].includes(flag));
  if (odd) throw new Error(`${command} doesn't take --${odd}.`);

  /** Print lines, or save them. A name ending in .js is saved packed. */
  const give = (lines, pack = true) => {
    if (!values.out) {
      if (lines.length) process.stdout.write(lines.join("\n") + "\n");
      return;
    }
    if (pack && extname(values.out) === ".js") return save(lines, basename(values.out, ".js"), values.out);
    writeFileSync(values.out, lines.join("\n") + (lines.length ? "\n" : ""));
    console.error(`${values.out}: ${lines.length} words`);
  };
  const save = (list, name, out, format, note) => {
    // Keep the order when there is one worth keeping: a trie would sort it away.
    const kind = format || (list.every((w, i) => /^[a-z]+$/.test(w) && (!i || list[i - 1] < w)) ? "trie" : "spaced");
    const text = fileFor(name, list, kind, note);
    writeFileSync(out, text);
    console.log(`${out}: the "${name}" list, ${list.length} words, ${Math.round(text.length / 1024)} KB as a ${kind}`);
  };
  const size = (flag) => number(values[flag], flag);
  const need = (n, what) => {
    if (lists.length < n) throw new Error(`${command} needs ${what}.`);
  };
  /** These read one list; more than one is a slip worth pointing out. */
  const only = () => {
    if (lists.length > 1) throw new Error(`${command} takes one list, and got ${lists.length}: ${lists.join(", ")}.`);
    return readList(lists[0]);
  };

  switch (command) {
    case "pack": {
      const list = only();
      const name = values.name || (lists[0] === "-" ? "" : basename(lists[0], extname(lists[0])));
      if (!name) throw new Error("Say what to call the list: --name <name>.");
      return save(list, name, values.out || name + ".js", values.format || "trie", values.note);
    }
    case "unpack":
      return give(only(), false);
    case "clean":
      return give(
        cleanWords(only(), {
          min: size("min"),
          max: size("max"),
          names: !values["no-names"],
          accents: values["drop-accents"] ? "drop" : "fold",
          sort: !values["keep-order"],
        }),
      );
    case "find": {
      const list = only();
      const options = Object.fromEntries(TAKES.find.filter((f) => values[f] !== undefined).map((f) => [f, values[f]]));
      for (const flag of ["length", "min", "max", "limit"]) if (options[flag]) options[flag] = size(flag);
      words.add("the list", list);
      const found = words.find({ ...options, limit: values.sort ? options.limit : undefined }, "the list");
      if (values.sort) return give(found);
      // Unless it's asked to sort, a list keeps the order it came in.
      const keep = new Set(found);
      return give([...new Set(list.map((w) => w.toLowerCase()))].filter((w) => keep.has(w)).slice(0, options.limit));
    }
    case "any":
      need(2, "two lists or more");
      return give(anyOf(...lists.map(readList)));
    case "both":
      need(2, "two lists or more");
      return give(allOf(...lists.map(readList)));
    case "without":
      need(2, "two lists or more");
      return give(without(...lists.map(readList)));
    case "rank":
      return give(rankBy(readList(lists[0]), readList(lists[1] || "common")));
    case "count": {
      const text = lists.map((file) => readFileSync(file === "-" ? 0 : file, "utf8")).join("\n");
      const counted = countWords(text, { min: size("min") });
      return values.counts
        ? give(
            counted.map(([w, n]) => `${w}\t${n}`),
            false,
          )
        : give(counted.map(([w]) => w));
    }
    case "anagrams":
      return give(
        anagramSets(only(), { min: size("min") }).map((set) => set.join(" ")),
        false,
      );
    case "check": {
      need(2, "a list, and the words to look for");
      const [from, ...looking] = lists;
      words.add("the list", readList(from));
      return give(
        looking.map((w) => {
          if (words.isWord(w, "the list")) return `${w}: yes`;
          const near = words.closest(w, "the list", { limit: 3 });
          return `${w}: no${near.length ? ` (${near.join(", ")}?)` : ""}`;
        }),
        false,
      );
    }
    case "stats": {
      const s = words.stats(only());
      const most = (shares) =>
        shares
          .map((n, l) => [n, String.fromCharCode(97 + l)])
          .filter(([n]) => n)
          .sort((a, b) => b[0] - a[0])
          .slice(0, 8)
          .map(([n, ch]) => `${ch} ${n.toFixed(1)}%`)
          .join("  ");
      const wide = Math.max(1, ...Object.values(s.lengths));
      return give(
        [
          `${s.count.toLocaleString("en")} words, ${s.shortest} to ${s.longest} letters`,
          "",
          ...Object.entries(s.lengths).map(
            ([n, k]) => `${n.padStart(3)} letters ${String(k).padStart(7)}  ${"#".repeat(Math.round((k / wide) * 40))}`,
          ),
          "",
          `Letters:     ${most(s.letters)}`,
          `Starts with: ${most(s.starts)}`,
          `Ends with:   ${most(s.ends)}`,
        ],
        false,
      );
    }
  }
}

// Reading the start of the output, as `| head` does, closes the pipe early. That's fine.
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
