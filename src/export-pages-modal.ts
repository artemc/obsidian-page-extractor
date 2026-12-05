import { App, Modal, Notice, Setting } from 'obsidian';
import { parsePageList } from './pdf-exporter';

// Asks for the page numbers to copy into a new PDF, e.g. "1-3, 7"
export class ExportPagesModal extends Modal {
    constructor(
        app: App,
        private value: string,
        private pageCount: number,
        private onSubmit: (pages: number[]) => void
    ) {
        super(app);
    }

    onOpen() {
        this.setTitle('Export pages as PDF');
        const { contentEl } = this;

        new Setting(contentEl)
            .setName('Pages')
            .setDesc(`Numbers and ranges, e.g. 1-3, 7${this.pageCount > 0 ? `. The PDF has ${this.pageCount} pages` : ''}`)
            .addText(text => {
                text.setValue(this.value).onChange(value => { this.value = value; });
                text.inputEl.addEventListener('keydown', event => {
                    if (event.key === 'Enter') {
                        event.preventDefault();
                        this.submit();
                    }
                });
            });

        new Setting(contentEl)
            .addButton(button => button
                .setButtonText('Export')
                .setCta()
                .onClick(() => this.submit()));
    }

    private submit() {
        let pages: number[];
        try {
            pages = parsePageList(this.value, this.pageCount);
        } catch (error) {
            new Notice(error instanceof Error ? error.message : String(error));
            return;
        }
        this.close();
        this.onSubmit(pages);
    }

    onClose() {
        this.contentEl.empty();
    }
}
