# Changelog

All notable changes to AnnaGram are written here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

AnnaGram began as `playset-words`, a plugin in the [Playset](https://github.com/bracketdash/playset) repo. Changes up to playset-words 1.1.2 are in [Playset's changelog](https://github.com/bracketdash/playset/blob/main/CHANGELOG.md), and "Added" below means added since then.

## [Unreleased]

## [1.2.0] - 2026-12-23

### Added

- **`isRude`**, which knows about 600 swear words, slurs and crude words, so a page can keep them out of random puzzles, suggestions and answers. It needs no list loaded.

### Changed

- **The `everyday` list leaves out rude words.** It's the list to pick puzzle words from, and some were near the top.

## [1.1.0] - 2026-12-23

### Added

- **`Playset.AnnaGram`**, this library's name when Playset is on the page, from a plugin called `annagram`. It was `Playset.words`, from the `playset-words` days; that still works, so nothing breaks.
- Docs: how to move over from `playset-words`, in the guide and the README.

## [1.0.0] - 2026-12-23

### Added

- **`find`, a search that takes any mix of clues**: a pattern, how a word starts and ends, its length, tiles with blanks, letters it must or can't have, and a check of your own, in alphabetical order or best known first. `pick` gives one of the words at random.
- **Searches for common puzzles**: `ladder` and `neighbors` (word ladders), `grid` (words in a grid of letters, with their paths), `sameShape` and `shape` (coded words), `marks` and `fitting` (green-and-yellow guesses), and `hooks` (letters that extend a word).
- **`closest`**, the nearest words to a typo.
- **`dictionary`**, several lists as one with words of your own allowed or denied, and **`fromText`**, which reads a word list file a player picked.
- `clean`, `mask`, `maskSize`, `ranks`, `points` (with `LETTER_POINTS` and `LETTER_TILES`), `stats` and `BUILT_IN`.
- **Two lists**: `everyday`, the common words that are also in `enable`, most used first; and `newer`, words that games have taken in since `enable` was made, such as QI and ZA.
- **More commands**: `clean`, `find`, `any`, `both`, `without`, `rank`, `count`, `stats`, `anagrams` and `check` join `pack` and `unpack`. They read what's piped in, so they can be chained. In Node, the same steps are functions in `anna-gram/tools`.

### Changed

- **The name.** The package `playset-words` is now `anna-gram`, `playset-words.js` is `anna-gram.js`, and the global `PlaysetWords` is `AnnaGram`. With Playset on the page it's still `Playset.words`, and list files packed by `playset-words` still work.
- It has a repo and a docs site of its own.

### Fixed

- A spaced list keeps words with digits or symbols. `add("bots", ["r2d2", "c3po"])` came back as single letters, and words with `;` or a leading `{` could throw.

[Unreleased]: https://github.com/bracketdash/anna-gram/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/bracketdash/anna-gram/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/bracketdash/anna-gram/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/bracketdash/anna-gram/releases/tag/v1.0.0
