# Contributing to AnnaGram

Thanks for helping. This library is for people making word games, helpers and solvers. A new function belongs here if more than one kind of word game would use it.

## Ground rules

- **Plain files.** `anna-gram.js` is written by hand and shipped as it is: no build step, and no dependencies.
- **It never needs the page.** Only `load` looks at `document`, to fetch a list. Everything else runs the same in Node.
- **Nothing depends on Playset.** With Playset on the page it registers as a plugin, and that's all.
- **Searches are checked against a slow, plain way.** A fast search is easy to get slightly wrong, so its test compares it with a filter over the whole list.
- **Only lists we may share.** A list needs a source and a license that allow it. Tournament lists don't.

## Working on it

```sh
npm install
npm start              # the docs at http://localhost:8080/docs/, and tests/
npm test               # browser tests and axe checks in headless Chrome, then the Node checks
npm run test:node      # just the Node checks
npm run check:types    # type-check the definitions
npm run lists          # pack sources/ into lists/ again
npm run format         # Prettier; CI runs format:check
```

The tools need Node 22 or newer and Chrome (set `CHROME` to its path if it isn't found).

| Path                               | What it is                                                                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `anna-gram.js`, `anna-gram.mjs`    | The library, and its ES module wrapper                                                                                                                                          |
| `anna-gram.d.ts`, `playset.d.ts`   | Its types, and the types for `Playset.AnnaGram`                                                                                                                                 |
| `sources/`, `lists/`               | The lists as plain text, and packed. Don't edit `lists/`: run `npm run lists`. `sources/rude.rot13.txt` has the words `isRude` knows, in ROT13 so nobody reads them by accident |
| `tools/lists.mjs`, `tools/cli.mjs` | The list tools: `anna-gram/tools`, and the command line over them                                                                                                               |
| `tools/build.mjs`                  | Which lists there are, and how each is made                                                                                                                                     |
| `docs/`                            | The site, published to GitHub Pages                                                                                                                                             |
| `tests/`                           | The checks, and the runner                                                                                                                                                      |

When you add a function: write it with a comment, add it to the exports in both files and to the types, put it in the guide (a test checks all of that), add a test, and add a line under "Unreleased" in `CHANGELOG.md`.

## Releasing

```sh
npm run release            # asks which version; or: npm run release -- minor
```

release-it runs every check, bumps the version everywhere it shows (`tools/version.mjs`), dates the changelog, commits, tags, pushes and makes the GitHub release. It needs a clean `main` and a `GITHUB_TOKEN` (`GITHUB_TOKEN=$(gh auth token) npm run release`). Then run `npm publish`, signed in with `npm login`. jsDelivr picks the new version up from npm.

## Writing style

Plain, friendly American English, short sentences. Docs say why, not only what.
