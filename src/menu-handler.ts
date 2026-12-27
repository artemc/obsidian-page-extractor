import { existsSync } from 'fs';
import { App, FileSystemAdapter, Menu, TFile, Notice } from 'obsidian';
import { PdfDetector } from './pdf-detector';
import { TextExtractor } from './text-extractor';
import { NoteCreator } from './note-creator';
import { PageExtractorSettings } from './types';
import { ExtractMode, PageRangeModal } from './page-range-modal';
import { ExportPagesModal } from './export-pages-modal';
import { PdfExporter, formatPageList } from './pdf-exporter';
import { replaceBackupPath, runOcr } from './ocr-runner';
import { findPdfLosses } from './pdf-losses';
import { ReplacePdfModal } from './replace-pdf-modal';

type PageInfo = { file: TFile; pageNumber: number; path: string };

function rangePages(from: number, to: number): number[] {
    return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export class MenuHandler {
    private pdfDetector: PdfDetector;
    private textExtractor: TextExtractor;
    private noteCreator: NoteCreator;
    private pdfExporter: PdfExporter;
    // Start of a page range, set from the page context menu
    private rangeStart: { path: string; page: number } | null = null;
    // Paths of PDFs being recognized now
    private ocrRunning = new Set<string>();

    constructor(private app: App, private settings: PageExtractorSettings) {
        this.pdfDetector = new PdfDetector(app);
        this.textExtractor = new TextExtractor(app);
        this.noteCreator = new NoteCreator(app, settings);
        this.pdfExporter = new PdfExporter(app, () => this.settings);
    }

    updateSettings(settings: PageExtractorSettings) {
        this.settings = settings;
        this.noteCreator = new NoteCreator(this.app, settings);
    }

    addPdfPageExtractMenuItems(menu: Menu, data: { pageNumber: number; selection?: string }) {
        const { pageNumber } = data;
        
        menu.addSeparator();
        
        const pdfInfo = this.pdfDetector.getCurrentPdfInfo();
        if (!pdfInfo) {
            menu.addItem((item) => {
                item.setTitle('No PDF detected').setDisabled(true);
            });
            return;
        }

        const pageData = { ...pdfInfo, pageNumber };

        menu.addItem((item) => {
            item
                .setTitle(`Extract page ${pageNumber} text to new note`)
                .setIcon('file-plus')
                .onClick(() => this.extractPdfPage(pageData, 'new-note'));
        });

        menu.addItem((item) => {
            item
                .setTitle(`Extract page ${pageNumber} text to current note`)
                .setIcon('file-text')
                .onClick(() => this.extractPdfPage(pageData, 'current-note'));
        });

        menu.addItem((item) => {
            item
                .setTitle('Extract page range...')
                .setIcon('files')
                .onClick(() => this.openPageRangeModal(pageData));
        });

        if (data.selection?.trim()) {
            const selection = data.selection;
            menu.addSeparator();
            menu.addItem((item) => {
                item
                    .setTitle('Extract selected text to new note')
                    .setIcon('file-plus-2')
                    .onClick(() => this.extractSelectedText(selection, pageData, 'new-note'));
            });

            menu.addItem((item) => {
                item
                    .setTitle('Extract selected text to current note')
                    .setIcon('file-text')
                    .onClick(() => this.extractSelectedText(selection, pageData, 'current-note'));
            });
        }

        this.addRangeMenuItems(menu, pageData);
        this.addOcrMenuItem(menu, pdfInfo.file);
    }

    isOcrConfigured(): boolean {
        return this.settings.ocrProgramPath.trim() !== '';
    }

    private addOcrMenuItem(menu: Menu, file: TFile) {
        if (!this.isOcrConfigured()) return;
        menu.addSeparator();
        menu.addItem((item) => {
            item
                .setTitle(this.settings.ocrResultMode === 'replace' ? 'Run OCR and replace PDF' : 'Run OCR')
                .setIcon('scan-text')
                .setDisabled(this.ocrRunning.has(file.path))
                .onClick(() => this.runOcr(file));
        });
    }

    /** Asks only when the PDF has something to lose, or when that could not be checked. */
    private async confirmReplace(file: TFile, backupName: string): Promise<boolean> {
        let lossText: string;
        try {
            const losses = await findPdfLosses(await this.app.vault.readBinary(file));
            if (losses.length === 0) return true;
            lossText = `Will be lost: ${losses.join(', ')}`;
        } catch (error) {
            console.error('Error checking the PDF before OCR:', error);
            lossText = 'Could not check the PDF. Annotations, links, form fields and bookmarks, if any, will be lost';
        }
        return new Promise(resolve => {
            new ReplacePdfModal(this.app, file.name, lossText, backupName, resolve).open();
        });
    }

    async runOcr(file: TFile) {
        const sourcePath = file.path;
        if (this.ocrRunning.has(sourcePath)) {
            new Notice(`OCR is already running: ${file.name}`);
            return;
        }
        const adapter = this.app.vault.adapter;
        if (!(adapter instanceof FileSystemAdapter)) {
            new Notice('OCR needs a vault stored on this computer');
            return;
        }

        const mode = this.settings.ocrResultMode;
        const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;
        let progress: Notice | null = null;
        this.ocrRunning.add(sourcePath);
        try {
            const fullPath = adapter.getFullPath(sourcePath);
            if (mode === 'replace') {
                const backup = replaceBackupPath(fullPath);
                if (existsSync(backup)) {
                    new Notice(`OCR did not change ${file.name}: ${baseName(backup)} already exists`);
                    return;
                }
                if (!(await this.confirmReplace(file, baseName(backup)))) return;
            }

            // Stays on screen until the program finishes: a long scan takes minutes
            progress = new Notice(`Running OCR: ${file.name}...`, 0);
            const { outputPath, backupPath, editedDuringRun, message, warnings } =
                await runOcr(this.settings.ocrProgramPath, fullPath, mode);
            if (outputPath) {
                if (editedDuringRun) warnings.push('Warning: the PDF was edited during OCR, those edits are only in the original');
                const original = backupPath ? `. Original: ${baseName(backupPath)}` : '';
                new Notice([`OCR finished: ${baseName(outputPath)}${original}`, ...warnings].join('\n'), warnings.length > 0 ? 0 : undefined);
            } else {
                const outcome = mode === 'replace' ? `OCR did not change ${file.name}` : 'OCR created no new PDF';
                new Notice(`${outcome}${message ? `: ${message}` : ''}`);
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error running OCR:', error);
            new Notice(`OCR failed: ${message}`);
        } finally {
            progress?.hide();
            this.ocrRunning.delete(sourcePath);
        }
    }

    private addRangeMenuItems(menu: Menu, info: PageInfo) {
        const page = info.pageNumber;
        const mark = this.rangeStart?.path === info.path ? this.rangeStart.page : null;
        const range = mark !== null && mark !== page
            ? { from: Math.min(mark, page), to: Math.max(mark, page) }
            : null;

        menu.addSeparator();

        if (mark === page) {
            menu.addItem((item) => {
                item
                    .setTitle('Clear range start mark')
                    .setIcon('bookmark-x')
                    .onClick(() => { this.rangeStart = null; });
            });
        } else {
            menu.addItem((item) => {
                item
                    .setTitle(`Mark page ${page} as range start`)
                    .setIcon('bookmark')
                    .onClick(() => this.markRangeStart(info));
            });
        }

        if (range) {
            const { from, to } = range;
            menu.addItem((item) => {
                item
                    .setTitle(`Extract pages ${from}-${to} to new note`)
                    .setIcon('file-plus')
                    .onClick(() => this.extractPdfPages(info, from, to, 'new-note'));
            });
            menu.addItem((item) => {
                item
                    .setTitle(`Extract pages ${from}-${to} to current note`)
                    .setIcon('file-text')
                    .onClick(() => this.extractPdfPages(info, from, to, 'current-note'));
            });
        }

        menu.addSeparator();

        if (range) {
            const { from, to } = range;
            menu.addItem((item) => {
                item
                    .setTitle(`Export pages ${from}-${to} as PDF`)
                    .setIcon('file-output')
                    .onClick(() => this.exportPdfPages(info, rangePages(from, to)));
            });
        }

        menu.addItem((item) => {
            item
                .setTitle('Export pages as PDF...')
                .setIcon('file-output')
                .onClick(() => this.openExportPagesModal(info));
        });
    }

    async openExportPagesModal(info: PageInfo) {
        const mark = this.rangeStart?.path === info.path ? this.rangeStart.page : info.pageNumber;
        const from = Math.min(mark, info.pageNumber);
        const to = Math.max(mark, info.pageNumber);
        const pageCount = await this.textExtractor.getPdfPageCount(info.path);
        new ExportPagesModal(
            this.app,
            from === to ? String(from) : `${from}-${to}`,
            pageCount,
            (pages) => void this.exportPdfPages(info, pages)
        ).open();
    }

    async exportPdfPages(info: PageInfo, pages: number[]) {
        try {
            new Notice(`Exporting pages ${formatPageList(pages)}...`);
            const file = await this.pdfExporter.exportPages(info.path, pages);
            new Notice(`Created PDF: ${file.path}`);
            this.rangeStart = null;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error exporting PDF pages:', error);
            new Notice(`Error: ${message}`);
        }
    }

    markRangeStart(info: PageInfo) {
        this.rangeStart = { path: info.path, page: info.pageNumber };
        new Notice(`Page ${info.pageNumber} marked as range start`);
    }

    async openPageRangeModal(info: PageInfo) {
        const mark = this.rangeStart?.path === info.path ? this.rangeStart.page : info.pageNumber;
        const pageCount = await this.textExtractor.getPdfPageCount(info.path);
        new PageRangeModal(
            this.app,
            Math.min(mark, info.pageNumber),
            Math.max(mark, info.pageNumber),
            pageCount,
            (from, to, mode) => void this.extractPdfPages(info, from, to, mode)
        ).open();
    }

    async extractPdfPages(info: PageInfo, from: number, to: number, mode: ExtractMode) {
        try {
            new Notice(`Extracting text from pages ${from}-${to}...`);

            const parts: string[] = [];
            for (let page = from; page <= to; page++) {
                const text = await this.textExtractor.extractTextFromPdfPage(info.path, page);
                parts.push(`## Page ${page}\n\n${text.trim()}`);
            }
            const extractedText = parts.join('\n\n');

            if (mode === 'new-note') {
                const fileName = await this.noteCreator.createNewNoteWithText(extractedText, info.path, { from, to });
                new Notice(`Created note: ${fileName}`);
            } else {
                const targetPreference = this.settings.appendToRightmostNote ? 'rightmost' : 'current';
                await this.noteCreator.appendTextToTargetNote(extractedText, info.path, from, targetPreference);
                new Notice(`Pages ${from}-${to} appended to ${this.settings.appendToRightmostNote ? 'rightmost note' : 'current note'}`);
            }
            this.rangeStart = null;
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error extracting PDF pages:', error);
            new Notice(`Error: ${message}`);
        }
    }

    addPdfFileContextMenuItems(menu: Menu, file: TFile) {
        menu.addSeparator();
        
        menu.addItem((item) => {
            item
                .setTitle('Extract full PDF text')
                .setIcon('file-text')
                .onClick(() => this.extractFullPdfText(file));
        });
        
        menu.addItem((item) => {
            item
                .setTitle('Extract all pages to notes')
                .setIcon('files')
                .onClick(() => this.extractAllPdfPages(file));
        });

        this.addOcrMenuItem(menu, file);
    }

    async extractPdfPage(info: { file: TFile; pageNumber: number; path: string }, mode: 'new-note' | 'current-note') {
        try {
            new Notice(`Extracting text from page ${info.pageNumber}...`);
            
            const extractedText = await this.textExtractor.extractTextFromPdfPage(info.path, info.pageNumber);
            
            if (mode === 'new-note') {
                const fileName = await this.noteCreator.createNewNoteWithText(extractedText, info.path, info.pageNumber);
                new Notice(`Created note: ${fileName}`);
            } else {
                try {
                    const targetPreference = this.settings.appendToRightmostNote ? 'rightmost' : 'current';
                    await this.noteCreator.appendTextToTargetNote(extractedText, info.path, info.pageNumber, targetPreference);
                    const targetDesc = this.settings.appendToRightmostNote ? 'rightmost note' : 'current note';
                    new Notice(`Text appended to ${targetDesc}`);
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    new Notice(message);
                }
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error extracting PDF page:', error);
            new Notice(`Error: ${message}`);
        }
    }

    async extractSelectedText(selectedText: string, info: { file: TFile; pageNumber: number; path: string }, mode: 'new-note' | 'current-note') {
        try {
            new Notice('Extracting selected text...');
            
            const formattedText = selectedText.trim();
            
            if (mode === 'new-note') {
                const fileName = await this.noteCreator.createNewNoteWithText(formattedText, info.path, info.pageNumber);
                new Notice(`Created note: ${fileName}`);
            } else {
                try {
                    const targetPreference = this.settings.appendToRightmostNote ? 'rightmost' : 'current';
                    await this.noteCreator.appendTextToTargetNote(formattedText, info.path, info.pageNumber, targetPreference);
                    const targetDesc = this.settings.appendToRightmostNote ? 'rightmost note' : 'current note';
                    new Notice(`Selected text appended to ${targetDesc}`);
                } catch (error) {
                    const message = error instanceof Error ? error.message : String(error);
                    new Notice(message);
                }
            }
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error extracting selected text:', error);
            new Notice(`Error: ${message}`);
        }
    }

    async extractFullPdfText(file: TFile) {
        try {
            new Notice('Extracting full PDF text...');
            
            const extractedText = await this.textExtractor.extractTextFromPdf(file);
            const fileName = await this.noteCreator.createNewNoteWithText(extractedText, file.path);
            
            new Notice(`Created note with full PDF text: ${fileName}`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error extracting full PDF text:', error);
            new Notice(`Error: ${message}`);
        }
    }

    async extractAllPdfPages(file: TFile) {
        try {
            new Notice('Extracting text from all PDF pages...');
            
            const pages = await this.textExtractor.getPdfPageCount(file.path);
            
            for (let i = 1; i <= pages; i++) {
                new Notice(`Extracting page ${i} of ${pages}...`);
                const extractedText = await this.textExtractor.extractTextFromPdfPage(file.path, i);
                await this.noteCreator.createNewNoteWithText(extractedText, file.path, i);
            }

            new Notice(`Extracted text from ${pages} pages!`);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error extracting all PDF pages:', error);
            new Notice(`Error: ${message}`);
        }
    }

    getCurrentPdfPageInfo() {
        const pdfInfo = this.pdfDetector.getCurrentPdfInfo();
        if (!pdfInfo) return null;

        const pageNumber = this.pdfDetector.getCurrentPageFromPdfPlus() || 1;

        return {
            ...pdfInfo,
            pageNumber
        };
    }
}