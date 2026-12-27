import { App, Modal, Setting } from 'obsidian';

// Asks before OCR replaces a PDF that has something to lose
export class ReplacePdfModal extends Modal {
    private confirmed = false;

    constructor(
        app: App,
        private fileName: string,
        private lossText: string,
        private backupName: string,
        private onResult: (confirmed: boolean) => void
    ) {
        super(app);
    }

    onOpen() {
        this.setTitle(`Replace ${this.fileName}?`);
        const { contentEl } = this;
        contentEl.createEl('p', { text: this.lossText });
        contentEl.createEl('p', { text: `The original stays as ${this.backupName}` });

        new Setting(contentEl)
            .addButton(button => button
                .setButtonText('Cancel')
                .onClick(() => this.close()))
            .addButton(button => button
                .setButtonText('Replace')
                .setCta()
                .onClick(() => {
                    this.confirmed = true;
                    this.close();
                }));
    }

    onClose() {
        this.contentEl.empty();
        this.onResult(this.confirmed);
    }
}
