# <img src="docs/icon.png" width="40" align="top" alt=""> Page Extractor

**Turn pages of a PDF into Obsidian notes that link back to the page they came from.**

Right-click a page, and its text opens in a new note beside the PDF. The note keeps a link
to the page, so one click takes you back to the source.

<p><picture>
  <source media="(max-width: 600px)" srcset="docs/page-extractor-narrow.webp">
  <img src="docs/page-extractor.webp" alt="Right-click page 12 of Tides.pdf and choose Extract page 12 text to new note. The note Tides - Page 12 opens with the text of the page and a link to it">
</picture></p>

## Quick start

You need Obsidian 1.13 or later on a computer; phones and tablets are not supported.

1. Install [PDF++](https://github.com/ryotaushio/obsidian-pdf-plus) from **Community plugins**.
   It adds the right-click menu on PDF pages. Without it you have only the menu of a file and the commands.
2. Install [BRAT](https://github.com/tfthacker/obsidian42-brat) the same way, and in its settings
   add the beta plugin `artemc/obsidian-page-extractor`.
3. Check that all three plugins are enabled in **Community plugins**.
4. Open a PDF from your vault, right-click a page and choose **Extract page N text to new note**.

Without BRAT: put `main.js`, `manifest.json` and `styles.css` from the
[latest release](https://github.com/artemc/obsidian-page-extractor/releases/latest) into
`<vault>/.obsidian/plugins/page-extractor/` and enable the plugin.

## What you can do

Right-click a **page** to:

- **Extract** the page, the selected text or a range of pages to a new note, or
  [add it to an open note](docs/guide.md#notes).
- **Export pages as PDF**, such as `1-3, 7`. They are copied unchanged into a new file.

Right-click a **PDF in the file list** to:

- **Extract the whole PDF** into one note, or each page into its own note.

And also:

- **Recognize scans.** *Run OCR* starts an OCR program that you install, such as
  [macocrpdf](https://github.com/artemc/macOCRmyPDF) on a Mac. [Set it up](docs/guide.md#ocr-for-scans)
- **Tidy a note with AI**: a summary, tags and a better name. You write the prompt.
  Works with Ollama, Gemini, Claude Code or pi. [Set it up](docs/guide.md#ai-analysis)

## Your files are safe

- Extracting and exporting never change the PDF.
- OCR saves a new file. If you choose to replace the source, the original stays next to it
  as `<name>.pdf.bak`, and you are asked first if annotations, links, form fields or bookmarks
  would be lost.
- AI analysis changes the open note right away: it can add text, change properties and rename
  the note. Your own tags stay, new ones are added to them.
- Nothing is sent anywhere until you turn on AI analysis and run it on a note.
  [What is sent and where](docs/guide.md#what-is-sent-and-where)

## What it does not do

- It does not read scans by itself: a page without a text layer needs OCR first.
- It does not keep the layout: the text of a page becomes one paragraph.
- Text added to an existing note has no link back; only new notes get one.
- Exported PDFs do not keep bookmarks or working form fields. Encrypted PDFs cannot be exported,
  even if they open without a password.

## More

- [Guide](docs/guide.md): page ranges, note names, OCR, AI, settings
- [Development](docs/development.md): build from source, releases

Found a problem? [Open an issue](https://github.com/artemc/obsidian-page-extractor/issues).

## License

MIT

The background in the picture is a
[photo by Andrew Ridley](https://unsplash.com/photos/Kt5hRENuotI)
on [Unsplash](https://unsplash.com/license).
