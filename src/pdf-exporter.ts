import { App, normalizePath, TFile } from 'obsidian';
import { PageExtractorSettings } from './types';
import { PDFDocument } from 'pdf-lib';

// Parses a page list such as "1-3, 7, 10-12" into sorted unique page numbers.
// Throws with a readable message on bad input or pages outside 1..pageCount.
export function parsePageList(input: string, pageCount: number): number[] {
    const pages = new Set<number>();
    const parts = input.split(',').map(part => part.trim()).filter(part => part.length > 0);
    if (parts.length === 0) throw new Error('Enter at least one page');

    for (const part of parts) {
        const match = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(part);
        if (!match) throw new Error(`Cannot read "${part}": use numbers and ranges like 1-3, 7`);
        const from = Number(match[1]);
        const to = match[2] !== undefined ? Number(match[2]) : from;
        if (from < 1 || from > to) throw new Error(`Bad range "${part}"`);
        if (pageCount > 0 && to > pageCount) throw new Error(`Page ${to} is out of range: the PDF has ${pageCount} pages`);
        for (let page = from; page <= to; page++) pages.add(page);
    }
    return [...pages].sort((a, b) => a - b);
}

// Compact label for a sorted page list: [1,2,3,7] -> "1-3,7"
export function formatPageList(pages: number[]): string {
    const ranges: string[] = [];
    let i = 0;
    while (i < pages.length) {
        let j = i;
        while (j + 1 < pages.length && pages[j + 1] === (pages[j] ?? 0) + 1) j++;
        ranges.push(i === j ? `${pages[i]}` : `${pages[i]}-${pages[j]}`);
        i = j + 1;
    }
    return ranges.join(',');
}

// Copies the given pages, unchanged, from a PDF in the vault into a new PDF next to it
export class PdfExporter {
    constructor(private app: App, private getSettings: () => PageExtractorSettings) {}

    async exportPages(pdfPath: string, pages: number[]): Promise<TFile> {
        const source = this.app.vault.getFileByPath(pdfPath);
        if (!source) throw new Error(`PDF not found: ${pdfPath}`);

        const sourceDoc = await PDFDocument.load(await this.app.vault.readBinary(source))
            .catch((error: unknown) => {
                const message = error instanceof Error ? error.message : String(error);
                if (/encrypt/i.test(message)) throw new Error('The PDF is encrypted, its pages cannot be exported');
                throw error;
            });

        const pageCount = sourceDoc.getPageCount();
        const outOfRange = pages.find(page => page < 1 || page > pageCount);
        if (outOfRange !== undefined) throw new Error(`Page ${outOfRange} is out of range: the PDF has ${pageCount} pages`);

        const newDoc = await PDFDocument.create();
        const copied = await newDoc.copyPages(sourceDoc, pages.map(page => page - 1));
        copied.forEach(page => newDoc.addPage(page));
        const title = sourceDoc.getTitle();
        if (title) newDoc.setTitle(title);
        const bytes = await newDoc.save();

        const settings = this.getSettings();
        const folder = settings.exportLocation === 'folder'
            ? normalizePath(settings.exportFolder.trim() || '/')
            : source.parent?.path ?? '';
        await this.ensureFolder(folder);
        const baseName = `${source.basename} p${formatPageList(pages)}`;
        const path = this.availablePath(folder, baseName);
        const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        return this.app.vault.createBinary(path, buffer);
    }

    private async ensureFolder(folder: string) {
        if (!folder || folder === '/') return;
        const existing = this.app.vault.getAbstractFileByPath(folder);
        if (!existing) {
            await this.app.vault.createFolder(folder);
        } else if (existing instanceof TFile) {
            throw new Error(`Export folder "${folder}" is a file`);
        }
    }

    private availablePath(folder: string, baseName: string): string {
        const prefix = folder && folder !== '/' ? `${folder}/` : '';
        let path = normalizePath(`${prefix}${baseName}.pdf`);
        for (let n = 1; this.app.vault.getAbstractFileByPath(path); n++) {
            path = normalizePath(`${prefix}${baseName} (${n}).pdf`);
        }
        return path;
    }
}
