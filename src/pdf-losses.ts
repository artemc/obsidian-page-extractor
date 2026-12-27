// pdf-losses.ts
// Finds what a PDF loses when an OCR program rebuilds it from page contents only.
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';

function counted(count: number, noun: string): string[] {
    return count > 0 ? [`${count} ${noun}${count === 1 ? '' : 's'}`] : [];
}

/** E.g. ["12 annotations", "1 link", "form fields", "bookmarks"]; empty if there is nothing to lose. */
export async function findPdfLosses(data: ArrayBuffer): Promise<string[]> {
    const pdf = await PDFDocument.load(data, { ignoreEncryption: true, updateMetadata: false });
    let annotations = 0;
    let links = 0;
    let hasFormFields = false;

    for (const page of pdf.getPages()) {
        const annots = page.node.Annots();
        if (!annots) continue;
        for (let i = 0; i < annots.size(); i++) {
            const annot = annots.lookup(i);
            if (!(annot instanceof PDFDict)) continue;
            const subtype = annot.lookup(PDFName.of('Subtype'));
            if (subtype === PDFName.of('Link')) {
                links++;
            } else if (subtype === PDFName.of('Widget')) {
                hasFormFields = true;
            } else if (subtype !== PDFName.of('Popup')) {
                // A popup is only the window of another annotation
                annotations++;
            }
        }
    }

    const outlines = pdf.catalog.lookup(PDFName.of('Outlines'));
    const hasBookmarks = outlines instanceof PDFDict && outlines.has(PDFName.of('First'));

    return [
        ...counted(annotations, 'annotation'),
        ...counted(links, 'link'),
        ...(hasFormFields ? ['form fields'] : []),
        ...(hasBookmarks ? ['bookmarks'] : []),
    ];
}
