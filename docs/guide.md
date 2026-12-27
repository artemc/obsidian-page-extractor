# Guide

[Back to the README](../README.md)

## Where the commands are

| Where | What is there |
|---|---|
| Right-click a page (needs [PDF++](https://github.com/ryotaushio/obsidian-pdf-plus)) | Everything about pages and selected text, and *Run OCR* |
| Right-click a PDF in the file list | The whole PDF to one note, each page to its own note, *Run OCR* |
| Command palette | For the open PDF: extract a page, a range or the whole PDF, mark a range start, export pages, *Run OCR on current PDF*. For a note: *AI analyze current note* |

The page commands in the palette do not know which page is open and usually take page 1.
To choose a page, right-click it, or type the numbers in *Extract PDF page range* or
*Export PDF pages as new PDF*.

## Several pages at once

1. Right-click the first page and choose *Mark page N as range start*.
2. Right-click the last page and choose *Extract pages X-Y to new note*, *to current note*
   or *Export pages X-Y as PDF*.

Or type the numbers: *Extract page range...* asks for the first and last page,
*Export pages as PDF...* takes a list such as `1-3, 7`.

In a note, each page of a range gets a `## Page N` heading. An exported PDF is named like
`Book p1-3,7.pdf` and saved next to the source, or in the folder set in *Exported PDF location*.

## Notes

A new note starts with links to the page. For a range they lead to the first page,
for a whole PDF to the file:

```yaml
link: "[[Tides.pdf#page=12]]"
backlink: "[[Tides.pdf#page=12&rect=0,0,10,10|go back]]"
```

| Setting | What it does |
|---|---|
| Note name template | `{{pdf}} - Page {{page}}` by default. `{{date}}` and `{{time}}` work too. For a whole PDF, `{{page}}` is `Full` |
| Include page number, Include source PDF name | Add them to the name if the template does not have them |
| Note folder | Where new notes go. Empty: the root of the vault |
| Open to the right | Open new notes in a pane next to the PDF |
| Append to rightmost note | *To current note* adds the text to the note on the far right, so you can keep a PDF on the left and collect text on the right. Turn it on if the PDF is open in its own tab: otherwise there is no current note, and you get an error |

## OCR for scans

The plugin starts a program that is already on your computer and shows its message when it finishes.

On a Mac, install [macocrpdf](https://github.com/artemc/macOCRmyPDF) and set **OCR program** to `macocrpdf`.
Now PDF menus have *Run OCR*, or *Run OCR and replace PDF* if **OCR result** is *Replace the source*.

| OCR result | You get | The original |
|---|---|---|
| New file | `scan_ocr.pdf`, or `scan_ocr (1).pdf` if that name is taken | stays as it is |
| Replace the source | `scan.pdf` with text, so links to it keep working | is kept as `scan.pdf.bak` |

- **OCR program** is a name or a full path; `~/` works, options do not. A name is looked up in
  `PATH`, `/opt/homebrew/bin` and `/usr/local/bin`.
- *New file* works with any program that is run as `<program> <input.pdf> <output.pdf>`.
- *Replace the source* runs `<program> <input.pdf> --inplace` and needs macocrpdf 1.0.0 or later.
  If `scan.pdf.bak` already exists, nothing is changed.
- macocrpdf does not copy annotations, links, form fields and bookmarks. The plugin asks before
  replacing a PDF that has any, or if it could not check.
- Do not edit the PDF while OCR is running. Edits made in that time stay only in `scan.pdf.bak`,
  and the plugin tells you.
- macocrpdf skips a PDF if any of its pages already has text.

## AI analysis

Turn on **Enable AI analysis** and choose a provider. Then open a note and click the lightbulb
in the ribbon, or run *AI analyze current note*. The AI can:

- add or update properties of the note, such as tags;
- put text, such as a summary, at the beginning;
- rename the note.

New tags and aliases are added to the ones the note already has. Any other property that the AI
returns replaces the old value; the rest of the properties stay as they are.

What exactly it does is up to your prompt. Put a copy of
[the example](../examples/ai-analyze-prompt.md) in your vault and choose it in **AI prompt file**,
or type the prompt in **Fallback AI prompt**.
**Link fields** and **Quoted fields** list the properties to write as `[[links]]` or as quoted strings.

### Providers

- **Ollama**: the URL and the model.
- **Gemini**: a model and an API key, kept in the secret storage of Obsidian.
- **Command-line agent**: pi or Claude Code, on a server over SSH or on this computer. It uses its own login.

### Setting up an agent

- The server must let you in with a key: `ssh <host> true` works in a terminal without questions.
  Leave **Agent host** empty to run the agent on this computer; this works on macOS and Linux, not on Windows.
- Set the full path of the agent, such as `~/.local/bin/pi`: over SSH a name alone may not be found.
- For pi, the provider, model and thinking level become `--provider`, `--model` and `--thinking`;
  `pi --list-models` shows the choices. For Claude Code, the model and effort become `--model` and `--effort`.

## What is sent and where

Only AI analysis sends anything, and only when you run it on a note:

| Provider | The text of the note goes to |
|---|---|
| Ollama | the URL you set, usually your own computer |
| Gemini | the Google Gemini API, `generativelanguage.googleapis.com`. Google's terms apply |
| Command-line agent | the agent on your server or computer, and from there to its model provider |

The agent runs in an empty temporary folder with its built-in tools turned off (`pi --no-tools`,
`claude --tools ""`). MCP servers that you set up for Claude Code are not turned off.

The OCR program runs on your computer with your rights, only when you choose *Run OCR*.
