// Playset words as an ES module: import words from "playset-words".
// Loading it also installs it into Playset, if Playset is (or is later) loaded.
// Lists: import "playset-words/lists/enable.js", or await words.load("enable").
import "./playset-words.js";

const PlaysetWords = globalThis.PlaysetWords;
export default PlaysetWords;
export const {
  version,
  plugin,
  list,
  load,
  add,
  has,
  names,
  packed,
  trie,
  isWord,
  match,
  anagrams,
  startingWith,
  pack,
  unpack,
  formatOf,
  encodeTrie,
  parseTrie,
  trieWords,
  compileTrie,
  encodeColumns,
  decodeColumns,
  wordCosts,
  CONTRACTIONS,
  LETTER_FREQ,
} = PlaysetWords;
