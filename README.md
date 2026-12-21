# Obsidian Page Extractor

An Obsidian plugin to extract text and content from PDF files and process it with AI.

## Features

### PDF Text Extraction

- **Extract from Single Page**: Right-click on a page in a PDF view (works best with the [PDF++ plugin](https://github.com/Mob-sakai/obsidian-pdf-plus)) and extract its text content.
- **Extract a Page Range**: Right-click a page and choose *Mark page N as range start*, then right-click another page and extract the pages between them to a new or the current note. *Extract page range...* opens a dialog where you type the first and last page. Each page gets its own `## Page N` heading.
- **Export Pages as PDF**: Save chosen pages, unchanged, as a new PDF, named like `Book p1-3,7.pdf`. With a range start mark set, right-click another page and choose *Export pages X-Y as PDF*; or choose *Export pages as PDF...* (also the *Export PDF pages as new PDF* command) and type pages such as `1-3, 7`. The PDF is saved next to the source file, or into a folder chosen in the settings (*Exported PDF location*; an empty folder means the vault root). The bookmarks (outline) of the source are not copied, and encrypted PDFs are not supported.
- **Extract Selected Text**: Extract only the text you've selected on a PDF page.
- **Extract Full PDF**: Right-click a PDF file in the file explorer to extract the text from all its pages into a single note.
- **Extract All Pages to Separate Notes**: Extract each page of a PDF into its own note.

### OCR for Scanned PDFs

- **Run OCR**: Right-click a PDF (in the file explorer or on a page in PDF++) and choose *Run OCR*, or use the *Run OCR on current PDF* command. The plugin starts the OCR program set in the settings and saves a searchable copy as `<name>_ocr.pdf` next to the source. The source is not changed and an existing copy is not overwritten.
- **Setup**: Set *OCR program* to the full path of a command-line program that accepts `<program> <input.pdf> <output.pdf>`, for example [macocrpdf](https://github.com/artemc/macOCRmyPDF) on macOS. `~/` is supported; command-line options are not. The menu item appears once the path is set.
- PDFs that already have a text layer are skipped by macocrpdf; the plugin shows its message.

### Note Creation & Management

- **Create or Append**: Create a new note with the extracted text or append it to your currently active note.
- **Append to Rightmost**: Option to append text to the note in the right-most pane, perfect for a "scratchpad" workflow.
- **Customizable Note Names**: Use templates to define how your new notes are named. Use placeholders like `{{date}}`, `{{time}}`, `{{pdf}}` (the PDF's name), and `{{page}}`.
- **Organize Your Notes**: Automatically save new notes to a specific folder.
- **Split-Screen Workflow**: New notes can be automatically opened in a new pane to the right.
- **Automatic Linking**: New notes automatically include a link back to the page of the PDF they came from (e.g., `[[MyDocument.pdf#page=12]]`).

### AI-Powered Content Analysis

- **Analyze Your Notes**: Use AI to process the content of your current note. This can summarize text, add tags, or even suggest a new title.
- **Flexible AI Providers**:
  - **Ollama**: Connect to your own self-hosted Ollama instance.
  - **Gemini**: Use the Gemini API for powerful AI processing.
  - **Command-line agent**: Run pi or Claude Code on a server over SSH (or on this computer), using the agent's own login and model settings.
- **Intelligent Content Generation**:
  - **Update Frontmatter**: The AI can automatically add or update the YAML frontmatter of your note (e.g., adding `tags: [summary, project-x]`).
  - **Prepend Content**: The AI's response can be automatically added to the beginning of your note.
  - **Automatic Renaming**: The AI can suggest a new, more descriptive name for your note and rename the file automatically.
- **Customizable Prompts**: Fine-tune the AI's behavior by creating your own prompts in a separate `.md` file or directly in the plugin's settings.
- **Easy Access**: A ribbon icon allows you to trigger the AI analysis with a single click.

## How to Use

1.  **Open a PDF**: Open a PDF file in Obsidian. For the best experience, use the [PDF++ plugin](https://github.com/Mob-sakai/obsidian-pdf-plus) to view the PDF inside a note.
2.  **Right-Click to Extract**:
    - **In a PDF view**: Right-click on a page to see the extraction options.
    - **On a file**: Right-click a PDF in the file explorer for full-document extraction options.
3.  **Use Commands**: Access the extraction options through the command palette (`Cmd/Ctrl + P`).
4.  **Analyze with AI**:
    - Open a note you want to analyze.
    - Click the lightbulb icon in the ribbon or run the "AI analyze current note" command.

## Example prompt

See [`examples/ai-analyze-prompt.md`](examples/ai-analyze-prompt.md): put a copy in your vault and set its path in **AI prompt file**.

## Network use and privacy

The plugin works offline, except for the optional AI analysis, which is off by default:

- **Ollama** sends the note content to the Ollama URL you configure (usually your own machine).
- **Gemini** sends the note content to the Google Gemini API (`generativelanguage.googleapis.com`) using your API key, stored in Obsidian secret storage. Google's terms apply.

- **Command-line agent** runs `ssh <host>` with the note content on standard input (or starts the agent locally when no host is set). The agent then sends it to its own model provider. The agent runs with its tools disabled (`pi --no-tools`, `claude --tools ""`) in a temporary empty directory, so text in a PDF cannot make it run commands on the host.

Nothing is sent until you enable AI analysis and run it on a note.

**OCR** runs the program you set in the settings on this computer, with your user rights, only when you choose *Run OCR*. The plugin itself sends nothing.

### Command-line agent setup

- The host must accept key-based SSH login without a prompt (`ssh <host> true` works in a terminal). Password prompts are disabled.
- Set the executable path, for example `~/.local/bin/pi`: a non-interactive SSH session often does not load the shell profile, so a bare `pi` may not be found.
- pi: provider, model and thinking level map to `--provider`, `--model`, `--thinking` (`pi --list-models` shows the options). Claude Code: model and effort map to `--model`, `--effort`.
- Running a process makes the plugin desktop-only.

## Installation

Requires Obsidian 1.13 or later, desktop only.


Download `main.js`, `manifest.json` and `styles.css` from the [latest release](../../releases/latest) into `<vault>/.obsidian/plugins/page-extractor/` and enable the plugin in Obsidian.

## Development

```bash
npm install
npm run build   # type check + production build -> main.js
npm run dev     # rebuild on changes
npm run lint    # ESLint with eslint-plugin-obsidianmd
```

Release: bump the version (`npm version <x.y.z>` updates `manifest.json` and `versions.json`), push the tag; GitHub Actions builds the plugin and attaches `main.js`, `manifest.json`, `styles.css` to the release.

## Settings

The plugin provides a comprehensive settings tab to configure:
- Default extraction modes (new note vs. current note).
- Note naming templates and save folders.
- Where exported PDFs go: next to the source PDF or into a folder.
- Path to the OCR program.
- AI provider (Ollama, Gemini or a command-line agent over SSH), API keys, models, and prompts.
- Frontmatter fields to write as wikilinks or as quoted strings.
- And much more.
