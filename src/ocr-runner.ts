// ocr-runner.ts
// Runs an external OCR program (macocrpdf, ocrmypdf):
//   new file: `<program> <input.pdf> <output.pdf>`
//   replace:  `<program> <input.pdf> --inplace`, the original is kept as `<input.pdf>.bak` (macocrpdf 1.0.0+)
import { spawn } from 'child_process';
import { existsSync, realpathSync, statSync } from 'fs';
import { homedir, tmpdir } from 'os';
import { delimiter, join, parse } from 'path';

export type OcrResultMode = 'new-file' | 'replace';

export interface OcrResult {
    /** Absolute path of the recognized PDF, or null if the program finished without making one. */
    outputPath: string | null;
    /** Absolute path of the kept original, only when the source was replaced. */
    backupPath: string | null;
    /** The source was edited while the program was running, so the edits are only in the backup. */
    editedDuringRun: boolean;
    /** Last line the program printed, e.g. why the file was skipped. */
    message: string;
    /** "Warning: ..." lines the program printed. */
    warnings: string[];
}

function expandHome(path: string): string {
    return path.startsWith('~/') ? join(homedir(), path.slice(2)) : path;
}

/**
 * Obsidian started from the Dock does not get the PATH of the terminal,
 * so a program set by name alone is also looked up where Homebrew puts it.
 */
function programEnv(): NodeJS.ProcessEnv {
    if (process.platform === 'win32') return process.env;
    const path = [process.env.PATH, '/opt/homebrew/bin', '/usr/local/bin'].filter(Boolean).join(delimiter);
    return { ...process.env, PATH: path };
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

/**
 * Where macocrpdf keeps the original when it replaces a PDF.
 * For a symlink it replaces the file the link points to and keeps the backup there.
 */
export function replaceBackupPath(inputPath: string): string {
    return `${realpathSync(inputPath)}.bak`;
}

function lastLine(text: string): string {
    return text.trim().split('\n').pop()?.trim() ?? '';
}

function runProgram(executable: string, args: string[]): Promise<{ stdout: string; stderr: string }> {
    return new Promise((resolve, reject) => {
        // No shell: file names with spaces, quotes or $ are passed as they are.
        const child = spawn(executable, args, {
            cwd: tmpdir(),
            env: programEnv(),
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
            resolve({ stdout, stderr });
        });
    });
}

export async function runOcr(program: string, inputPath: string, mode: OcrResultMode): Promise<OcrResult> {
    const executable = expandHome(program.trim());
    // macocrpdf exits with 0 when it skips a PDF that already has text, so success is judged by the files.
    let outputPath: string | null;
    let backupPath: string | null = null;
    let editedDuringRun = false;
    let printed: { stdout: string; stderr: string };

    if (mode === 'replace') {
        const sourcePath = realpathSync(inputPath);
        const expectedBackup = replaceBackupPath(inputPath);
        const hadBackup = existsSync(expectedBackup);
        const before = statSync(sourcePath);
        printed = await runProgram(executable, [sourcePath, '--inplace']);
        const replaced = !hadBackup && existsSync(expectedBackup);
        outputPath = replaced ? sourcePath : null;
        backupPath = replaced ? expectedBackup : null;
        if (replaced) {
            const kept = statSync(expectedBackup);
            editedDuringRun = kept.mtimeMs !== before.mtimeMs || kept.size !== before.size;
        }
    } else {
        const newPath = availableOutputPath(inputPath);
        printed = await runProgram(executable, [inputPath, newPath]);
        outputPath = existsSync(newPath) ? newPath : null;
    }

    const { stdout, stderr } = printed;
    return {
        outputPath,
        backupPath,
        editedDuringRun,
        message: lastLine(stdout) || lastLine(stderr),
        warnings: `${stdout}\n${stderr}`.split('\n').map(line => line.trim()).filter(line => line.startsWith('Warning:')),
    };
}
