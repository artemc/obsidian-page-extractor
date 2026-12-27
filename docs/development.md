# Development

[Back to the README](../README.md)

You need Node.js 20 or later.

```sh
npm install
npm run dev     # rebuild main.js on changes
npm run build   # check types and build main.js
npm run lint
```

To try a build, copy `main.js`, `manifest.json` and `styles.css` to
`<vault>/.obsidian/plugins/page-extractor/` and reload Obsidian.

## Releasing

For maintainers:

```sh
npm version 1.2.3        # also updates manifest.json and versions.json
git push --follow-tags
```

GitHub Actions builds the plugin and attaches `main.js`, `manifest.json` and `styles.css` to the release.
