import type { ContentStatus, PaginatedResult } from './types.ts';
import { normalizeCodeLanguage } from './codeUtils.ts';

export function canPublicView(status: ContentStatus, allowPreview = false): boolean {
  if (allowPreview) {
    return status !== 'trash';
  }
  return status === 'published';
}

export function sortByDisplayOrder<
  T extends { displayOrder: number; publishedAt?: string; updatedAt: string }
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.displayOrder !== b.displayOrder) {
      return a.displayOrder - b.displayOrder;
    }
    const dateA = Date.parse(a.publishedAt || a.updatedAt || '1970-01-01');
    const dateB = Date.parse(b.publishedAt || b.updatedAt || '1970-01-01');
    return dateB - dateA;
  });
}

export interface FilterPaginateOptions {
  query?: string;
  category?: string;
  tag?: string;
  page?: number;
  pageSize?: number;
}

export function scoreFuzzyMatch(text: string, token: string): number {
  if (!text || !token) return 0;
  const hay = text.toLowerCase();
  const needle = token.toLowerCase();
  if (!needle) return 0;

  const exactIdx = hay.indexOf(needle);
  if (exactIdx !== -1) {
    // Prefer matches closer to the start of the text
    return 100 - Math.min(40, exactIdx);
  }

  // Subsequence fuzzy match for tokens with at least 2 characters
  if (needle.length < 2) return 0;
  let ni = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  let consecutiveBonus = 0;

  for (let hi = 0; hi < hay.length && ni < needle.length; hi++) {
    if (hay[hi] === needle[ni]) {
      if (firstMatch === -1) firstMatch = hi;
      if (lastMatch !== -1 && hi === lastMatch + 1) {
        consecutiveBonus += 6;
      }
      lastMatch = hi;
      ni++;
    }
  }

  if (ni < needle.length) return 0;

  const span = lastMatch - firstMatch + 1;
  const maxAllowedSpan = Math.max(needle.length * 4, needle.length + 10);
  if (span > maxAllowedSpan) return 0;

  const compactness = Math.round((needle.length / span) * 40);
  return Math.max(10, 35 + compactness + consecutiveBonus);
}

export function filterAndPaginate<
  T extends {
    title?: string;
    name?: string;
    slug?: string;
    summary: string;
    content?: string;
    category: string;
    tags?: string[];
  }
>(items: T[], options: FilterPaginateOptions = {}): PaginatedResult<T> {
  const query = (options.query || '').trim().toLowerCase();
  const category = (options.category || '').trim();
  const tag = (options.tag || '').trim();
  const pageSize = Math.max(1, Math.min(48, options.pageSize || 9));
  const requestedPage = Math.max(1, options.page || 1);

  const tokens = query ? query.split(/\s+/).filter(Boolean) : [];

  const scored: Array<{ item: T; score: number }> = [];

  for (const item of items) {
    if (category && category !== '全部' && item.category !== category) {
      continue;
    }
    if (tag && (!item.tags || !item.tags.includes(tag))) {
      continue;
    }

    if (tokens.length === 0) {
      scored.push({ item, score: 0 });
      continue;
    }

    const titleText = (item.title || item.name || '').toLowerCase();
    const slugText = (item.slug || '').toLowerCase();
    const summaryText = (item.summary || '').toLowerCase();
    const contentText = (item.content || '').toLowerCase();
    const catText = (item.category || '').toLowerCase();
    const tagText = (item.tags || []).join(' ').toLowerCase();

    let totalScore = 0;
    let matchedAll = true;

    for (const token of tokens) {
      const tokenBest = Math.max(
        scoreFuzzyMatch(titleText, token) * 2.2,
        scoreFuzzyMatch(slugText, token) * 1.6,
        scoreFuzzyMatch(catText, token) * 1.5,
        scoreFuzzyMatch(tagText, token) * 1.4,
        scoreFuzzyMatch(summaryText, token) * 1.2,
        scoreFuzzyMatch(contentText, token)
      );
      if (tokenBest <= 0) {
        matchedAll = false;
        break;
      }
      totalScore += tokenBest;
    }

    if (matchedAll) {
      scored.push({ item, score: totalScore });
    }
  }

  const ordered =
    tokens.length > 0
      ? scored.sort((a, b) => b.score - a.score).map((entry) => entry.item)
      : scored.map((entry) => entry.item);

  const total = ordered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: ordered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export interface TaskListItem {
  checked: boolean;
  text: string;
}

export interface ContentBlock {
  type:
    | 'h1'
    | 'h2'
    | 'h3'
    | 'p'
    | 'ul'
    | 'ol'
    | 'task'
    | 'quote'
    | 'callout'
    | 'code'
    | 'img'
    | 'video'
    | 'hr'
    | 'table'
    | 'columns'
    | 'button';
  text?: string;
  items?: string[];
  tasks?: TaskListItem[];
  headers?: string[];
  rows?: string[][];
  leftCol?: string;
  rightCol?: string;
  lang?: string;
  src?: string;
  alt?: string;
  href?: string;
  label?: string;
}

export function sanitizeMarkdownHref(rawHref: string): string {
  const trimmed = rawHref.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function parseStructuredMarkdown(raw: string): ContentBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const blocks: ContentBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Fenced code block ```
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ type: 'code', text: codeLines.join('\n'), lang });
      continue;
    }

    // Feishu Callout block :::callout ... :::
    if (trimmed.startsWith(':::callout')) {
      const calloutLines: string[] = [];
      const firstLineRest = trimmed.replace(/^:::callout\s*/, '').trim();
      if (firstLineRest) calloutLines.push(firstLineRest);
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(':::')) {
        calloutLines.push(lines[i].trim());
        i++;
      }
      i++;
      blocks.push({ type: 'callout', text: calloutLines.filter(Boolean).join('\n') });
      continue;
    }

    // Feishu 2-Column block :::columns ... ||| ... :::
    if (trimmed.startsWith(':::columns')) {
      const colLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(':::')) {
        colLines.push(lines[i]);
        i++;
      }
      i++;
      const joined = colLines.join('\n');
      const [leftCol = '', rightCol = ''] = joined.split(/\n?\|\|\|\n?/);
      blocks.push({ type: 'columns', leftCol: leftCol.trim(), rightCol: rightCol.trim() });
      continue;
    }

    // Horizontal divider ---
    if (/^[-*_]{3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Standalone video block [video:Label](url)
    const videoMatch = trimmed.match(/^\[video:([^\]]*)\]\(([^)\s]+)\)$/i);
    if (videoMatch) {
      const safeSrc = sanitizeMarkdownHref(videoMatch[2]);
      if (safeSrc) {
        blocks.push({
          type: 'video',
          label: videoMatch[1].trim() || '视频文件',
          src: safeSrc,
        });
        i++;
        continue;
      }
    }

    // Standalone action button [button:Label](url)
    const btnMatch = trimmed.match(/^\[button:([^\]]+)\]\(([^)\s]+)\)$/i);
    if (btnMatch) {
      const safeHref = sanitizeMarkdownHref(btnMatch[2]);
      if (safeHref) {
        blocks.push({
          type: 'button',
          label: btnMatch[1].trim(),
          href: safeHref,
        });
        i++;
        continue;
      }
    }

    // Standalone image ![alt](src)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/);
    if (imgMatch) {
      const safeSrc = sanitizeMarkdownHref(imgMatch[2]);
      if (safeSrc) {
        blocks.push({
          type: 'img',
          alt: imgMatch[1] || imgMatch[3] || '',
          src: safeSrc,
        });
        i++;
        continue;
      }
    }

    // Markdown table | col1 | col2 |
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.includes('|')) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith('|') &&
        lines[i].trim().endsWith('|')
      ) {
        tableLines.push(lines[i].trim());
        i++;
      }
      if (tableLines.length >= 2) {
        const parseRow = (rowStr: string) =>
          rowStr
            .slice(1, -1)
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(tableLines[0]);
        const dataLines = tableLines.slice(1).filter((l) => !/^\|[\s\-:|]+\|$/.test(l));
        const rows = dataLines.map(parseRow);
        blocks.push({ type: 'table', headers, rows });
        continue;
      }
    }

    if (trimmed.startsWith('### ')) {
      blocks.push({ type: 'h3', text: trimmed.slice(4).trim() });
      i++;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      blocks.push({ type: 'h2', text: trimmed.slice(3).trim() });
      i++;
      continue;
    }

    if (trimmed.startsWith('# ')) {
      blocks.push({ type: 'h1', text: trimmed.slice(2).trim() });
      i++;
      continue;
    }

    // Quote or Callout (> 💡 or > [!NOTE])
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2).trim());
        i++;
      }
      const combined = quoteLines.join(' ');
      if (combined.startsWith('[!') || combined.startsWith('💡') || combined.startsWith('📌')) {
        blocks.push({
          type: 'callout',
          text: combined.replace(/^\[![A-Z]+\]\s*/i, ''),
        });
      } else {
        blocks.push({ type: 'quote', text: combined });
      }
      continue;
    }

    // Task checklist - [ ] or - [x]
    if (/^[-*]\s+\[([ xX])\]\s+/.test(trimmed)) {
      const tasks: TaskListItem[] = [];
      while (i < lines.length && /^[-*]\s+\[([ xX])\]\s+/.test(lines[i].trim())) {
        const m = lines[i].trim().match(/^[-*]\s+\[([ xX])\]\s+(.*)$/);
        if (m) {
          tasks.push({
            checked: m[1].toLowerCase() === 'x',
            text: m[2].trim(),
          });
        }
        i++;
      }
      blocks.push({ type: 'task', tasks });
      continue;
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const listItems: string[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith('- ') || lines[i].trim().startsWith('* ')) &&
        !/^[-*]\s+\[([ xX])\]\s+/.test(lines[i].trim())
      ) {
        listItems.push(lines[i].trim().slice(2).trim());
        i++;
      }
      blocks.push({ type: 'ul', items: listItems });
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const listItems: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        listItems.push(lines[i].trim().replace(/^\d+\.\s+/, '').trim());
        i++;
      }
      blocks.push({ type: 'ol', items: listItems });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('# ') &&
      !lines[i].trim().startsWith('## ') &&
      !lines[i].trim().startsWith('### ') &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith(':::') &&
      !lines[i].trim().startsWith('> ') &&
      !lines[i].trim().startsWith('- ') &&
      !lines[i].trim().startsWith('* ') &&
      !(lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^[-*_]{3,}$/.test(lines[i].trim()) &&
      !/^\[video:([^\]]*)\]\(([^)\s]+)\)$/i.test(lines[i].trim()) &&
      !/^\[button:([^\]]+)\]\(([^)\s]+)\)$/i.test(lines[i].trim()) &&
      !/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'p', text: paraLines.join(' ') });
    }
  }

  return blocks;
}

export function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMarkdownToHtml(text: string): string {
  const tokenRegex =
    /(\[[^\]]+\]\([^)\s]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/[^\s<>()]+)/g;
  let out = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      out += escapeHtmlText(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (m) {
        const href = sanitizeMarkdownHref(m[2]);
        if (href) {
          out += `<a href="${escapeHtmlText(href)}" target="_blank" rel="noopener noreferrer">${escapeHtmlText(m[1])}</a>`;
        } else {
          out += escapeHtmlText(m[1]);
        }
      } else {
        out += escapeHtmlText(token);
      }
    } else if (token.startsWith('`') && token.endsWith('`')) {
      out += `<code>${escapeHtmlText(token.slice(1, -1))}</code>`;
    } else if (token.startsWith('**') && token.endsWith('**')) {
      out += `<strong>${escapeHtmlText(token.slice(2, -2))}</strong>`;
    } else if (token.startsWith('*') && token.endsWith('*')) {
      out += `<em>${escapeHtmlText(token.slice(1, -1))}</em>`;
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      const cleaned = token.replace(/[，。！？、；：,.;:!?]+$/, '');
      const trailing = token.slice(cleaned.length);
      const href = sanitizeMarkdownHref(cleaned);
      if (href) {
        out += `<a href="${escapeHtmlText(href)}" target="_blank" rel="noopener noreferrer">${escapeHtmlText(cleaned)}</a>${escapeHtmlText(trailing)}`;
      } else {
        out += escapeHtmlText(token);
      }
    } else {
      out += escapeHtmlText(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    out += escapeHtmlText(text.slice(lastIndex));
  }
  return out;
}

export function isRichHtmlContent(raw: string): boolean {
  const trimmed = (raw || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('<!--WYSIWYG-->')) return true;
  return /^<(p|h1|h2|h3|div|figure|blockquote|pre|ul|ol|hr)\b/i.test(trimmed);
}

export function sanitizeRichHtml(rawHtml: string): string {
  return (rawHtml || '')
    .replace(/^<!--WYSIWYG-->\s*/, '')
    .replace(/<hr\s*\/?>/gi, '')
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\scontenteditable\s*=\s*"(?:true|false)"/gi, '')
    .replace(/\sdraggable\s*=\s*"(?:true|false)"/gi, '')
    .replace(/\sdata-media-selected\s*=\s*"true"/gi, '')
    .replace(/\sdata-lines\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
    .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
    .replace(/javascript:/gi, '');
}

/**
 * Normalizes live editor DOM HTML for Undo/Redo history snapshots so transient
 * selection/drag markers never pollute comparison or create ghost undo steps.
 */
export function cleanEditorHtmlForHistory(rawHtml: string): string {
  return (rawHtml || '')
    .replace(/\sdata-media-selected\s*=\s*"(?:true|false)"/gi, '')
    .replace(/\sdraggable\s*=\s*"(?:true|false)"/gi, '')
    .replace(/\sdata-lines\s*=\s*"[^"]*"/gi, '')
    .replace(/\sstyle\s*=\s*"\s*opacity:\s*0\.45;?\s*"/gi, '');
}

export type LiveMarkdownTransform =
  | {
      kind: 'block';
      tag: 'H1' | 'H2' | 'H3' | 'BLOCKQUOTE';
      label: string;
      restHtml: string;
    }
  | {
      kind: 'list';
      listTag: 'UL' | 'OL';
      restHtml: string;
    }
  | {
      kind: 'callout' | 'code';
      restHtml: string;
      lang?: string;
    };

/**
 * Detects if a line of text inside a contentEditable block starts with a Markdown
 * block prefix (e.g. "# ", "## ", "### ", "> ", "- ", "* ", "1. ", "```", ":::")
 * and returns the target block transformation and remaining HTML without the prefix.
 */
export function parseLiveMarkdownBlockShortcut(rawText: string): LiveMarkdownTransform | null {
  const normalized = (rawText || '').replace(/\u00A0/g, ' ');

  if (/^###\s+/.test(normalized)) {
    const rest = normalized.replace(/^###\s+/, '');
    return {
      kind: 'block',
      tag: 'H3',
      label: 'H3',
      restHtml: rest ? inlineMarkdownToHtml(rest) : '<br/>',
    };
  }
  if (/^##\s+/.test(normalized)) {
    const rest = normalized.replace(/^##\s+/, '');
    return {
      kind: 'block',
      tag: 'H2',
      label: 'H2',
      restHtml: rest ? inlineMarkdownToHtml(rest) : '<br/>',
    };
  }
  if (/^#\s+/.test(normalized)) {
    const rest = normalized.replace(/^#\s+/, '');
    return {
      kind: 'block',
      tag: 'H1',
      label: 'H1',
      restHtml: rest ? inlineMarkdownToHtml(rest) : '<br/>',
    };
  }
  if (/^>\s+/.test(normalized)) {
    const rest = normalized.replace(/^>\s+/, '');
    return {
      kind: 'block',
      tag: 'BLOCKQUOTE',
      label: '引用',
      restHtml: rest ? inlineMarkdownToHtml(rest) : '<br/>',
    };
  }
  if (/^[-*]\s+/.test(normalized)) {
    const rest = normalized.replace(/^[-*]\s+/, '');
    return {
      kind: 'list',
      listTag: 'UL',
      restHtml: rest ? inlineMarkdownToHtml(rest) : '<br/>',
    };
  }
  if (/^1\.\s+/.test(normalized)) {
    const rest = normalized.replace(/^1\.\s+/, '');
    return {
      kind: 'list',
      listTag: 'OL',
      restHtml: rest ? inlineMarkdownToHtml(rest) : '<br/>',
    };
  }
  const codeMatch = normalized.match(/^```([a-zA-Z0-9_+#/-]*)\s+$/);
  if (codeMatch) {
    return {
      kind: 'code',
      restHtml: '',
      lang: codeMatch[1] ? normalizeCodeLanguage(codeMatch[1]) : 'Plain Text',
    };
  }
  if (/^:::(callout)?\s+$/.test(normalized)) {
    return { kind: 'callout', restHtml: '' };
  }
  return null;
}

/**
 * Detects completed inline Markdown patterns (**bold**, `code`, [label](url))
 * and converts them into clean HTML without raw Markdown symbols.
 */
export function convertInlineMarkdownTokens(rawText: string): {
  changed: boolean;
  html: string;
} {
  const normalized = (rawText || '').replace(/\u00A0/g, ' ');
  const hasInlineMd =
    /\*\*[^*\n]+\*\*/.test(normalized) ||
    /`[^`\n]+`/.test(normalized) ||
    /\[[^\]]+\]\(https?:\/\/[^)\s]+\)/.test(normalized);
  if (!hasInlineMd) {
    return { changed: false, html: normalized };
  }
  return {
    changed: true,
    html: inlineMarkdownToHtml(normalized),
  };
}

/**
 * Determines the Feishu left-gutter trigger mode and badge label:
 * - Empty line -> '+' button (`mode: 'plus'`)
 * - Non-empty line -> Block type symbol + 6-dot drag grip (`mode: 'handle'`, e.g. 'T', 'H1', 'H2', 'H3', '{}')
 */
export function getBlockGutterIndicator(
  tagName: string,
  isEmptyLine: boolean,
  className = ''
): { mode: 'plus' | 'handle'; badge: string } {
  if (isEmptyLine) {
    return { mode: 'plus', badge: '+' };
  }
  const upper = (tagName || 'P').toUpperCase();
  if (className.includes('feishu-media-row')) {
    return { mode: 'handle', badge: 'ROW' };
  }
  if (upper === 'FIGURE' || className.includes('feishu-image')) {
    return { mode: 'handle', badge: 'IMG' };
  }
  if (className.includes('feishu-video')) {
    return { mode: 'handle', badge: 'VID' };
  }
  if (upper === 'H1') return { mode: 'handle', badge: 'H1' };
  if (upper === 'H2') return { mode: 'handle', badge: 'H2' };
  if (upper === 'H3') return { mode: 'handle', badge: 'H3' };
  if (upper === 'PRE' || className.includes('feishu-codeblock')) {
    return { mode: 'handle', badge: '{}' };
  }
  if (upper === 'BLOCKQUOTE') return { mode: 'handle', badge: '“' };
  if (upper === 'UL') return { mode: 'handle', badge: '•' };
  if (upper === 'OL') return { mode: 'handle', badge: '1.' };
  if (className.includes('feishu-callout')) return { mode: 'handle', badge: '💡' };
  return { mode: 'handle', badge: 'T' };
}

export type MediaAlign = 'left' | 'center' | 'right';

export function clampMediaWidthPct(pct: number): number {
  if (!Number.isFinite(pct)) return 100;
  return Math.max(25, Math.min(100, Math.round(pct)));
}

export function getMediaAlignmentMargins(align: MediaAlign): {
  marginLeft: string;
  marginRight: string;
  textAlign: MediaAlign;
} {
  if (align === 'left') {
    return { marginLeft: '0px', marginRight: 'auto', textAlign: 'left' };
  }
  if (align === 'right') {
    return { marginLeft: 'auto', marginRight: '0px', textAlign: 'right' };
  }
  return { marginLeft: 'auto', marginRight: 'auto', textAlign: 'center' };
}

export type MediaResizeHandle =
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export function resolveMediaResizeWidthPct(params: {
  edge: MediaResizeHandle;
  align: MediaAlign;
  startWidthPx: number;
  deltaX: number;
  containerWidth: number;
}): number {
  const { edge, align, startWidthPx, deltaX, containerWidth } = params;
  const safeContainer = Math.max(120, containerWidth);
  const normalizedEdge: 'left' | 'right' =
    edge === 'left' || edge === 'top-left' || edge === 'bottom-left' ? 'left' : 'right';
  let nextPx = startWidthPx;

  if (normalizedEdge === 'right') {
    if (align === 'center') {
      nextPx = startWidthPx + deltaX * 2;
    } else if (align === 'left') {
      nextPx = startWidthPx + deltaX;
    } else {
      nextPx = startWidthPx - deltaX;
    }
  } else {
    if (align === 'center') {
      nextPx = startWidthPx - deltaX * 2;
    } else if (align === 'right') {
      nextPx = startWidthPx - deltaX;
    } else {
      nextPx = startWidthPx + deltaX;
    }
  }

  const boundedPx = Math.max(80, nextPx);
  return clampMediaWidthPct((boundedPx / safeContainer) * 100);
}

export function resolveCenteredToolbarLeft(
  centerX: number,
  areaWidth: number,
  gutterLeft = 48,
  halfBarWidth = 148
): number {
  const usableWidth = Math.max(240, areaWidth);
  const minLeft = Math.min(usableWidth / 2, gutterLeft + halfBarWidth);
  const maxLeft = Math.max(minLeft, usableWidth - halfBarWidth);
  return Math.max(minLeft, Math.min(maxLeft, centerX));
}

export function resolveMediaDropZone(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
  allowSideMerge: boolean
): 'before' | 'after' | 'left' | 'right' {
  if (allowSideMerge && rect.width > 0) {
    const relX = (clientX - rect.left) / rect.width;
    if (relX <= 0.28) return 'left';
    if (relX >= 0.72) return 'right';
  }
  return clientY < rect.top + rect.height / 2 ? 'before' : 'after';
}

export interface RowColumnGeometry {
  left: number;
  right: number;
  top: number;
  bottom: number;
  items: Array<{ top: number; bottom: number }>;
}

export type RowDropPlacement =
  | { kind: 'row-outer'; zone: 'before' | 'after' }
  | { kind: 'col-insert'; colIndex: number; side: 'left' | 'right' }
  | { kind: 'col-stack'; colIndex: number; itemIndex: number; zone: 'before' | 'after' };

export function resolveRowDropPlacement(params: {
  rowRect: { top: number; bottom: number; left: number; right: number };
  cols: RowColumnGeometry[];
  clientX: number;
  clientY: number;
  canInsertColumn: boolean;
}): RowDropPlacement {
  const { rowRect, cols, clientX, clientY, canInsertColumn } = params;
  if (cols.length === 0) {
    return {
      kind: 'row-outer',
      zone: clientY < (rowRect.top + rowRect.bottom) / 2 ? 'before' : 'after',
    };
  }
  if (clientY <= rowRect.top + 10) {
    return { kind: 'row-outer', zone: 'before' };
  }
  if (clientY >= rowRect.bottom - 10) {
    return { kind: 'row-outer', zone: 'after' };
  }

  let bestColIdx = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  cols.forEach((c, idx) => {
    const dist =
      clientX < c.left ? c.left - clientX : clientX > c.right ? clientX - c.right : 0;
    if (dist < bestDist) {
      bestDist = dist;
      bestColIdx = idx;
    }
  });

  const col = cols[bestColIdx];
  const colW = Math.max(40, col.right - col.left);
  const relX = (clientX - col.left) / colW;

  if (canInsertColumn) {
    if (clientX < col.left || relX <= 0.26) {
      return { kind: 'col-insert', colIndex: bestColIdx, side: 'left' };
    }
    if (clientX > col.right || relX >= 0.74) {
      return { kind: 'col-insert', colIndex: bestColIdx, side: 'right' };
    }
  }

  if (col.items.length === 0) {
    return { kind: 'col-stack', colIndex: bestColIdx, itemIndex: 0, zone: 'after' };
  }

  let bestItemIdx = 0;
  let bestYDist = Number.POSITIVE_INFINITY;
  col.items.forEach((it, idx) => {
    const dist =
      clientY < it.top ? it.top - clientY : clientY > it.bottom ? clientY - it.bottom : 0;
    if (dist < bestYDist) {
      bestYDist = dist;
      bestItemIdx = idx;
    }
  });
  const targetIt = col.items[bestItemIdx];
  const midY = (targetIt.top + targetIt.bottom) / 2;
  return {
    kind: 'col-stack',
    colIndex: bestColIdx,
    itemIndex: bestItemIdx,
    zone: clientY < midY ? 'before' : 'after',
  };
}

/**
 * Progressive Ctrl+A selection logic:
 * 1st Ctrl+A selects only the current code block or active block;
 * 2nd Ctrl+A (when current block is already selected) selects the entire document.
 */
export function resolveCtrlASelectionStage(params: {
  isInsideBlock: boolean;
  currentSelectedLen: number;
  blockTextLen: number;
}): 'block' | 'document' {
  if (
    params.isInsideBlock &&
    params.blockTextLen > 0 &&
    params.currentSelectedLen < params.blockTextLen
  ) {
    return 'block';
  }
  return 'document';
}

export interface BlockRectLike {
  top: number;
  bottom: number;
}

/**
 * Resolves the insertion index and hairline Y position when the pointer is in
 * the vertical gap between two blocks (or below the last block).
 * Returns null when clientY lies strictly inside a block.
 */
export function resolveInterBlockGapIndex(
  rects: BlockRectLike[],
  clientY: number,
  tolerance = 3
): { insertIndex: number; lineY: number } | null {
  if (rects.length === 0) {
    return { insertIndex: 0, lineY: clientY };
  }
  if (clientY <= rects[0].top + tolerance) {
    return { insertIndex: 0, lineY: rects[0].top - 4 };
  }
  for (let i = 0; i < rects.length - 1; i++) {
    const curr = rects[i];
    const next = rects[i + 1];
    if (clientY >= curr.bottom - tolerance && clientY <= next.top + tolerance) {
      return {
        insertIndex: i + 1,
        lineY: (curr.bottom + next.top) / 2,
      };
    }
  }
  const last = rects[rects.length - 1];
  if (clientY >= last.bottom - tolerance) {
    return { insertIndex: rects.length, lineY: last.bottom + 6 };
  }
  return null;
}

export interface EditorHistorySnapshot {
  html: string;
  blockIndex: number;
  caretOffset: number;
}

export interface EditorHistoryState {
  entries: EditorHistorySnapshot[];
  index: number;
}

export function createEditorHistory(initialHtml: string): EditorHistoryState {
  return {
    entries: [{ html: initialHtml, blockIndex: 0, caretOffset: 0 }],
    index: 0,
  };
}

export function pushEditorHistory(
  state: EditorHistoryState,
  next: EditorHistorySnapshot,
  maxEntries = 100
): EditorHistoryState {
  const current = state.entries[state.index];
  if (current && current.html === next.html) {
    return state;
  }
  const truncated = state.entries.slice(0, state.index + 1);
  truncated.push(next);
  if (truncated.length > maxEntries) {
    const overflow = truncated.length - maxEntries;
    const trimmed = truncated.slice(overflow);
    return { entries: trimmed, index: trimmed.length - 1 };
  }
  return { entries: truncated, index: truncated.length - 1 };
}

export function undoEditorHistory(state: EditorHistoryState): {
  state: EditorHistoryState;
  snapshot: EditorHistorySnapshot | null;
} {
  if (state.index <= 0) {
    return { state, snapshot: null };
  }
  const nextIndex = state.index - 1;
  return {
    state: { entries: state.entries, index: nextIndex },
    snapshot: state.entries[nextIndex] || null,
  };
}

export function redoEditorHistory(state: EditorHistoryState): {
  state: EditorHistoryState;
  snapshot: EditorHistorySnapshot | null;
} {
  if (state.index >= state.entries.length - 1) {
    return { state, snapshot: null };
  }
  const nextIndex = state.index + 1;
  return {
    state: { entries: state.entries, index: nextIndex },
    snapshot: state.entries[nextIndex] || null,
  };
}

/**
 * Unwraps accidental outer <p> or <div> wrappers left inside <li> by browser execCommand,
 * preserving inline formatting (<strong>, <span>, <a>, etc.) when converting list items to blocks.
 */
export function unwrapListItemInnerHtml(rawHtml: string): string {
  const cleaned = (rawHtml || '').replace(/\u200B/g, '').trim();
  const singleParagraphMatch = cleaned.match(/^<(p|div)\b[^>]*>([\s\S]*)<\/\1>$/i);
  if (singleParagraphMatch) {
    const inner = singleParagraphMatch[2].trim();
    return inner || '<br/>';
  }
  return cleaned || '<br/>';
}

export function contentToWysiwygHtml(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return '<p><br/></p>';
  }
  if (isRichHtmlContent(trimmed)) {
    return sanitizeRichHtml(trimmed);
  }

  const blocks = parseStructuredMarkdown(trimmed);
  const htmlParts: string[] = [];

  for (const b of blocks) {
    if (b.type === 'h1') {
      htmlParts.push(`<h1>${inlineMarkdownToHtml(b.text || '')}</h1>`);
    } else if (b.type === 'h2') {
      htmlParts.push(`<h2>${inlineMarkdownToHtml(b.text || '')}</h2>`);
    } else if (b.type === 'h3') {
      htmlParts.push(`<h3>${inlineMarkdownToHtml(b.text || '')}</h3>`);
    } else if (b.type === 'quote') {
      htmlParts.push(`<blockquote>${inlineMarkdownToHtml(b.text || '')}</blockquote>`);
    } else if (b.type === 'callout') {
      htmlParts.push(
        `<div class="feishu-callout" data-block="callout">💡 ${inlineMarkdownToHtml(b.text || '')}</div>`
      );
    } else if (b.type === 'code') {
      const langLabel = escapeHtmlText(normalizeCodeLanguage(b.lang));
      htmlParts.push(
        `<pre class="feishu-codeblock" data-block="code" data-lang="${langLabel}" data-wrap="true"><code>${escapeHtmlText(b.text || '')}</code></pre>`
      );
    } else if (b.type === 'img' && b.src) {
      htmlParts.push(
        `<figure class="feishu-image" data-block="image" data-align="center" style="width: 100%; margin-left: auto; margin-right: auto;"><img src="${escapeHtmlText(b.src)}" alt="${escapeHtmlText(b.alt || '')}" />${
          b.alt ? `<figcaption>${escapeHtmlText(b.alt)}</figcaption>` : ''
        }</figure>`
      );
    } else if (b.type === 'video' && b.src) {
      const isDirectVideo = /\.(mp4|webm|ogg)(\?|$)/i.test(b.src) || b.src.startsWith('/uploads/');
      if (isDirectVideo) {
        htmlParts.push(
          `<div class="feishu-video" data-block="video" data-align="center" style="width: 100%; margin-left: auto; margin-right: auto;"><video src="${escapeHtmlText(b.src)}" controls preload="metadata"></video><p>${escapeHtmlText(b.label || '视频文件')}</p></div>`
        );
      } else {
        htmlParts.push(
          `<div class="feishu-video" data-block="video" data-align="center" style="width: 100%; margin-left: auto; margin-right: auto;"><a href="${escapeHtmlText(b.src)}" target="_blank" rel="noopener noreferrer">🎬 观看视频：${escapeHtmlText(b.label || b.src)} ↗</a></div>`
        );
      }
    } else if (b.type === 'button' && b.href) {
      htmlParts.push(
        `<p><a href="${escapeHtmlText(b.href)}" target="_blank" rel="noopener noreferrer" class="feishu-inline-btn">${escapeHtmlText(b.label || b.href)} ↗</a></p>`
      );
    } else if (b.type === 'ul' && b.items) {
      htmlParts.push(
        `<ul>${b.items.map((it) => `<li>${inlineMarkdownToHtml(it)}</li>`).join('')}</ul>`
      );
    } else if (b.type === 'ol' && b.items) {
      htmlParts.push(
        `<ol>${b.items.map((it) => `<li>${inlineMarkdownToHtml(it)}</li>`).join('')}</ol>`
      );
    } else if (b.type === 'hr') {
      // Skip horizontal rules per user preference (no horizontal line clutter)
      continue;
    } else if (b.text) {
      htmlParts.push(`<p>${inlineMarkdownToHtml(b.text)}</p>`);
    }
  }

  return htmlParts.join('\n') || '<p></p>';
}

export function formatDateLabel(isoDate: string): string {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPlatformLabel(platform: string): string {
  if (platform === 'bilibili') return 'B站';
  if (platform === 'youtube') return 'YouTube';
  return '外部视频';
}

export function resolveFriendIconUrl(avatarUrl?: string): string {
  const trimmed = (avatarUrl || '').trim();
  if (!trimmed || trimmed.startsWith('/covers/')) {
    return '';
  }
  return trimmed;
}

export function getFriendMonogram(name?: string): string {
  const trimmed = (name || '').trim();
  return trimmed ? trimmed.slice(0, 2).toUpperCase() : '友';
}

export const DEFAULT_PROJECT_RELATED_ARTICLES = {
  visible: true,
  title: '相关文章与教程',
  description: '操作指引与分镜实操已统一归档在「文章 · 教程」分类下。',
  linkLabel: '查看文章教程',
  url: '/articles?category=%E6%95%99%E7%A8%8B',
};

export const DEFAULT_PROJECT_SHOWCASE_NOTE = '本项目在本站仅展示介绍与官方入口，不提供文件下载。';

export interface SiteAppearanceConfig {
  defaultTheme: 'light' | 'dark';
  backgroundUrl: string;
  backgroundOpacity: number;
  panelOpacity: number;
  panelBlurPx: number;
  motionEnhanced: boolean;
  clickParticlesEnabled: boolean;
}

export const DEFAULT_SITE_APPEARANCE: SiteAppearanceConfig = {
  defaultTheme: 'light',
  backgroundUrl: '',
  backgroundOpacity: 80,
  panelOpacity: 50,
  panelBlurPx: 3,
  motionEnhanced: true,
  clickParticlesEnabled: true,
};

export function sanitizeAppearanceBackgroundUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizeAppearanceSettings(
  raw?: Partial<SiteAppearanceConfig> | null
): SiteAppearanceConfig {
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  return {
    defaultTheme: raw?.defaultTheme === 'dark' ? 'dark' : DEFAULT_SITE_APPEARANCE.defaultTheme,
    backgroundUrl: sanitizeAppearanceBackgroundUrl(raw?.backgroundUrl),
    backgroundOpacity: clamp(
      raw?.backgroundOpacity,
      0,
      100,
      DEFAULT_SITE_APPEARANCE.backgroundOpacity
    ),
    panelOpacity: clamp(raw?.panelOpacity, 0, 100, DEFAULT_SITE_APPEARANCE.panelOpacity),
    panelBlurPx: clamp(raw?.panelBlurPx, 0, 24, DEFAULT_SITE_APPEARANCE.panelBlurPx),
    motionEnhanced:
      raw?.motionEnhanced !== undefined
        ? Boolean(raw.motionEnhanced)
        : DEFAULT_SITE_APPEARANCE.motionEnhanced,
    clickParticlesEnabled:
      raw?.clickParticlesEnabled !== undefined
        ? Boolean(raw.clickParticlesEnabled)
        : DEFAULT_SITE_APPEARANCE.clickParticlesEnabled,
  };
}

/**
 * Converts admin "面板透明" (0% = solid panel, 100% = zero panel fill) into CSS color alpha.
 * When no custom background is active, foreground panels stay 100% solid.
 */
export function resolvePanelSurfaceAlpha(
  panelTransparencyPct: number,
  hasBackground: boolean
): number {
  if (!hasBackground) return 1;
  const clamped = Math.max(0, Math.min(100, Number.isFinite(panelTransparencyPct) ? panelTransparencyPct : 50));
  return Number(((100 - clamped) / 100).toFixed(3));
}

export type ScrollWalkerState =
  | 'idle'
  | 'resting'
  | 'hovering'
  | 'walking'
  | 'dragging'
  | 'poked'
  | 'arrived';

export type ScrollWalkerExpression =
  | 'normal'
  | 'happy'
  | 'surprised'
  | 'relaxed'
  | 'excited';

export type ScrollWalkerIdleVariant = 'stand' | 'look' | 'yawn' | 'note';

export interface ScrollWalkerPose {
  pct: number;
  state: ScrollWalkerState;
  facing: 1 | -1;
  expression: ScrollWalkerExpression;
  legSwingDeg: number;
  armSwingDeg: number;
  bobY: number;
  leanDeg: number;
  scarfWaveDeg: number;
  scaleX: number;
  scaleY: number;
  badgeSymbol: '' | '★' | '♡' | '♪' | '✦' | 'zZ';
}

/**
 * Computes the anime character's state, expression, orientation, and stride pose
 * from scroll progress, travel distance, autonomous idle variant, and pointer interaction.
 */
export function resolveScrollWalkerPose(params: {
  progress: number;
  isScrolling?: boolean;
  travelDistancePx?: number;
  direction?: 1 | -1;
  interaction?: 'none' | 'hover' | 'drag' | 'poke';
  idleVariant?: ScrollWalkerIdleVariant;
  dragVelocity?: number;
}): ScrollWalkerPose {
  const safeProgress = Number.isFinite(params.progress)
    ? Math.max(0, Math.min(1, params.progress))
    : 0;
  const pct = Math.round(safeProgress * 100);
  const arrived = pct >= 99;
  const facing: 1 | -1 = params.direction === -1 ? -1 : 1;
  const dist = Number.isFinite(params.travelDistancePx) ? Number(params.travelDistancePx) : 0;
  const phase = dist * 0.085;
  const interaction = params.interaction || 'none';
  const idleVariant = params.idleVariant || 'stand';

  // 1. Active left-button drag scrubbing: lifted mid-air flight / dangling feet pose
  if (interaction === 'drag') {
    const dragVel = Number.isFinite(params.dragVelocity) ? Number(params.dragVelocity) : 0;
    const kick = Math.sin(dist * 0.16);
    const localTilt = Math.max(-16, Math.min(16, Math.abs(dragVel) * 0.45 + 6));
    return {
      pct,
      state: 'dragging',
      facing,
      expression: 'surprised',
      legSwingDeg: Number((kick * 32).toFixed(1)),
      armSwingDeg: -46,
      bobY: -3.2,
      leanDeg: Number(localTilt.toFixed(1)),
      scarfWaveDeg: -26,
      scaleX: 0.96,
      scaleY: 1.06,
      badgeSymbol: '✦',
    };
  }

  // 2. Clicked / poked bounce reaction
  if (interaction === 'poke') {
    return {
      pct,
      state: 'poked',
      facing,
      expression: 'happy',
      legSwingDeg: 10,
      armSwingDeg: -42,
      bobY: -4.6,
      leanDeg: -4,
      scarfWaveDeg: -14,
      scaleX: 1.08,
      scaleY: 0.94,
      badgeSymbol: '♡',
    };
  }

  // 3. Active page scrolling: directional walk stride
  if (params.isScrolling) {
    const stride = Math.sin(phase);
    return {
      pct,
      state: 'walking',
      facing,
      expression: 'normal',
      legSwingDeg: Number((stride * 28).toFixed(1)),
      armSwingDeg: Number((-stride * 24).toFixed(1)),
      bobY: Number((-Math.abs(Math.cos(phase)) * 2.4).toFixed(2)),
      leanDeg: 5,
      scarfWaveDeg: Number((-10 + Math.cos(phase * 1.3) * 8).toFixed(1)),
      scaleX: 1,
      scaleY: 1,
      badgeSymbol: '',
    };
  }

  // 4. Hovering over track or mascot: friendly wave & heart
  if (interaction === 'hover') {
    return {
      pct,
      state: 'hovering',
      facing,
      expression: 'happy',
      legSwingDeg: 0,
      armSwingDeg: -38,
      bobY: -1,
      leanDeg: 0,
      scarfWaveDeg: -8,
      scaleX: 1.03,
      scaleY: 1.03,
      badgeSymbol: '♡',
    };
  }

  // 5. Reached bottom of page / article
  if (arrived) {
    return {
      pct,
      state: 'arrived',
      facing: 1,
      expression: 'excited',
      legSwingDeg: 0,
      armSwingDeg: -34,
      bobY: -0.8,
      leanDeg: 0,
      scarfWaveDeg: -8,
      scaleX: 1.02,
      scaleY: 1.02,
      badgeSymbol: '★',
    };
  }

  // 6. Autonomous resting state while idle
  if (idleVariant !== 'stand') {
    return {
      pct,
      state: 'resting',
      facing,
      expression: idleVariant === 'yawn' ? 'relaxed' : 'happy',
      legSwingDeg: 0,
      armSwingDeg: idleVariant === 'note' ? -18 : -6,
      bobY: -0.6,
      leanDeg: idleVariant === 'look' ? -3 : 0,
      scarfWaveDeg: -4,
      scaleX: 1.01,
      scaleY: 0.98,
      badgeSymbol: idleVariant === 'note' ? '♪' : idleVariant === 'yawn' ? 'zZ' : '✦',
    };
  }

  // 7. Default standing idle
  return {
    pct,
    state: 'idle',
    facing,
    expression: 'normal',
    legSwingDeg: 0,
    armSwingDeg: 0,
    bobY: 0,
    leanDeg: 0,
    scarfWaveDeg: 0,
    scaleX: 1,
    scaleY: 1,
    badgeSymbol: '',
  };
}

/**
 * Maps a pointer clientX coordinate inside the scroll progress runway into a normalized [0, 1] progress ratio.
 */
export function resolveTrackProgressFromPointer(params: {
  clientX: number;
  trackLeft: number;
  trackWidth: number;
  padLeftPx?: number;
  padRightPx?: number;
}): number {
  const padL = params.padLeftPx ?? 22;
  const padR = params.padRightPx ?? 26;
  const usableWidth = params.trackWidth - padL - padR;
  if (!Number.isFinite(usableWidth) || usableWidth <= 0) {
    return 0;
  }
  const raw = (params.clientX - (params.trackLeft + padL)) / usableWidth;
  if (!Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(1, raw));
}

export interface TrackChapterMarker {
  progress: number;
  label: string;
}

/**
 * Finds the active or nearest section/chapter heading corresponding to a given scroll progress.
 */
export function resolveActiveChapterLabel(
  chapters: TrackChapterMarker[],
  progress: number
): string {
  if (!chapters.length) return '';
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  let matched = '';
  for (const ch of chapters) {
    if (ch.progress <= clamped + 0.03) {
      matched = ch.label;
    } else {
      break;
    }
  }
  return matched;
}

export function detectMediaMagicHeader(
  bytes: Uint8Array,
  declaredMime = ''
): { ext: string; mime: string } | null {
  if (!bytes || bytes.length < 8) return null;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { ext: '.png', mime: 'image/png' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return { ext: '.gif', mime: 'image/gif' };
  }
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return { ext: '.bmp', mime: 'image/bmp' };
  }
  const ascii = (start: number, end: number) =>
    String.fromCharCode(...Array.from(bytes.slice(start, end)));

  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    return { ext: '.webp', mime: 'image/webp' };
  }
  if (bytes.length >= 12 && ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (brand === 'avif' || brand === 'avis') {
      return { ext: '.avif', mime: 'image/avif' };
    }
    return { ext: '.mp4', mime: 'video/mp4' };
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { ext: '.webm', mime: 'video/webm' };
  }
  if (declaredMime === 'image/svg+xml') {
    const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes).toLowerCase();
    if (text.includes('<svg') && !text.includes('<script') && !text.includes('onload=')) {
      return { ext: '.svg', mime: 'image/svg+xml' };
    }
  }
  return null;
}

export function isSameRowColumnNoOpDrop(params: {
  sourceColIndex: number;
  sourceColItemCount: number;
  targetColIndex: number;
  side: 'left' | 'right';
}): boolean {
  const { sourceColIndex, sourceColItemCount, targetColIndex, side } = params;
  if (sourceColIndex < 0 || sourceColItemCount > 1) return false;
  if (targetColIndex === sourceColIndex) return true;
  if (targetColIndex === sourceColIndex - 1 && side === 'right') return true;
  if (targetColIndex === sourceColIndex + 1 && side === 'left') return true;
  return false;
}

export type MediaDragIndicator =
  | { kind: 'vertical'; top: number; left: number; height: number }
  | { kind: 'horizontal'; top: number; left: number; width: number };

export function resolveHorizontalGapLineY(params: {
  blockTop: number;
  blockBottom: number;
  prevBlockBottom?: number;
  nextBlockTop?: number;
  zone: 'before' | 'after';
  edgeOffset?: number;
}): number {
  const edgeOffset = params.edgeOffset ?? 6;
  if (params.zone === 'before') {
    return typeof params.prevBlockBottom === 'number'
      ? (params.prevBlockBottom + params.blockTop) / 2
      : params.blockTop - edgeOffset;
  }
  return typeof params.nextBlockTop === 'number'
    ? (params.blockBottom + params.nextBlockTop) / 2
    : params.blockBottom + edgeOffset;
}

export function resolveColumnSplitIndicator(params: {
  areaRect: { left: number; top: number };
  editorRect: { left: number; width: number };
  rowRect: { top: number; bottom: number; height: number };
  cols: Array<{ left: number; right: number }>;
  targetColIndex: number;
  side: 'left' | 'right';
}): MediaDragIndicator {
  const { areaRect, editorRect, rowRect, cols, targetColIndex, side } = params;
  const col = cols[targetColIndex];
  const docLeft = editorRect.left - areaRect.left;
  const docRight = docLeft + editorRect.width;

  let clientX: number;
  if (side === 'left') {
    clientX =
      targetColIndex > 0
        ? (cols[targetColIndex - 1].right + col.left) / 2
        : col.left - 6;
  } else {
    clientX =
      targetColIndex < cols.length - 1
        ? (col.right + cols[targetColIndex + 1].left) / 2
        : col.right + 6;
  }

  const relLeft = Math.max(docLeft, Math.min(docRight - 2, clientX - areaRect.left));
  return {
    kind: 'vertical',
    top: rowRect.top - areaRect.top,
    left: Number(relLeft.toFixed(1)),
    height: Math.max(24, Math.round(rowRect.height)),
  };
}

export function chunkMediaRowSizes(totalCount: number, maxCols = 4): number[] {
  if (!Number.isFinite(totalCount) || totalCount <= 0) return [];
  const cap = Math.max(2, Math.min(4, Math.round(maxCols)));
  const chunks: number[] = [];
  let remaining = Math.floor(totalCount);
  while (remaining > 0) {
    if (remaining <= cap) {
      chunks.push(remaining);
      break;
    }
    // Avoid an awkward orphan single item when 5 items are split (prefer 3 + 2 over 4 + 1)
    if (remaining === cap + 1) {
      const first = Math.ceil(remaining / 2);
      chunks.push(first);
      remaining -= first;
    } else {
      chunks.push(cap);
      remaining -= cap;
    }
  }
  return chunks;
}

export interface RectBoxLike {
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export function resolveSelectionBubblePosition(params: {
  rangeRect: RectBoxLike;
  clientRects?: RectBoxLike[];
  blockRect?: RectBoxLike | null;
  areaTop: number;
}): { top: number; flipBelow: boolean } | null {
  const validRects = (params.clientRects || []).filter((r) => r.width > 0 || r.height > 0);
  let target: RectBoxLike | null =
    params.rangeRect.width > 0 || params.rangeRect.height > 0 ? params.rangeRect : null;

  if (!target && validRects.length > 0) {
    const top = Math.min(...validRects.map((r) => r.top));
    const bottom = Math.max(...validRects.map((r) => r.bottom));
    target = {
      top,
      bottom,
      width: Math.max(...validRects.map((r) => r.width)),
      height: Math.max(1, bottom - top),
    };
  }

  if (
    !target &&
    params.blockRect &&
    (params.blockRect.width > 0 || params.blockRect.height > 0)
  ) {
    target = params.blockRect;
  }

  if (!target) return null;

  const relTop = target.top - params.areaTop;
  const flipBelow = target.top < 150;
  const top = flipBelow
    ? Math.max(8, target.bottom - params.areaTop + 8)
    : relTop - 48;

  return { top, flipBelow };
}


