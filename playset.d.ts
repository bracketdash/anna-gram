// For projects that use the playset package too: with this imported, Playset.words is typed.
//   import "anna-gram/playset";
import type { AnnaGram } from "./anna-gram.js";

declare module "playset" {
  interface PlaysetAPI {
    words: AnnaGram;
  }
}
