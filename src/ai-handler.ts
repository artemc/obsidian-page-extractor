// ai-handler.ts
import { App, MarkdownView, Notice, parseYaml, TFile } from 'obsidian';
import { AIService } from './ai-service';
import { PageExtractorSettings, AIResponse } from './types';
import { splitFrontmatter, updateNote, yamlString } from './frontmatter';

export class AIHandler {
    private aiService: AIService;

    constructor(
        private app: App,
        private settings: PageExtractorSettings
    ) {
        this.aiService = new AIService(this.app, this.settings);
    }

    async analyzeCurrentNote(): Promise<void> {
        if (!this.settings.aiEnabled) {
            new Notice('AI analysis is disabled. Enable it in plugin settings.');
            return;
        }

        const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
        if (!activeView) {
            new Notice('No active note to analyze');
            return;
        }

        let file = activeView.file;
        if (!file) {
            new Notice('No active file found');
            return;
        }

        try {
            // Get the current note content
            const noteContent = await this.app.vault.read(file);
            
            // Remove existing frontmatter for analysis
            const contentWithoutFrontmatter = splitFrontmatter(noteContent).body.trim();
            
            if (!contentWithoutFrontmatter.trim()) {
                new Notice('No content to analyze');
                return;
            }

            new Notice('Analyzing note with AI...');

            // Send to AI for analysis
            const { aiResponse, debugInfo } = await this.aiService.analyzeText(contentWithoutFrontmatter);
            
            if (!aiResponse) {
                // Error is already shown in the service
                if (this.settings.aiDebugMode && debugInfo) {
                    await this.appendDebugInfo(file, debugInfo);
                }
                return;
            }

            // Apply the AI response to the note
            // This might rename the file, so we get the new file reference
            const newFile = await this.applyAIResponse(file, aiResponse);
            file = newFile;

            // If debug mode is on, append the debug info
            if (this.settings.aiDebugMode && debugInfo) {
                await this.appendDebugInfo(file, debugInfo);
            }

            new Notice('AI analysis completed successfully');

        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error during AI analysis:', error);
            new Notice(`AI analysis failed: ${message}`);
        }
    }

    private async appendDebugInfo(file: TFile, debugInfo: Record<string, unknown>): Promise<void> {
        const debugContent = `
---
> [!NOTE]- Debug Info
> - Time Sent: ${String(debugInfo.timeSent)}
> - Time Received: ${String(debugInfo.timeReceived)}
> - Response Time: ${String(debugInfo.responseTime)}ms
> - Model: ${String(debugInfo.model)}
> - Input Tokens: ${typeof debugInfo.inputTokens === 'number' ? debugInfo.inputTokens : 'N/A'}
> - Output Tokens: ${typeof debugInfo.outputTokens === 'number' ? debugInfo.outputTokens : 'N/A'}
>
>> [!NOTE]- Raw request
>> \`\`\`json
>> ${(JSON.stringify(debugInfo.request, null, 2) || 'N/A').replace(/\n/g, '\n>> ')}
>> \`\`\`
>
>> [!NOTE]- Raw response
>> \`\`\`json
>> ${(JSON.stringify(debugInfo.response, null, 2) || 'N/A').replace(/\n/g, '\n>> ')}
>> \`\`\`
`;
        const currentContent = await this.app.vault.read(file);
        await this.app.vault.modify(file, currentContent + '\n' + debugContent);
    }

    private parseFieldList(list: string): string[] {
        return list.split(',').map(field => field.trim()).filter(Boolean);
    }

    private formatFrontmatterValue(value: unknown, key: string): string {
        if (this.parseFieldList(this.settings.aiLinkFields).includes(key) && value) {
            const toLink = (item: unknown) => {
                const text = toText(item);
                return JSON.stringify(/^\[\[.*\]\]$/.test(text) ? text : `[[${text}]]`);
            };
            return Array.isArray(value) ? `[${value.map(toLink).join(', ')}]` : toLink(value);
        }

        if (this.parseFieldList(this.settings.aiQuotedFields).includes(key)) {
            return JSON.stringify(toText(value));
        }

        return typeof value === 'string' ? yamlString(value) : toText(value);
    }

    private async applyAIResponse(file: TFile, aiResponse: AIResponse): Promise<TFile> {
        try {
            // Works on the text as it is now: the note may have been edited while the AI was answering
            await this.app.vault.process(file, content => updateNote(
                content,
                aiResponse.frontmatter ?? {},
                aiResponse.note_text ?? '',
                { parseYaml, formatValue: (value, key) => this.formatFrontmatterValue(value, key) }
            ));
            
            // Rename the file if needed
            if (aiResponse.note_name && aiResponse.note_name !== file.basename) {
                const newFileName = this.sanitizeFileName(aiResponse.note_name);
                const newPath = file.parent ? `${file.parent.path}/${newFileName}.md` : `${newFileName}.md`;
                
                // Check if file with new name already exists
                const existingFile = this.app.vault.getAbstractFileByPath(newPath);
                if (existingFile) {
                    new Notice(`File with name "${newFileName}" already exists. Content updated but not renamed.`);
                    return file;
                } else {
                    await this.app.vault.rename(file, newPath);
                    // Return the new file object
                    const newFile = this.app.vault.getAbstractFileByPath(newPath);
                    return newFile instanceof TFile ? newFile : file;
                }
            }
            return file;

        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            console.error('Error applying AI response:', error);
            new Notice(`Failed to apply AI analysis: ${message}`);
            return file;
        }
    }

    private sanitizeFileName(fileName: string): string {
        return fileName.replace(/[<>:"/\\|?*]/g, '-').trim();
    }

    updateSettings(settings: PageExtractorSettings) {
        this.settings = settings;
        this.aiService.updateSettings(settings);
    }
}

function toText(value: unknown): string {
    return typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value);
}
