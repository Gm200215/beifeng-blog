export const CODE_LANGUAGES = [
  'Plain Text',
  'ABAP',
  'Bash',
  'C / C++',
  'CSS',
  'Go',
  'HTML',
  'Java',
  'JavaScript',
  'JSON',
  'Markdown',
  'Python',
  'Rust',
  'SQL',
  'TypeScript',
  'YAML',
] as const;

export type CodeTokenType =
  | 'plain'
  | 'comment'
  | 'string'
  | 'keyword'
  | 'number'
  | 'key'
  | 'tag'
  | 'operator'
  | 'function';

export interface CodeToken {
  text: string;
  type: CodeTokenType;
  start: number;
  end: number;
}

export function normalizeCodeLanguage(raw?: string | null): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return 'Plain Text';
  const lower = cleaned.toLowerCase();

  const aliasMap: Record<string, string> = {
    text: 'Plain Text',
    txt: 'Plain Text',
    plain: 'Plain Text',
    plaintext: 'Plain Text',
    'plain text': 'Plain Text',
    abap: 'ABAP',
    sh: 'Bash',
    bash: 'Bash',
    zsh: 'Bash',
    shell: 'Bash',
    c: 'C / C++',
    cpp: 'C / C++',
    'c++': 'C / C++',
    cc: 'C / C++',
    h: 'C / C++',
    hpp: 'C / C++',
    'c / c++': 'C / C++',
    css: 'CSS',
    scss: 'CSS',
    less: 'CSS',
    go: 'Go',
    golang: 'Go',
    html: 'HTML',
    htm: 'HTML',
    xml: 'HTML',
    svg: 'HTML',
    java: 'Java',
    js: 'JavaScript',
    jsx: 'JavaScript',
    mjs: 'JavaScript',
    javascript: 'JavaScript',
    json: 'JSON',
    jsonc: 'JSON',
    md: 'Markdown',
    markdown: 'Markdown',
    py: 'Python',
    python: 'Python',
    rs: 'Rust',
    rust: 'Rust',
    sql: 'SQL',
    mysql: 'SQL',
    postgres: 'SQL',
    postgresql: 'SQL',
    ts: 'TypeScript',
    tsx: 'TypeScript',
    typescript: 'TypeScript',
    yml: 'YAML',
    yaml: 'YAML',
  };

  if (aliasMap[lower]) return aliasMap[lower];
  const exact = CODE_LANGUAGES.find((item) => item.toLowerCase() === lower);
  return exact || cleaned;
}

export function normalizePastedCodeText(raw: string): string {
  return (raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u200B\uFEFF]/g, '')
    .replace(/\u00A0/g, ' ');
}

export function normalizeCodeLineCount(code: string): string[] {
  const normalized = normalizePastedCodeText(code);
  const lines = normalized.split('\n');
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    return lines.slice(0, -1);
  }
  return lines.length ? lines : [''];
}

export function buildLineNumbersText(code: string): string {
  const lines = normalizeCodeLineCount(code);
  return lines.map((_, idx) => String(idx + 1)).join('\n');
}

function pushToken(
  out: CodeToken[],
  text: string,
  type: CodeTokenType,
  start: number
): void {
  if (!text) return;
  const end = start + text.length;
  const prev = out[out.length - 1];
  if (prev && prev.type === type && prev.end === start) {
    prev.text += text;
    prev.end = end;
    return;
  }
  out.push({ text, type, start, end });
}

const CODE_KEYWORDS: Record<string, Set<string>> = {
  TypeScript: new Set([
    'import', 'export', 'from', 'as', 'default', 'const', 'let', 'var', 'function',
    'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue',
    'try', 'catch', 'finally', 'throw', 'async', 'await', 'new', 'class', 'extends',
    'implements', 'interface', 'type', 'enum', 'public', 'private', 'protected',
    'readonly', 'typeof', 'keyof', 'in', 'of', 'void', 'never', 'unknown', 'any',
  ]),
  JavaScript: new Set([
    'import', 'export', 'from', 'as', 'default', 'const', 'let', 'var', 'function',
    'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue',
    'try', 'catch', 'finally', 'throw', 'async', 'await', 'new', 'class', 'extends',
    'typeof', 'in', 'of', 'void', 'delete',
  ]),
  Python: new Set([
    'import', 'from', 'as', 'def', 'class', 'return', 'if', 'elif', 'else', 'for',
    'while', 'break', 'continue', 'try', 'except', 'finally', 'raise', 'with',
    'async', 'await', 'yield', 'lambda', 'pass', 'in', 'is', 'not', 'and', 'or',
    'global', 'nonlocal', 'self',
  ]),
  Go: new Set([
    'package', 'import', 'func', 'var', 'const', 'type', 'struct', 'interface', 'map',
    'chan', 'return', 'if', 'else', 'for', 'range', 'switch', 'case', 'default',
    'break', 'continue', 'go', 'defer', 'select',
  ]),
  Rust: new Set([
    'use', 'mod', 'pub', 'fn', 'let', 'mut', 'const', 'static', 'struct', 'enum',
    'trait', 'impl', 'for', 'in', 'while', 'loop', 'if', 'else', 'match', 'return',
    'async', 'await', 'move', 'crate', 'self', 'super', 'where',
  ]),
  Java: new Set([
    'package', 'import', 'public', 'private', 'protected', 'class', 'interface',
    'extends', 'implements', 'static', 'final', 'void', 'return', 'if', 'else',
    'for', 'while', 'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally',
    'throw', 'throws', 'new', 'this', 'super',
  ]),
  'C / C++': new Set([
    'include', 'define', 'struct', 'class', 'enum', 'typedef', 'using', 'namespace',
    'template', 'typename', 'const', 'constexpr', 'static', 'void', 'int', 'long',
    'float', 'double', 'char', 'bool', 'auto', 'return', 'if', 'else', 'for',
    'while', 'switch', 'case', 'break', 'continue', 'public', 'private',
  ]),
  Bash: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'case',
    'esac', 'function', 'return', 'export', 'local', 'readonly', 'echo', 'printf',
    'cd', 'ls', 'mkdir', 'rm', 'cp', 'mv', 'grep', 'sed', 'awk', 'curl', 'npm',
    'npx', 'node', 'tsx', 'git', 'docker', 'sudo', 'exit',
  ]),
  SQL: new Set([
    'select', 'from', 'where', 'insert', 'into', 'values', 'update', 'set', 'delete',
    'create', 'table', 'alter', 'drop', 'join', 'inner', 'left', 'right', 'outer',
    'on', 'as', 'and', 'or', 'not', 'in', 'is', 'like', 'group', 'by', 'order',
    'asc', 'desc', 'limit', 'offset', 'having', 'distinct', 'count', 'sum', 'avg',
  ]),
  ABAP: new Set([
    'report', 'data', 'types', 'constants', 'tables', 'select', 'from', 'where',
    'into', 'table', 'loop', 'at', 'endloop', 'if', 'else', 'elseif', 'endif',
    'case', 'when', 'endcase', 'method', 'endmethod', 'class', 'endclass', 'write',
  ]),
};

const LITERAL_ATOMS = new Set(['true', 'false', 'null', 'undefined', 'none', 'nil', 'nan']);

function tokenizeYamlLine(line: string): CodeToken[] {
  const out: CodeToken[] = [];
  if (!line) return out;

  const trimmed = line.trim();
  if (trimmed.startsWith('#')) {
    pushToken(out, line, 'comment', 0);
    return out;
  }

  // Document separators --- or ...
  if (/^(---|\.\.\.)\s*$/.test(trimmed)) {
    pushToken(out, line, 'operator', 0);
    return out;
  }

  // YAML key: value line (optionally starting with "- ")
  const keyMatch = line.match(/^(\s*(?:-\s+)?)([A-Za-z0-9_.\-\u4e00-\u9fa5"']+)(\s*:)(.*)$/);
  if (keyMatch) {
    let cursor = 0;
    const prefix = keyMatch[1];
    const keyPart = keyMatch[2];
    const colonPart = keyMatch[3];
    const rest = keyMatch[4];

    if (prefix) {
      const dashIdx = prefix.indexOf('-');
      if (dashIdx >= 0) {
        pushToken(out, prefix.slice(0, dashIdx), 'plain', cursor);
        pushToken(out, '-', 'operator', cursor + dashIdx);
        pushToken(out, prefix.slice(dashIdx + 1), 'plain', cursor + dashIdx + 1);
      } else {
        pushToken(out, prefix, 'plain', cursor);
      }
      cursor += prefix.length;
    }

    pushToken(out, keyPart, 'key', cursor);
    cursor += keyPart.length;
    pushToken(out, colonPart, 'operator', cursor);
    cursor += colonPart.length;

    if (rest) {
      const valMatch = rest.match(/^(\s*)(.*?)(\s+#.*)?$/);
      if (valMatch) {
        const leadWs = valMatch[1] || '';
        const valBody = valMatch[2] || '';
        const inlineComment = valMatch[3] || '';
        if (leadWs) {
          pushToken(out, leadWs, 'plain', cursor);
          cursor += leadWs.length;
        }
        if (valBody) {
          if (/^([|>][+-]?|\[|\]|\{|\})$/.test(valBody.trim())) {
            pushToken(out, valBody, 'operator', cursor);
          } else if (/^(true|false|null|~|-?\d+(?:\.\d+)?)$/i.test(valBody.trim())) {
            pushToken(out, valBody, 'number', cursor);
          } else {
            pushToken(out, valBody, 'string', cursor);
          }
          cursor += valBody.length;
        }
        if (inlineComment) {
          pushToken(out, inlineComment, 'comment', cursor);
        }
      } else {
        pushToken(out, rest, 'string', cursor);
      }
    }
    return out;
  }

  // Standalone YAML list item ("  - something") or indented multiline block scalar content
  const listMatch = line.match(/^(\s*)(-\s+)(.*)$/);
  if (listMatch) {
    let cursor = 0;
    if (listMatch[1]) {
      pushToken(out, listMatch[1], 'plain', cursor);
      cursor += listMatch[1].length;
    }
    pushToken(out, listMatch[2], 'operator', cursor);
    cursor += listMatch[2].length;
    if (listMatch[3]) {
      pushToken(out, listMatch[3], 'string', cursor);
    }
    return out;
  }

  // Plain YAML multiline scalar text (e.g. prompt / dialogue lines inside "|")
  pushToken(out, line, 'string', 0);
  return out;
}

function tokenizeJsonLine(line: string): CodeToken[] {
  const out: CodeToken[] = [];
  const regex = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      pushToken(out, line.slice(lastIdx, match.index), 'plain', lastIdx);
    }
    if (match[1]) {
      if (match[2]) {
        pushToken(out, match[1], 'key', match.index);
        pushToken(out, match[2], 'operator', match.index + match[1].length);
      } else {
        pushToken(out, match[1], 'string', match.index);
      }
    } else if (match[3] || /^-?\d/.test(match[0])) {
      pushToken(out, match[0], 'number', match.index);
    } else {
      pushToken(out, match[0], 'operator', match.index);
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < line.length) {
    pushToken(out, line.slice(lastIdx), 'plain', lastIdx);
  }
  return out;
}

function tokenizeHtmlLine(line: string): CodeToken[] {
  const out: CodeToken[] = [];
  const regex = /(<!--[\s\S]*?-->)|(<\/?[A-Za-z0-9:-]+)|(\/?>)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|([A-Za-z_:][A-Za-z0-9_.:-]*(?=\s*=))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      pushToken(out, line.slice(lastIdx, match.index), 'plain', lastIdx);
    }
    if (match[1]) {
      pushToken(out, match[1], 'comment', match.index);
    } else if (match[2] || match[3]) {
      pushToken(out, match[0], 'tag', match.index);
    } else if (match[4]) {
      pushToken(out, match[4], 'string', match.index);
    } else if (match[5]) {
      pushToken(out, match[5], 'key', match.index);
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < line.length) {
    pushToken(out, line.slice(lastIdx), 'plain', lastIdx);
  }
  return out;
}

function tokenizeCssLine(line: string): CodeToken[] {
  const out: CodeToken[] = [];
  const regex = /(\/\*[\s\S]*?\*\/|\/\/.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|pt|%|s|ms)?\b)|(@[a-zA-Z-]+)|([a-zA-Z-]+(?=\s*:))|([.:]?[A-Za-z_-][A-Za-z0-9_-]*(?=\s*\{|,|\s))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      pushToken(out, line.slice(lastIdx, match.index), 'plain', lastIdx);
    }
    if (match[1]) {
      pushToken(out, match[1], 'comment', match.index);
    } else if (match[2]) {
      pushToken(out, match[2], 'string', match.index);
    } else if (match[3]) {
      pushToken(out, match[3], 'number', match.index);
    } else if (match[4]) {
      pushToken(out, match[4], 'keyword', match.index);
    } else if (match[5]) {
      pushToken(out, match[5], 'key', match.index);
    } else if (match[6]) {
      pushToken(out, match[6], 'tag', match.index);
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < line.length) {
    pushToken(out, line.slice(lastIdx), 'plain', lastIdx);
  }
  return out;
}

function tokenizeMarkdownLine(line: string): CodeToken[] {
  const out: CodeToken[] = [];
  if (/^\s*#{1,6}\s+/.test(line)) {
    pushToken(out, line, 'keyword', 0);
    return out;
  }
  if (/^\s*>\s+/.test(line)) {
    pushToken(out, line, 'comment', 0);
    return out;
  }
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      pushToken(out, line.slice(lastIdx, match.index), 'plain', lastIdx);
    }
    const tok = match[0];
    pushToken(out, tok, tok.startsWith('[') ? 'tag' : 'string', match.index);
    lastIdx = match.index + tok.length;
  }
  if (lastIdx < line.length) {
    pushToken(out, line.slice(lastIdx), 'plain', lastIdx);
  }
  return out;
}

function tokenizeGenericCodeLine(line: string, lang: string): CodeToken[] {
  const out: CodeToken[] = [];
  const keywords = CODE_KEYWORDS[lang] || CODE_KEYWORDS.TypeScript;
  const usesHashComment = lang === 'Python' || lang === 'Bash';
  const usesDoubleDashComment = lang === 'SQL';

  const commentPattern = usesHashComment
    ? '(#.*$)'
    : usesDoubleDashComment
      ? '(--.*$|\\/\\*[\\s\\S]*?\\*\\/)'
      : '(\\/\\/.*$|\\/\\*[\\s\\S]*?\\*\\/)';

  const regex = new RegExp(
    `${commentPattern}|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\$\\{?[A-Za-z_][A-Za-z0-9_]*\\}?|@[A-Za-z_][A-Za-z0-9_]*)|(\\b\\d+(?:\\.\\d+)?\\b)|(\\b[A-Za-z_][A-Za-z0-9_]*\\b)|([=+\\-*/<>!&|?:;{}()[\\],.]+)`,
    'g'
  );

  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      pushToken(out, line.slice(lastIdx, match.index), 'plain', lastIdx);
    }
    const token = match[0];
    if (match[1]) {
      pushToken(out, token, 'comment', match.index);
    } else if (match[2]) {
      pushToken(out, token, 'string', match.index);
    } else if (match[3]) {
      pushToken(out, token, 'key', match.index);
    } else if (match[4]) {
      pushToken(out, token, 'number', match.index);
    } else if (match[5]) {
      const lower = token.toLowerCase();
      const checkWord = lang === 'SQL' || lang === 'ABAP' ? lower : token;
      const after = line.slice(match.index + token.length);
      if (LITERAL_ATOMS.has(lower)) {
        pushToken(out, token, 'number', match.index);
      } else if (keywords.has(checkWord)) {
        pushToken(out, token, 'keyword', match.index);
      } else if (/^\s*\(/.test(after) || /^[A-Z][A-Za-z0-9_]+$/.test(token)) {
        pushToken(out, token, 'function', match.index);
      } else if (/^\s*:/.test(after) && (lang === 'TypeScript' || lang === 'JavaScript')) {
        pushToken(out, token, 'key', match.index);
      } else {
        pushToken(out, token, 'plain', match.index);
      }
    } else if (match[6]) {
      pushToken(out, token, 'operator', match.index);
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < line.length) {
    pushToken(out, line.slice(lastIdx), 'plain', lastIdx);
  }
  return out;
}

export function tokenizeCodeLines(code: string, rawLang?: string): CodeToken[][] {
  const lang = normalizeCodeLanguage(rawLang);
  const lines = normalizeCodeLineCount(code);

  return lines.map((line) => {
    if (!line) return [];
    if (lang === 'Plain Text') {
      return [{ text: line, type: 'plain', start: 0, end: line.length }];
    }
    if (lang === 'YAML') return tokenizeYamlLine(line);
    if (lang === 'JSON') return tokenizeJsonLine(line);
    if (lang === 'HTML') return tokenizeHtmlLine(line);
    if (lang === 'CSS') return tokenizeCssLine(line);
    if (lang === 'Markdown') return tokenizeMarkdownLine(line);
    return tokenizeGenericCodeLine(line, lang);
  });
}

function decodeHtmlEntities(str: string): string {
  return (str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&');
}

function readAttr(attrs: string, name: string): string {
  const doubleQ = attrs.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i'));
  if (doubleQ) return decodeHtmlEntities(doubleQ[1]);
  const singleQ = attrs.match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, 'i'));
  if (singleQ) return decodeHtmlEntities(singleQ[1]);
  return '';
}

export type RichHtmlSegment =
  | { kind: 'html'; html: string }
  | {
      kind: 'code';
      code: string;
      lang: string;
      wrap: boolean;
      collapsed: boolean;
      heightPx?: number;
    };

export function splitRichHtmlByCodeBlocks(cleanHtml: string): RichHtmlSegment[] {
  const source = cleanHtml || '';
  const segments: RichHtmlSegment[] = [];
  const preRegex = /<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = preRegex.exec(source)) !== null) {
    if (match.index > lastIndex) {
      const before = source.slice(lastIndex, match.index);
      if (before.trim()) {
        segments.push({ kind: 'html', html: before });
      }
    }

    const attrs = match[1] || '';
    const innerHtml = match[2] || '';
    const lang = normalizeCodeLanguage(readAttr(attrs, 'data-lang') || 'Plain Text');
    const wrapAttr = readAttr(attrs, 'data-wrap');
    const wrap = wrapAttr !== 'false';
    const collapsed = readAttr(attrs, 'data-collapsed') === 'true';
    const heightRaw = Number(readAttr(attrs, 'data-height'));
    const heightPx =
      Number.isFinite(heightRaw) && heightRaw >= 80 && heightRaw <= 1200
        ? Math.round(heightRaw)
        : undefined;

    // Convert <br> / </p> / </div> inside <code> back to newlines, strip inline HTML tags safely
    const codeText = decodeHtmlEntities(
      innerHtml
        .replace(/<\/?(?:code)\b[^>]*>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(?:div|p|li)>/gi, '\n')
        .replace(/<[^>]+>/g, '')
    );

    segments.push({
      kind: 'code',
      code: normalizePastedCodeText(codeText),
      lang,
      wrap,
      collapsed,
      heightPx,
    });

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < source.length) {
    const tail = source.slice(lastIndex);
    if (tail.trim()) {
      segments.push({ kind: 'html', html: tail });
    }
  }

  return segments;
}
