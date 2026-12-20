# Playset words

Word lists for word games, packed small, and the code to search them. It's a [Playset](https://github.com/bracketdash/playset) plugin, and it works without Playset too, in a page, a worker or Node.

**[The docs](https://bracketdash.github.io/playset/words.html)**

```html
<script src="playset.js" defer></script>
<script src="playset-words.js" defer></script>
```

```js
const words = Playset.words; // or PlaysetWords, without Playset

await words.load("enable"); // fetched from lists/ beside the script, once
words.isWord("zebra"); // true
words.match("h?ll?"); // ["hallo", "hello", "hills", …]
words.anagrams("tinsel"); // ["elints", "enlist", "inlets", "listen", "silent", "tinsel", …]
words.startingWith("quiz"); // ["quiz", "quizmaster", …]
```

With npm (once it's published) it's the `playset-words` package:

```js
import words from "playset-words"; // in Node, a list loads itself when first used
```

## The lists

| List     | Words                                 | Size   | Source                                                                                               |
| -------- | ------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------- |
| `enable` | About 173,000, in alphabetical order  | 490 KB | ENABLE, the list many word games use. Public domain.                                                 |
| `common` | The 46,000 most used, most used first | 364 KB | [FrequencyWords](https://github.com/hermitdave/FrequencyWords) by Hermit Dave (en_50k), CC BY-SA 4.0 |

Both are about 200 KB over the wire with gzip. Nothing is fetched until a page asks for a list.

## Your own lists

```js
words.add("animals", ["cat", "dog", "emu"]);
```

or pack a text file (one word per line) into a file a page can load:

```sh
node tools/pack.mjs pack animals.txt     # writes animals.js
node tools/pack.mjs unpack animals.js    # prints the words again
```

Once the package is on npm, the same tool is `npx playset-words`.

## In this folder

| Path               | What it is                                                                             |
| ------------------ | -------------------------------------------------------------------------------------- |
| `playset-words.js` | The plugin. `playset-words.mjs` and `playset-words.d.ts` are its module form and types |
| `lists/`           | The packed lists, one file each                                                        |
| `sources/`         | The lists as plain text, one word per line (not in the npm package)                    |
| `tools/pack.mjs`   | The `playset-words` tool                                                               |
| `tools/build.mjs`  | Packs `sources/` into `lists/`: `npm run words` from the repo's root                   |

## License

The code is MIT. The lists keep their own terms: `enable` is in the public domain, and `common` is CC BY-SA 4.0. See [LICENSE](LICENSE).
