// Type-checked, never run: npm run check:types.
import words, { find, isWord, type FindOptions, type FlatTrie } from "anna-gram";
import { cleanWords, countWords, fileFor } from "anna-gram/tools";
import "anna-gram/playset";
import Playset from "playset";

const real: boolean = isWord("zebra");
const fits: string[] = Playset.AnnaGram.match("h?ll?", "enable");
const made: string[] = words.anagrams("tinsel", "enable", { min: 3 });
const trie: FlatTrie = words.trie();
words.load("enable").then((list) => list.length);
words.add("pets", ["cat", "dog"]);
const costs: Map<string, number> = words.wordCosts({ ranked: words.list("common") });
const clues: FindOptions = { using: "aeglnpt", including: "g", min: 4, sort: "known", where: (w) => w !== "gag" };
const bee: string[] = find(clues);
const one: string | undefined = words.pick({ length: 5 }, "everyday", () => 0.5);
const steps: string[] | null = words.ladder("cold", "warm", "enable", { where: (w) => w !== "word" });
const paths: number[][] = words.grid(["t", "a", "p", "s"], 2).map((found) => found.path);
words.grid(["t", "a", "p"], [[1], [0, 2], [1]]);
const left: string[] = words.fitting([["crane", "-y--g"]], ["there", "eagle"]);
const house: boolean = words.dictionary({ lists: ["enable", "newer"], deny: ["aa"] }).has("qi");
const fives: number = words.stats("enable").lengths[5];
const text: string = fileFor("mine", cleanWords(["Café"]), "trie");
const [word, count] = countWords("the cat and the dog")[0];
// @ts-expect-error: no such format
words.pack(["a"], "zip");
// @ts-expect-error: no such clue
find({ startsWith: "a" });
