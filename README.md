# AnnaGram

Word lists for word games, packed small, with fast ways to search them and tools to make your own. For word games, and for the helpers and solvers that go with them.

**[The site](https://bracketdash.github.io/anna-gram/)** · **[The guide](https://bracketdash.github.io/anna-gram/guide.html)** · **[Examples](https://bracketdash.github.io/anna-gram/examples/)**

It's plain JavaScript with no dependencies and no build step, for a page, a worker or Node. On a page with [Playset](https://github.com/bracketdash/playset), it's also a plugin, `Playset.AnnaGram`.

```html
<script src="https://cdn.jsdelivr.net/npm/anna-gram@1/anna-gram.js"></script>
```

```js
const words = AnnaGram;
await words.load("enable"); // 173,000 words, fetched once

words.isWord("zebra"); // true
words.anagrams("tinsel"); // ["elints", "enlist", "inlets", "listen", "silent", "tinsel", …]
words.find({ using: "aeglnpt", including: "g", min: 4 }); // a spelling bee
words.ladder("cold", "warm"); // ["cold", "wold", "word", "ward", "warm"]
words.grid(["t", "a", "p", "s"], 2); // [{ word: "past", path: [2, 1, 3, 0] }, …]
words.closest("recieve"); // ["receive", …]
```

With npm, `npm install anna-gram`, then `import words from "anna-gram"`. In Node, a list loads itself when it's first used.

## What it does

| For                       | Functions                                                         |
| ------------------------- | ----------------------------------------------------------------- |
| Looking words up          | `isWord`, `match`, `anagrams`, `startingWith`, `closest`          |
| Searching by any clue     | `find`, `pick`                                                    |
| Word ladders and hooks    | `neighbors`, `ladder`, `hooks`                                    |
| Grids of letters          | `grid`                                                            |
| Codes and guessing games  | `shape`, `sameShape`, `wordCosts`, `marks`, `fitting`             |
| Letters, points and stats | `clean`, `mask`, `maskSize`, `ranks`, `isRude`, `points`, `stats` |
| Lists of your own         | `add`, `fromText`, `dictionary`, `pack`, `unpack`                 |
| Solvers of your own       | `trie`, a list as typed arrays you can walk millions of times     |

## The lists

| List       | Words                                                        | Size   | Source                                                                                               |
| ---------- | ------------------------------------------------------------ | ------ | ---------------------------------------------------------------------------------------------------- |
| `enable`   | About 173,000, A to Z                                        | 490 KB | ENABLE, a list made for word games. Public domain.                                                   |
| `common`   | The 46,000 most used, most used first                        | 364 KB | [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave (en_50k), CC BY-SA 4.0 |
| `everyday` | The 32,000 in both, less the rude ones                       | 268 KB | Made from `common`, so CC BY-SA 4.0                                                                  |
| `newer`    | 93 words games have taken in since ENABLE, such as QI and ZA | 1 KB   | Written for this package. MIT.                                                                       |

A page fetches only the lists it asks for. The official tournament lists are copyrighted, so they aren't here. If you have a copy, `fromText` reads it.

## Tools for making lists

```sh
npx anna-gram clean raw.txt --min 3 | npx anna-gram both everyday - --out mine.js
```

That tidies a rough file, keeps the everyday words, and packs them into a file a page can load. There's also `find`, `any`, `without`, `rank`, `count`, `stats`, `anagrams`, `check`, `pack` and `unpack`: run `npx anna-gram` for the options. The same steps are functions in `anna-gram/tools`, for a Node script of your own.

## Coming from playset-words

AnnaGram used to be the `playset-words` package. To move over, install `anna-gram` instead, load `anna-gram.js` and its `lists/`, and use `AnnaGram` where you had `PlaysetWords` or `Playset.words`. List files you've packed still work. [The guide](https://bracketdash.github.io/anna-gram/guide.html#from-playset-words) has the details.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

The code is MIT, and so is `newer`. `enable` is in the public domain. `common` and `everyday` are CC BY-SA 4.0. See [LICENSE](LICENSE).
