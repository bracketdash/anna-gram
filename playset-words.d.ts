// Type definitions for Playset words 1.0.0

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

export interface PlaysetWords {
  version: string;
  /** The Playset plugin: Playset.use(words.plugin). Loading the file does this for you. */
  plugin: { name: "words"; version: string; install(): PlaysetWords };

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
}

declare const PlaysetWords: PlaysetWords;
export default PlaysetWords;
export const version: PlaysetWords["version"];
export const plugin: PlaysetWords["plugin"];
export const list: PlaysetWords["list"];
export const load: PlaysetWords["load"];
export const add: PlaysetWords["add"];
export const has: PlaysetWords["has"];
export const names: PlaysetWords["names"];
export const packed: PlaysetWords["packed"];
export const trie: PlaysetWords["trie"];
export const isWord: PlaysetWords["isWord"];
export const match: PlaysetWords["match"];
export const anagrams: PlaysetWords["anagrams"];
export const startingWith: PlaysetWords["startingWith"];
export const pack: PlaysetWords["pack"];
export const unpack: PlaysetWords["unpack"];
export const formatOf: PlaysetWords["formatOf"];
export const encodeTrie: PlaysetWords["encodeTrie"];
export const parseTrie: PlaysetWords["parseTrie"];
export const trieWords: PlaysetWords["trieWords"];
export const compileTrie: PlaysetWords["compileTrie"];
export const encodeColumns: PlaysetWords["encodeColumns"];
export const decodeColumns: PlaysetWords["decodeColumns"];
export const wordCosts: PlaysetWords["wordCosts"];
export const CONTRACTIONS: PlaysetWords["CONTRACTIONS"];
export const LETTER_FREQ: PlaysetWords["LETTER_FREQ"];

declare global {
  interface Window {
    PlaysetWords: PlaysetWords;
  }
}
