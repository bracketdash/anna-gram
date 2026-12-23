// Type definitions for anna-gram/tools
import type { WordFormat } from "../anna-gram.js";

/** Words from text: one per line, blank lines and spaces around them dropped. */
export function readWords(text: string): string[];
/** The text of a list file a page can load. */
export function fileFor(name: string, list: readonly string[], format?: WordFormat, note?: string): string;
/** The lists in a list file's text: { name: packed }. */
export function listsIn(text: string): Record<string, string>;
/** A list by its name in the box, or from a packed .js file, a text file, or "-" for what's piped in. */
export function readList(from: string): string[];
/** Tidy a rough list: lowercase, plain letters, one of each, sorted. */
export function cleanWords(
  lines: readonly string[],
  options?: { accents?: "fold" | "drop"; names?: boolean; min?: number; max?: number; sort?: boolean },
): string[];
/** Every word in any of the lists, once. */
export function anyOf(...lists: (readonly string[])[]): string[];
/** The words in every list, in the first list's order. */
export function allOf(first: readonly string[], ...rest: (readonly string[])[]): string[];
/** The first list without the words in the others. */
export function without(first: readonly string[], ...rest: (readonly string[])[]): string[];
/** The list in another list's order. Words the other doesn't have go last. */
export function rankBy(list: readonly string[], order: readonly string[]): string[];
/** The words in ordinary writing and how often each is used, most used first. */
export function countWords(text: string, options?: { min?: number; joined?: boolean }): [word: string, count: number][];
/** Words that are the same letters rearranged, biggest groups first. */
export function anagramSets(list: readonly string[], options?: { min?: number }): string[][];
