// frontmatter.ts
// Adds properties to a note as text: everything that is not being changed stays exactly as it was written.

/** Obsidian's own list properties: new values are added to the ones the note already has. */
const MERGED_LISTS = ['tags', 'aliases'];

export interface PropertyFormat {
    /** YAML parser, used only to read existing tags and aliases. */
    parseYaml: (yaml: string) => unknown;
    /** Value of a property as YAML on one line. */
    formatValue: (value: unknown, key: string) => string;
}

interface Block {
    /** Null for lines before the first property, such as a comment. */
    key: string | null;
    text: string;
}

export function splitFrontmatter(content: string): { yaml: string | null; body: string } {
    const match = /^---[ \t]*\r?\n((?:[\s\S]*?\r?\n)?)---[ \t]*(?:\r?\n|$)/.exec(content);
    if (!match) return { yaml: null, body: content };
    return { yaml: match[1] ?? '', body: content.slice(match[0].length) };
}

function keyOf(line: string): string | null {
    // Indented lines, comments and "- item" lines belong to the property above them
    if (/^(?:\s|#|-(?:\s|$))/.test(line)) return null;
    const match = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|(.+?))\s*:(?=\s|$)/.exec(line);
    return match ? match[1] ?? match[2] ?? match[3] ?? null : null;
}

function toBlocks(yaml: string): Block[] {
    const blocks: Block[] = [];
    for (const line of yaml.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
        const key = keyOf(line);
        const last = blocks[blocks.length - 1];
        if (key !== null || !last) blocks.push({ key, text: line });
        else last.text += line;
    }
    return blocks;
}

function toList(value: unknown, key: string): string[] {
    const items: unknown[] = Array.isArray(value) ? value
        : typeof value === 'string' ? value.split(key === 'tags' ? /[,\s]+/ : ',')
        : typeof value === 'number' ? [value]
        : [];
    return items
        .filter(item => typeof item === 'string' || typeof item === 'number')
        .map(item => String(item).trim())
        .map(item => key === 'tags' ? item.replace(/^#/, '') : item)
        .filter(Boolean);
}

/** The combined list, or null if the existing text has to stay as it is. */
function mergeList(block: Block, added: unknown, key: string, parseYaml: PropertyFormat['parseYaml']): string[] | null {
    let existing: string[];
    try {
        const parsed = parseYaml(block.text) as Record<string, unknown> | null;
        const value = parsed?.[block.key ?? ''];
        existing = toList(value, key);
        // Something other than a plain list: do not guess
        if (existing.length === 0 && value !== null && value !== undefined && value !== '' && !(Array.isArray(value) && value.length === 0)) return null;
    } catch {
        return null;
    }
    const seen = new Set(existing.map(item => item.toLowerCase()));
    const additions = toList(added, key).filter(item => {
        const id = item.toLowerCase();
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
    });
    return additions.length > 0 ? [...existing, ...additions] : null;
}

/** Sets properties and puts text at the beginning of the note. */
export function updateNote(content: string, properties: Record<string, unknown>, text: string, format: PropertyFormat): string {
    const { yaml, body } = splitFrontmatter(content);
    const blocks = toBlocks(yaml ?? '');

    for (const [key, value] of Object.entries(properties)) {
        // Property names in Obsidian are not case-sensitive
        const id = key.toLowerCase();
        const block = blocks.find(b => b.key?.toLowerCase() === id);
        let newValue = value;
        if (block && MERGED_LISTS.includes(id)) {
            const merged = mergeList(block, value, id, format.parseYaml);
            if (!merged) continue;
            newValue = merged;
        }
        const name = block?.key ?? key;
        const safeName = /^[\p{L}\p{N}_][\p{L}\p{N}_ ./-]*$/u.test(name) ? name : JSON.stringify(name);
        const line = `${safeName}: ${format.formatValue(newValue, key)}\n`;
        if (block) block.text = line;
        else blocks.push({ key, text: line });
    }

    const addedText = text.trim();
    if (blocks.length === 0) {
        if (!addedText) return content;
        return body.trim() ? `${addedText}\n\n${body.trimStart()}` : addedText;
    }
    const newBody = addedText ? [addedText, body.trimStart()].filter(Boolean).join('\n\n') : body.trimStart();
    return `---\n${blocks.map(b => b.text).join('')}---\n\n${newBody}`;
}

/** A string as YAML: quoted only if it would otherwise be read as something else than text. */
export function yamlString(value: string): string {
    const plain = value !== '' && value === value.trim()
        && !/[:#,"'[\]{}&*!|>%@`\\\n\r\t]/.test(value) && !/^(?:[-?=](?:\s|$)|---|~$)/.test(value);
    return plain ? value : JSON.stringify(value);
}
