// ocr-runner.ts
// Runs an external OCR program as `<program> <input.pdf> <output.pdf>` (macocrpdf, ocrmypdf).
import { spawn } from 'child_process';
import { existsSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { join, parse } from 'path';

export interface OcrResult {
    /** Absolute path of the created PDF, or null if the program finished without creating one. */
    outputPath: string | null;
    /** Last line the program printed, e.g. why the file was skipped. */
    message: string;
}

function expandHome(path: string): string {
    return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path;
}

/** "<name>_ocr.pdf" next to the source, numbered so that an existing file is never overwritten. */
function availableOutputPath(inputPath: string): string {
    const { dir, name } = parse(inputPath);
    let path = join(dir, `${name}_ocr.pdf`);
    for (let n = 1; existsSync(path); n++) {
        path = join(dir, `${name}_ocr (${n}).pdf`);
    }
    return path;
}

function lastLine(text: string): string {
    return text.trim().split('\n').pop()?.trim() ?? '';
}

export function runOcr(program: string, inputPath: string): Promise<OcrResult> {
    const executable = expandHome(program.trim());
    const outputPath = availableOutputPath(inputPath);

    return new Promise((resolve, reject) => {
        // No shell: file names with spaces, quotes or $ are passed as they are.
        const child = spawn(executable, [inputPath, outputPath], {
            cwd: tmpdir(),
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (chunk: string) => { stdout += chunk; });
        child.stderr.on('data', (chunk: string) => { stderr += chunk; });
        child.on('error', (error: NodeJS.ErrnoException) => {
            if (error.code === 'ENOENT') {
                reject(new Error(`OCR program not found: ${executable}`));
            } else if (error.code === 'EACCES') {
                reject(new Error(`OCR program is not an executable file: ${executable}`));
            } else {
                reject(error);
            }
        });
        child.on('close', (code, signal) => {
            if (code !== 0) {
                const detail = lastLine(stderr) || lastLine(stdout);
                const reason = signal ? `stopped by ${signal}` : `exit code ${String(code)}`;
                reject(new Error(`${reason}${detail ? `: ${detail}` : ''}`));
                return;
            }
            // macocrpdf exits with 0 when it skips a PDF that already has text, so check the file itself.
            resolve({
                outputPath: existsSync(outputPath) ? outputPath : null,
                message: lastLine(stdout) || lastLine(stderr),
            });
        });
    });
}
