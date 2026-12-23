// For projects that use the playset package too: with this imported, Playset.AnnaGram is typed.
//   import "anna-gram/playset";
import type { AnnaGram } from "./anna-gram.js";

declare module "playset" {
  interface PlaysetAPI {
    AnnaGram: AnnaGram;
    /** @deprecated The old name for Playset.AnnaGram. */
    words: AnnaGram;
  }
}
