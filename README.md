# playset-words is now AnnaGram

This package has been renamed to **[`anna-gram`](https://www.npmjs.com/package/anna-gram)**. New work happens there: **[the site](https://bracketdash.github.io/anna-gram/)** · **[the guide](https://bracketdash.github.io/anna-gram/guide.html)** · **[the repo](https://github.com/bracketdash/anna-gram)**

This is the last version of `playset-words`. It's the same code as 1.1.2, so anything that uses it keeps working, but it won't get fixes or new features.

## Moving over

```sh
npm uninstall playset-words
npm install anna-gram
```

| Before                                                          | After                                                      |
| --------------------------------------------------------------- | ---------------------------------------------------------- |
| `import words from "playset-words"`                             | `import words from "anna-gram"`                            |
| `import "playset-words/playset"` (types)                        | `import "anna-gram/playset"`                               |
| `https://cdn.jsdelivr.net/npm/playset-words@1/playset-words.js` | `https://cdn.jsdelivr.net/npm/anna-gram@1/anna-gram.js`    |
| `https://cdn.jsdelivr.net/npm/playset-words@1/lists/enable.js`  | `https://cdn.jsdelivr.net/npm/anna-gram@1/lists/enable.js` |
| `PlaysetWords`                                                  | `AnnaGram`                                                 |
| `npx playset-words pack animals.txt`                            | `npx anna-gram pack animals.txt`                           |

Change the library and its lists together. `Playset.words` keeps its name, every function here works the same there, and list files you've packed with `playset-words` still load.

## License

The code is MIT. The lists keep their own terms: `enable` is in the public domain, and `common` is CC BY-SA 4.0. See [LICENSE](LICENSE).
