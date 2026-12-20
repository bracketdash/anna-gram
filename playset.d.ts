// For projects that use the playset package too: with this imported, Playset.words is typed.
//   import "playset-words/playset";
import type { PlaysetWords } from "./playset-words.js";

declare module "playset" {
  interface PlaysetAPI {
    words: PlaysetWords;
  }
}
