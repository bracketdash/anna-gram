// Type definitions for AnnaGram 1.1.0

/** How a list is packed. */
export type WordFormat = "trie" | "columns" | "spaced";

/** A trie unpacked into nested objects: { a: { $: 1, n: { … } } }. $ marks a word's end. */
export interface ParsedTrie {
  $?: 1;
  [letter: string]: ParsedTrie | 1 | undefined;
}

/**
 * A trie as flat typed arrays, for walking millions of times. Node 0 is the root; each
 * node has a letter (0 for a to 25 for z), whether a word ends there, its first child
 * and its next sibling (-1 for none). Children are in alphabetical order.
 */
export interface FlatTrie {
  size: number;
  letter: Uint8Array;
  end: Uint8Array;
  child: Int32Array;
  next: Int32Array;
  /** With { parents: true }: each node's parent, depth, and a bitmask of the letters on its path. */
  parent: Int32Array | null;
  depth: Uint8Array | null;
  mask: Uint32Array | null;
  maxDepth: number;
  /** The child of `node` for letter code `l`, or -1. */
  step(node: number, l: number): number;
  /** The node where a lowercase word ends, or -1 if it isn't a word. */
  find(word: string): number;
  has(word: string): boolean;
}

/** The clues for find() and pick(). A word has to fit them all. */
export interface FindOptions {
  /** The whole word, with ? (or _ or .) for any letter: "h?ll?". */
  pattern?: string;
  /** How the word starts. */
  starts?: string;
  /** How it ends. */
  ends?: string;
  /** A piece found anywhere in it; ? is any letter. */
  contains?: string;
  /** Exactly this many letters. */
  length?: number;
  min?: number;
  max?: number;
  /** Made from these letters, each used at most once; ? is a blank tile. */
  tiles?: string;
  /** Made only of these letters, each as often as you like. */
  using?: string;
  /** Has all of these letters: twice, if given twice. */
  including?: string;
  /** Has none of these letters. */
  without?: string;
  /** A check of your own: true keeps the word. */
  where?: (word: string) => boolean;
  /** "az" unless you say. "known" puts the best known first, and needs the common list. */
  sort?: "az" | "longest" | "shortest" | "known";
  /** Stop after this many. */
  limit?: number;
}

/** Several lists as one: see dictionary(). */
export interface Dictionary {
  has(word: string): boolean;
  /** Every word, in alphabetical order. */
  words(): string[];
  /** A flat trie for each list, for a search of your own. Check `denied` as well. */
  tries: FlatTrie[];
  denied: Set<string>;
}

export interface ListStats {
  count: number;
  shortest: number;
  longest: number;
  /** How many words of each length. */
  lengths: Record<number, number>;
  /** Each letter's share of all the letters, in percent, a to z. */
  letters: number[];
  /** The share of words that begin with each letter, in percent, a to z. */
  starts: number[];
  /** The share of words that end with each letter, in percent, a to z. */
  ends: number[];
}

export interface AnnaGram {
  version: string;
  /** The Playset plugin: Playset.use(words.plugin). Loading the file does this for you. */
  plugin: { name: "annagram"; version: string; install(Playset: object): void };

  /** A list as an array of words. Unpacked once, then kept, so don't change it. */
  list(name?: string): string[];
  /** Fetch a list if it isn't loaded yet, then give it as an array. */
  load(name?: string, url?: string): Promise<string[]>;
  /** Add a list of your own, or replace one: an array of words, or packed text. */
  add(name: string, words: readonly string[] | string): void;
  /** Is this list loaded? */
  has(name: string): boolean;
  /** The names of the lists that are loaded now. */
  names(): string[];
  /** The packed text of a list. */
  packed(name: string): string;
  /** A list as a flat trie: made once, then kept. */
  trie(name?: string): FlatTrie;
  /** The folder load() fetches the lists in the box from. */
  base: string;

  /** Is this a word in the list? */
  isWord(word: string, name?: string): boolean;
  /** The words that fit a pattern: letters, and ? (or _ or .) for any one letter. */
  match(pattern: string, name?: string): string[];
  /** The words that can be made from some letters (? is a blank), longest first. */
  anagrams(letters: string, name?: string, options?: { min?: number; max?: number }): string[];
  /** The words that start with `prefix`, in alphabetical order. */
  startingWith(prefix: string, name?: string, options?: { limit?: number }): string[];

  /** Every word that fits all the clues you give. */
  find(options?: FindOptions, name?: string): string[];
  /** One random word that fits, or undefined if none does. Pass a seeded `rng` for a daily puzzle. */
  pick(options?: FindOptions, name?: string, rng?: () => number): string | undefined;
  /** The nearest words to a misspelled one, for "did you mean": 5 words within 2 changes unless you say. */
  closest(word: string, name?: string, options?: { limit?: number; distance?: number }): string[];
  /** The words you get by changing one letter. */
  neighbors(word: string, name?: string): string[];
  /** A shortest word ladder between two words, both included, or null if there isn't one. */
  ladder(from: string, to: string, name?: string, options?: { where?: (word: string) => boolean }): string[] | null;
  /** The letters that make a new word when added before or after one. */
  hooks(word: string, name?: string): { before: string[]; after: string[] };
  /**
   * Every word in a grid of letters, with one way to spell it, longest first. `near` is the number
   * of columns, or, for a board of any other shape, the cells that touch each cell.
   */
  grid(
    cells: readonly string[],
    near: number | readonly (readonly number[])[],
    name?: string,
    options?: { min?: number },
  ): { word: string; path: number[] }[];
  /** Which letters repeat, as a pattern: "hello" and "jelly" are both "abccd". */
  shape(word: string): string;
  /** The words a coded word could be, if each letter stands for another. */
  sameShape(word: string, name?: string): string[];
  /** The marks a guess gets: g for right letter and place, y for a letter that's elsewhere, - for no. */
  marks(guess: string, answer: string): string;
  /** The words that would have given every guess the marks it got. */
  fitting(guesses: readonly (readonly [guess: string, marks: string])[], from?: string | readonly string[]): string[];

  /** Just the letters of some typed text, in lowercase; with { blanks: true }, ? stays as well. */
  clean(text: unknown, options?: { blanks?: boolean; max?: number }): string;
  /** A bit for each letter in a word: 1 for a, 2 for b, 4 for c and so on. */
  mask(word: string): number;
  /** How many different letters a mask holds. */
  maskSize(mask: number): number;
  /** Each word's place in a list, from 0: in "common", how well known it is. */
  ranks(name?: string): Map<string, number>;
  /** Is this swearing, a slur or a crude word, to keep off the page unless the player typed it? */
  isRude(word: string): boolean;
  /** The points for a word's letters, by LETTER_POINTS or your own 26 numbers. */
  points(word: string, values?: readonly number[]): number;

  /** The words in some text, such as a file a player picked: the first word on each line, sorted. */
  fromText(text: string, options?: { min?: number; max?: number }): string[];
  /** Several lists as one, with words of your own added or left out. */
  dictionary(options?: { lists?: readonly string[]; allow?: readonly string[]; deny?: readonly string[] }): Dictionary;
  /** What a list is made of: how many words, how long, and which letters. */
  stats(from?: string | readonly string[]): ListStats;

  /** Pack an array of words: as a trie unless you name another format. */
  pack(words: readonly string[], format?: WordFormat): string;
  /** Unpack a packed list into an array of words. */
  unpack(packed: string): string[];
  /** How a packed list is packed. */
  formatOf(packed: string): WordFormat;
  encodeTrie(words: Iterable<string>): string;
  parseTrie(packed: string): ParsedTrie;
  trieWords(trie: string | ParsedTrie): string[];
  compileTrie(packed: string, options?: { parents?: boolean }): FlatTrie;
  encodeColumns(words: readonly string[]): string;
  decodeColumns(packed: string): string[];

  /**
   * A cost for every word, about how surprising it is in bits: the most used words
   * cost least. Returns a Map of word to cost.
   */
  wordCosts(options?: {
    ranked?: readonly string[];
    contractions?: readonly string[];
    all?: readonly string[];
    rank?: number;
    contraction?: number;
    rare?: number;
    rareMinLength?: number;
    decimals?: number;
  }): Map<string, number>;
  /** Common English contractions, such as don't. */
  CONTRACTIONS: string[];
  /** How often each letter turns up in English text, in percent, a to z. */
  LETTER_FREQ: number[];
  /** What each letter scores in the usual English crossword tile game, a to z. */
  LETTER_POINTS: number[];
  /** How many tiles of each letter its set has, a to z (and two blanks). */
  LETTER_TILES: number[];
  /** The names of the lists in the box. */
  BUILT_IN: string[];
}

declare const AnnaGram: AnnaGram;
export default AnnaGram;
export const version: AnnaGram["version"];
export const plugin: AnnaGram["plugin"];
export const list: AnnaGram["list"];
export const load: AnnaGram["load"];
export const add: AnnaGram["add"];
export const has: AnnaGram["has"];
export const names: AnnaGram["names"];
export const packed: AnnaGram["packed"];
export const trie: AnnaGram["trie"];
export const isWord: AnnaGram["isWord"];
export const match: AnnaGram["match"];
export const anagrams: AnnaGram["anagrams"];
export const startingWith: AnnaGram["startingWith"];
export const find: AnnaGram["find"];
export const pick: AnnaGram["pick"];
export const closest: AnnaGram["closest"];
export const neighbors: AnnaGram["neighbors"];
export const ladder: AnnaGram["ladder"];
export const hooks: AnnaGram["hooks"];
export const grid: AnnaGram["grid"];
export const shape: AnnaGram["shape"];
export const sameShape: AnnaGram["sameShape"];
export const marks: AnnaGram["marks"];
export const fitting: AnnaGram["fitting"];
export const clean: AnnaGram["clean"];
export const mask: AnnaGram["mask"];
export const maskSize: AnnaGram["maskSize"];
export const ranks: AnnaGram["ranks"];
export const isRude: AnnaGram["isRude"];
export const points: AnnaGram["points"];
export const fromText: AnnaGram["fromText"];
export const dictionary: AnnaGram["dictionary"];
export const stats: AnnaGram["stats"];
export const pack: AnnaGram["pack"];
export const unpack: AnnaGram["unpack"];
export const formatOf: AnnaGram["formatOf"];
export const encodeTrie: AnnaGram["encodeTrie"];
export const parseTrie: AnnaGram["parseTrie"];
export const trieWords: AnnaGram["trieWords"];
export const compileTrie: AnnaGram["compileTrie"];
export const encodeColumns: AnnaGram["encodeColumns"];
export const decodeColumns: AnnaGram["decodeColumns"];
export const wordCosts: AnnaGram["wordCosts"];
export const CONTRACTIONS: AnnaGram["CONTRACTIONS"];
export const LETTER_FREQ: AnnaGram["LETTER_FREQ"];
export const LETTER_POINTS: AnnaGram["LETTER_POINTS"];
export const LETTER_TILES: AnnaGram["LETTER_TILES"];
export const BUILT_IN: AnnaGram["BUILT_IN"];

declare global {
  interface Window {
    AnnaGram: AnnaGram;
  }
}
