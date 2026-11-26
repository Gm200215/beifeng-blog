import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownUp,
  Bold,
  Check,
  ChevronDown,
  Code2,
  Columns2,
  Copy,
  ExternalLink,
  FileText,
  Folder,
  FolderGit2,
  GripVertical,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  MessageSquareText,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Quote,
  RefreshCw,
  Search,
  Trash2,
  Type,
  Underline,
  Unlink,
  Video,
  WrapText,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { normalizeImportedEditorHtml } from '../../lib/editorClipboard';
import { ArticleTrashDialog } from './ArticleTrashDialog';
import { resolveCoverUrl } from '../../lib/animeAssets';
import {
  buildLineNumbersText,
  CODE_LANGUAGES,
  normalizeCodeLanguage,
  normalizePastedCodeText,
  tokenizeCodeLines,
  type CodeTokenType,
} from '../../lib/codeUtils';
import {
  chunkMediaRowSizes,
  clampMediaWidthPct,
  cleanEditorHtmlForHistory,
  contentToWysiwygHtml,
  convertInlineMarkdownTokens,
  createEditorHistory,
  DEFAULT_PROJECT_RELATED_ARTICLES,
  DEFAULT_PROJECT_SHOWCASE_NOTE,
  getBlockGutterIndicator,
  getMediaAlignmentMargins,
  isSameRowColumnNoOpDrop,
  parseLiveMarkdownBlockShortcut,
  pushEditorHistory,
  redoEditorHistory,
  resolveCenteredToolbarLeft,
  resolveColumnSplitIndicator,
  resolveCtrlASelectionStage,
  resolveHorizontalGapLineY,
  resolveInterBlockGapIndex,
  resolveMediaDropZone,
  resolveMediaResizeWidthPct,
  resolveRowDropPlacement,
  resolveSelectionBubblePosition,
  sanitizeMarkdownHref,
  sanitizeRichHtml,
  undoEditorHistory,
  unwrapListItemInnerHtml,
  type EditorHistorySnapshot,
  type EditorHistoryState,
  type MediaAlign,
  type MediaDragIndicator,
  type MediaResizeHandle,
  type RowColumnGeometry,
} from '../../lib/contentUtils';
import { validateExternalUrl } from '../../lib/validation';
import type {
  ArticleItem,
  ContentStatus,
  MediaItem,
  ProjectItem,
  ProjectRelatedArticles,
  ProjectStatus,
} from '../../lib/types';

const STATUS_DOT: Record<ContentStatus, { label: string; dot: string }> = {
  published: { label: '已发布', dot: 'bg-emerald-500' },
  draft: { label: '草稿', dot: 'bg-amber-500' },
  pending: { label: '待审', dot: 'bg-sky-500' },
  trash: { label: '回收站', dot: 'bg-red-500' },
};

const TEXT_COLORS = [
  { label: '墨黑', value: '#171615' },
  { label: '橘红', value: '#e85a34' },
  { label: '琥珀', value: '#d97706' },
  { label: '翠绿', value: '#059669' },
  { label: '蔚蓝', value: '#2563eb' },
  { label: '紫罗兰', value: '#7c3aed' },
  { label: '玫红', value: '#e11d48' },
  { label: '暖灰', value: '#6b7280' },
];

const BG_HIGHLIGHTS = [
  { label: '无', value: 'transparent' },
  { label: '橘', value: '#fde6de' },
  { label: '黄', value: '#fef3c7' },
  { label: '绿', value: '#d1fae5' },
  { label: '蓝', value: '#dbeafe' },
  { label: '紫', value: '#ede9fe' },
];

const FONT_SIZE_PRESETS = [12, 14, 16, 18, 20, 24, 28, 36];

async function uploadMediaAsset(file: File, onRefresh: () => void): Promise<string> {
  const res = await api.uploadMediaFile(file);
  onRefresh();
  return res.item.url;
}

function placeCaretAtEnd(el: HTMLElement) {
  el.focus();
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  if (sel) {
    sel.removeAllRanges();
    sel.addRange(range);
  }
}

const iconBtnCls =
  'inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink)] cursor-pointer shrink-0';

interface WysiwygPaperCanvasProps {
  docKey: string;
  initialContent: string;
  onChangeHtml: (html: string) => void;
  onRefreshMedia: () => void;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
  onNavigate?: (path: string) => void;
  docHeaderSlot: React.ReactNode;
  topLeftSlot: React.ReactNode;
  topRightSlot: React.ReactNode;
  sidebarCollapsed?: boolean;
}

function WysiwygPaperCanvas({
  docKey,
  initialContent,
  onChangeHtml,
  onRefreshMedia,
  onToast,
  onError,
  onNavigate,
  docHeaderSlot,
  topLeftSlot,
  topRightSlot,
  sidebarCollapsed = false,
}: WysiwygPaperCanvasProps) {
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const docAreaRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const activeBlockRef = useRef<HTMLElement | null>(null);
  const draggedBlockRef = useRef<HTMLElement | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const suppressNextKeyUpBubbleRef = useRef(false);
  const activeFontSpanRef = useRef<HTMLSpanElement | null>(null);
  const historyRef = useRef<EditorHistoryState>(createEditorHistory(''));
  const typingHistoryTimerRef = useRef<number | null>(null);
  const isPointerSelectingRef = useRef(false);
  const updateSelectionRef = useRef<() => void>(() => {});
  const bubbleSubMenuRef = useRef<null | 'size' | 'color' | 'link'>(null);

  // 1. Floating Selection Bubble state (fixed horizontally left-aligned over text column)
  const [bubblePos, setBubblePos] = useState<{ top: number; flipBelow?: boolean } | null>(
    null
  );
  const [bubbleSubMenu, setBubbleSubMenu] = useState<null | 'size' | 'color' | 'link'>(
    null
  );
  bubbleSubMenuRef.current = bubbleSubMenu;
  const [fontSizePx, setFontSizePx] = useState<number>(16);
  const [activeBlockTag, setActiveBlockTag] = useState<
    'P' | 'H1' | 'H2' | 'H3' | 'OL' | 'UL' | 'BLOCKQUOTE' | 'CALLOUT' | 'CODE'
  >('P');

  // 2. Feishu Left-Gutter Handle / "+" Button state
  const [gutterState, setGutterState] = useState<{
    top: number;
    isEmptyLine: boolean;
    mode: 'plus' | 'handle';
    badge: string;
    openUpward: boolean;
  }>({
    top: 4,
    isEmptyLine: false,
    mode: 'handle',
    badge: 'T',
    openUpward: false,
  });
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [plusSubPanel, setPlusSubPanel] = useState<
    null | 'link' | 'video' | 'color' | 'size'
  >(null);

  // Drag-to-reorder & Inter-block double-click hairline indicator
  const [dropIndicator, setDropIndicator] = useState<{ top: number } | null>(null);
  const [gapHoverTop, setGapHoverTop] = useState<number | null>(null);

  // 3. Interactive Code Block Overlays + Header State (collapse, lang, wrap, copy, resize, syntax colors)
  const [activeCodeBlockEl, setActiveCodeBlockEl] = useState<HTMLElement | null>(null);
  const gutterTrackMapRef = useRef<WeakMap<HTMLElement, HTMLDivElement>>(new WeakMap());
  const codeSyncRafRef = useRef<number | null>(null);
  const [codeBlockLayouts, setCodeBlockLayouts] = useState<
    Array<{
      el: HTMLElement;
      top: number;
      left: number;
      width: number;
      height: number;
      lineHeight: number;
      lineTops: number[];
      lang: string;
      wrap: boolean;
      collapsed: boolean;
      lineCount: number;
    }>
  >([]);
  const [langDropdownTargetEl, setLangDropdownTargetEl] = useState<HTMLElement | null>(null);
  const [langSearchQuery, setLangSearchQuery] = useState('');
  const [copiedCodeEl, setCopiedCodeEl] = useState<HTMLElement | null>(null);

  // 4. Clicked/Active Link Preview Bar state
  const [activeLink, setActiveLink] = useState<{
    el: HTMLAnchorElement;
    href: string;
    top: number;
  } | null>(null);

  // Link & Media inputs
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Unified Selected Media (Image / Video / Multi-column Item) resize & positioning state
  const [selectedMedia, setSelectedMedia] = useState<{
    blockEl: HTMLElement;
    itemEl: HTMLElement;
    kind: 'image' | 'video' | 'media-row';
    widthPct: number;
    align: MediaAlign;
    barTop: number;
    barCenterLeft: number;
    boxTop: number;
    boxLeft: number;
    boxWidth: number;
    boxHeight: number;
  } | null>(null);
  const [hoveredMedia, setHoveredMedia] = useState<{
    blockEl: HTMLElement;
    itemEl: HTMLElement;
    boxTop: number;
    boxLeft: number;
    boxWidth: number;
    isImage: boolean;
    src: string;
    caption: string;
  } | null>(null);
  const [dragMediaOverlay, setDragMediaOverlay] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
    zone: 'before' | 'after' | 'left' | 'right';
  } | null>(null);

  type FeishuDropAction =
    | { kind: 'row-outer'; targetRow: HTMLElement; zone: 'before' | 'after' }
    | { kind: 'col-insert'; targetRow: HTMLElement; targetCol: HTMLElement; side: 'left' | 'right' }
    | {
        kind: 'col-stack';
        targetRow: HTMLElement;
        targetCol: HTMLElement;
        targetItem: HTMLElement | null;
        zone: 'before' | 'after';
      }
    | { kind: 'block'; targetBlock: HTMLElement; zone: 'before' | 'after' | 'left' | 'right' }
    | { kind: 'gap'; insertIndex: number };

  const [mediaDragPreview, setMediaDragPreview] = useState<{
    ghost: { x: number; y: number; isImage: boolean; src: string; label: string };
    indicator:
      | { kind: 'vertical'; top: number; left: number; height: number }
      | { kind: 'horizontal'; top: number; left: number; width: number }
      | null;
  } | null>(null);

  const pendingMediaDragRef = useRef<{
    sourceEl: HTMLElement;
    startX: number;
    startY: number;
    started: boolean;
    isImage: boolean;
    src: string;
    label: string;
    dropAction: FeishuDropAction | null;
  } | null>(null);
  const suppressMediaClickRef = useRef(false);

  const [mediaBarSub, setMediaBarSub] = useState<null | 'replace' | 'caption'>(null);
  const [mediaReplaceUrl, setMediaReplaceUrl] = useState('');
  const [mediaCaptionInput, setMediaCaptionInput] = useState('');
  const [lightboxMedia, setLightboxMedia] = useState<{
    kind: 'image' | 'video';
    src: string;
    caption?: string;
  } | null>(null);
  const [isResizingMedia, setIsResizingMedia] = useState(false);
  const resizeStartRef = useRef<{
    edge: MediaResizeHandle;
    startX: number;
    startWidthPx: number;
    containerWidth: number;
    blockEl: HTMLElement;
    itemEl: HTMLElement;
    targetEl: HTMLElement;
    kind: 'image' | 'video' | 'media-row';
    align: MediaAlign;
  } | null>(null);
  const globalKeyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});

  const isTextEditableField = (el: HTMLElement | null): boolean => {
    if (!el) return false;
    if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
    if (el.tagName === 'INPUT') {
      const inputType = ((el as HTMLInputElement).type || 'text').toLowerCase();
      return !['range', 'file', 'checkbox', 'radio', 'button', 'submit', 'reset'].includes(
        inputType
      );
    }
    return false;
  };

  const normalizeEditorMediaBlocks = () => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    // 1. Normalize multi-column rows: ensure every child is a .feishu-media-col
    editorEl.querySelectorAll('.feishu-media-row').forEach((rowNode) => {
      if (!(rowNode instanceof HTMLElement)) return;
      rowNode.setAttribute('contenteditable', 'false');
      rowNode.removeAttribute('draggable');

      const directChildren = Array.from(rowNode.children) as HTMLElement[];
      directChildren.forEach((child) => {
        if (child.classList.contains('feishu-media-col')) {
          child.setAttribute('contenteditable', 'false');
          if (child.children.length === 0) {
            child.remove();
          }
        } else if (
          child.classList.contains('feishu-image') ||
          child.classList.contains('feishu-video') ||
          child.tagName === 'FIGURE'
        ) {
          const col = document.createElement('div');
          col.className = 'feishu-media-col';
          col.setAttribute('contenteditable', 'false');
          child.replaceWith(col);
          col.appendChild(child);
        } else {
          child.remove();
        }
      });

      const cols = Array.from(rowNode.children).filter((c) =>
        c.classList.contains('feishu-media-col')
      ) as HTMLElement[];

      if (cols.length === 0) {
        rowNode.remove();
        return;
      }
      if (cols.length === 1) {
        const items = Array.from(cols[0].children) as HTMLElement[];
        const restored = items.map((item) => {
          item.removeAttribute('data-media-selected');
          item.style.width = item.style.width || '100%';
          item.style.marginLeft = 'auto';
          item.style.marginRight = 'auto';
          return item;
        });
        if (restored.length > 0) {
          rowNode.replaceWith(...restored);
        } else {
          rowNode.remove();
        }
        return;
      }
      rowNode.setAttribute('data-cols', String(Math.min(4, cols.length)));
    });

    // 2. Normalize all single media blocks & inner imgs (disable native browser img drag ghost)
    editorEl.querySelectorAll('.feishu-image, .feishu-video, figure').forEach((node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.classList.contains('feishu-media-row')) return;
      node.setAttribute('contenteditable', 'false');
      node.setAttribute('draggable', 'false');
      if (node.tagName === 'FIGURE' || node.classList.contains('feishu-image')) {
        const innerImg = node.querySelector('img') as HTMLImageElement | null;
        if (innerImg) {
          innerImg.setAttribute('draggable', 'false');
          if (
            !node.closest('.feishu-media-row') &&
            !node.style.width &&
            innerImg.style.width &&
            innerImg.style.width !== '100%'
          ) {
            node.style.width = innerImg.style.width;
            innerImg.style.width = '100%';
          }
        }
      }
    });
  };

  const clearMediaSelection = () => {
    const editorEl = editorRef.current;
    if (editorEl) {
      editorEl.querySelectorAll('[data-media-selected="true"]').forEach((n) => {
        n.removeAttribute('data-media-selected');
      });
    }
    setSelectedMedia(null);
    setMediaBarSub(null);
  };

  const applyCodeSyntaxHighlights = (preElements: HTMLElement[]) => {
    if (typeof window === 'undefined') return;
    const cssObj = (window as unknown as { CSS?: { highlights?: Map<string, unknown> } }).CSS;
    const HighlightCtor = (
      window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }
    ).Highlight;
    if (!cssObj?.highlights || !HighlightCtor) return;

    const buckets: Record<Exclude<CodeTokenType, 'plain'>, Range[]> = {
      comment: [],
      string: [],
      keyword: [],
      number: [],
      key: [],
      tag: [],
      operator: [],
      function: [],
    };

    for (const preEl of preElements) {
      if (preEl.getAttribute('data-collapsed') === 'true') continue;
      const lang = normalizeCodeLanguage(preEl.getAttribute('data-lang') || 'Plain Text');
      if (lang === 'Plain Text') continue;
      const root = (preEl.querySelector('code') as HTMLElement | null) || preEl;

      type LineChunk = {
        node: Text;
        nodeStart: number;
        lineStart: number;
        length: number;
      };
      const linesChunks: LineChunk[][] = [[]];
      const lineTexts: string[] = [''];

      const walker = document.createTreeWalker(
        root,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
      );
      let node = walker.nextNode();
      while (node) {
        if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'BR') {
          linesChunks.push([]);
          lineTexts.push('');
        } else if (node.nodeType === Node.TEXT_NODE) {
          const textNode = node as Text;
          const val = textNode.data;
          let offset = 0;
          const parts = val.split('\n');
          parts.forEach((part, idx) => {
            if (idx > 0) {
              linesChunks.push([]);
              lineTexts.push('');
            }
            if (part.length > 0) {
              const curLineIdx = linesChunks.length - 1;
              const lineStart = lineTexts[curLineIdx].length;
              linesChunks[curLineIdx].push({
                node: textNode,
                nodeStart: offset,
                lineStart,
                length: part.length,
              });
              lineTexts[curLineIdx] += part;
            }
            offset += part.length + 1;
          });
        }
        node = walker.nextNode();
      }

      const tokenized = tokenizeCodeLines(lineTexts.join('\n'), lang);
      const findPoint = (chunks: LineChunk[], charOffset: number) => {
        for (const ch of chunks) {
          if (charOffset >= ch.lineStart && charOffset <= ch.lineStart + ch.length) {
            return { node: ch.node, offset: ch.nodeStart + (charOffset - ch.lineStart) };
          }
        }
        return null;
      };

      tokenized.forEach((tokens, lineIdx) => {
        const chunks = linesChunks[lineIdx];
        if (!chunks || chunks.length === 0) return;
        for (const tok of tokens) {
          if (tok.type === 'plain') continue;
          const startPt = findPoint(chunks, tok.start);
          const endPt = findPoint(chunks, tok.end);
          if (startPt && endPt) {
            try {
              const r = document.createRange();
              r.setStart(startPt.node, startPt.offset);
              r.setEnd(endPt.node, endPt.offset);
              buckets[tok.type].push(r);
            } catch {
              // ignore invalid range edge
            }
          }
        }
      });
    }

    (Object.keys(buckets) as Array<Exclude<CodeTokenType, 'plain'>>).forEach((type) => {
      const ranges = buckets[type];
      const key = `code-${type}`;
      if (ranges.length > 0) {
        cssObj.highlights!.set(key, new HighlightCtor(...ranges));
      } else {
        cssObj.highlights!.delete(key);
      }
    });
  };

  const measureCodeLineTops = (
    preEl: HTMLElement,
    expectedCount: number
  ): { lineTops: number[]; lineHeight: number; actualCount: number } => {
    const preRect = preEl.getBoundingClientRect();
    const cs = getComputedStyle(preEl);
    const padTop = parseFloat(cs.paddingTop) || 42.4;
    const lineH = parseFloat(cs.lineHeight) || 22;
    const root = (preEl.querySelector('code') as HTMLElement | null) || preEl;

    type Chunk = { node: Text; start: number; len: number };
    const lines: Chunk[][] = [[]];
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
    );
    let n = walker.nextNode();
    while (n) {
      if (n.nodeType === Node.ELEMENT_NODE && (n as Element).tagName === 'BR') {
        lines.push([]);
      } else if (n.nodeType === Node.TEXT_NODE) {
        const t = n as Text;
        const parts = t.data.split('\n');
        let pos = 0;
        parts.forEach((p, idx) => {
          if (idx > 0) lines.push([]);
          if (p.length > 0) {
            lines[lines.length - 1].push({ node: t, start: pos, len: p.length });
          }
          pos += p.length + 1;
        });
      }
      n = walker.nextNode();
    }

    // If contenteditable ends with a single trailing empty sentinel <br> on an otherwise empty block, keep 1 line
    if (lines.length === 2 && lines[0].length === 0 && lines[1].length === 0 && root.textContent === '') {
      lines.pop();
    }

    const totalLines = Math.max(1, expectedCount, lines.length);
    const lineTops: number[] = [];
    let cursorY = preEl.clientTop + padTop;

    for (let i = 0; i < totalLines; i++) {
      const chunks = lines[i];
      if (chunks && chunks.length > 0) {
        try {
          const first = chunks[0];
          const last = chunks[chunks.length - 1];
          const r = document.createRange();
          r.setStart(first.node, first.start);
          r.setEnd(last.node, last.start + last.len);
          const rects = r.getClientRects();
          if (rects.length > 0) {
            const firstRect = rects[0];
            const lastRect = rects[rects.length - 1];
            const firstMid = firstRect.top - preRect.top + preEl.scrollTop + firstRect.height / 2;
            const lineBoxTop = firstMid - lineH / 2;
            const visualSpan = Math.max(
              1,
              Math.round((lastRect.bottom - firstRect.top) / lineH)
            );
            lineTops.push(lineBoxTop);
            cursorY = lineBoxTop + visualSpan * lineH;
            continue;
          }
        } catch {
          // fallback to cursorY
        }
      }
      lineTops.push(cursorY);
      cursorY += lineH;
    }

    return { lineTops, lineHeight: lineH, actualCount: totalLines };
  };

  const syncEditorCodeBlocks = () => {
    const editorEl = editorRef.current;
    const docArea = docAreaRef.current;
    if (!editorEl || !docArea) return;
    const areaRect = docArea.getBoundingClientRect();
    const preEls = Array.from(
      editorEl.querySelectorAll('pre.feishu-codeblock, pre')
    ) as HTMLElement[];

    const nextLayouts = preEls.map((preEl) => {
      if (!preEl.classList.contains('feishu-codeblock')) {
        preEl.classList.add('feishu-codeblock');
      }
      preEl.setAttribute('data-block', 'code');
      const lang = normalizeCodeLanguage(preEl.getAttribute('data-lang') || 'Plain Text');
      preEl.setAttribute('data-lang', lang);
      const wrap = preEl.getAttribute('data-wrap') !== 'false';
      preEl.setAttribute('data-wrap', wrap ? 'true' : 'false');
      const collapsed = preEl.getAttribute('data-collapsed') === 'true';
      const heightAttr = Number(preEl.getAttribute('data-height'));
      if (!collapsed && Number.isFinite(heightAttr) && heightAttr >= 84) {
        preEl.style.maxHeight = `${Math.round(heightAttr)}px`;
      } else if (collapsed) {
        preEl.style.maxHeight = '';
      }

      const rawText = preEl.querySelector('code')?.textContent ?? preEl.textContent ?? '';
      const linesAttr = buildLineNumbersText(rawText);
      const textLineCount = linesAttr.split('\n').length;
      if (preEl.getAttribute('data-lines') !== linesAttr) {
        preEl.setAttribute('data-lines', linesAttr);
      }

      const preRect = preEl.getBoundingClientRect();
      const { lineTops, lineHeight, actualCount } = collapsed
        ? { lineTops: [], lineHeight: 22, actualCount: textLineCount }
        : measureCodeLineTops(preEl, textLineCount);

      const trackEl = gutterTrackMapRef.current.get(preEl);
      if (trackEl) {
        trackEl.style.transform = `translate3d(0, ${-preEl.scrollTop}px, 0)`;
      }

      return {
        el: preEl,
        top: Math.max(0, preRect.top - areaRect.top),
        left: Math.max(0, preRect.left - areaRect.left),
        width: preRect.width,
        height: preRect.height,
        lineHeight,
        lineTops,
        lang,
        wrap,
        collapsed,
        lineCount: actualCount,
      };
    });

    setCodeBlockLayouts(nextLayouts);
    applyCodeSyntaxHighlights(preEls);
  };

  const scheduleSyncEditorCodeBlocks = () => {
    if (codeSyncRafRef.current !== null) return;
    codeSyncRafRef.current = window.requestAnimationFrame(() => {
      codeSyncRafRef.current = null;
      syncEditorCodeBlocks();
    });
  };

  // Load initial document HTML & reset Undo/Redo history stack
  useEffect(() => {
    if (typingHistoryTimerRef.current !== null) {
      window.clearTimeout(typingHistoryTimerRef.current);
      typingHistoryTimerRef.current = null;
    }
    const el = editorRef.current;
    if (!el) return;
    const originalHtml = contentToWysiwygHtml(initialContent);
    const importedHtml = normalizeImportedEditorHtml(originalHtml);
    el.innerHTML = importedHtml || originalHtml;
    normalizeEditorMediaBlocks();
    syncEditorCodeBlocks();
    historyRef.current = createEditorHistory(cleanEditorHtmlForHistory(el.innerHTML));
    if (importedHtml) syncHtmlToParent();
    setSelectedMedia(null);
    setHoveredMedia(null);
    setDragMediaOverlay(null);
    setLightboxMedia(null);
    setMediaBarSub(null);
    setBubblePos(null);
    setBubbleSubMenu(null);
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
    setActiveCodeBlockEl(null);
    setLangDropdownTargetEl(null);
    setActiveLink(null);
    setGapHoverTop(null);
    setActiveBlockTag('P');
    activeFontSpanRef.current = null;
  }, [docKey]);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        scheduleSyncEditorCodeBlocks();
      });
      ro.observe(el);
    }
    // Zero-lag synchronous DOM transform sync on <pre> vertical scroll (ZERO React re-renders!)
    const onCapturedPreScroll = (ev: Event) => {
      const target = ev.target as HTMLElement | null;
      if (!target || target.tagName !== 'PRE') return;
      const trackEl = gutterTrackMapRef.current.get(target);
      if (trackEl) {
        trackEl.style.transform = `translate3d(0, ${-target.scrollTop}px, 0)`;
      }
    };
    el.addEventListener('scroll', onCapturedPreScroll, { capture: true, passive: true });
    return () => {
      ro?.disconnect();
      el.removeEventListener('scroll', onCapturedPreScroll, true);
      if (codeSyncRafRef.current !== null) {
        window.cancelAnimationFrame(codeSyncRafRef.current);
        codeSyncRafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (typingHistoryTimerRef.current !== null) {
        window.clearTimeout(typingHistoryTimerRef.current);
      }
    };
  }, []);

  // Global window keyboard bridge so Ctrl+Z / Ctrl+Y and selected-media shortcuts NEVER fail due to focus on non-editable media or body
  useEffect(() => {
    const onWindowKeyDown = (e: KeyboardEvent) => {
      globalKeyHandlerRef.current(e);
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, []);

  // Keep selected media handles & floating toolbar perfectly synced when images finish loading or viewport resizes
  useEffect(() => {
    const blockEl = selectedMedia?.blockEl;
    const itemEl = selectedMedia?.itemEl;
    if (!blockEl || !itemEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const payload = buildMediaSelectionPayload(
        blockEl,
        itemEl,
        selectedMedia.kind,
        selectedMedia.widthPct,
        selectedMedia.align
      );
      if (payload) {
        setSelectedMedia((prev) => {
          if (!prev || prev.blockEl !== blockEl) return prev;
          if (
            Math.abs(prev.boxHeight - payload.boxHeight) < 1 &&
            Math.abs(prev.boxWidth - payload.boxWidth) < 1 &&
            Math.abs(prev.boxTop - payload.boxTop) < 1 &&
            Math.abs(prev.boxLeft - payload.boxLeft) < 1 &&
            Math.abs(prev.barCenterLeft - payload.barCenterLeft) < 1
          ) {
            return prev;
          }
          return payload;
        });
      }
    });
    observer.observe(blockEl);
    if (docAreaRef.current) {
      observer.observe(docAreaRef.current);
    }
    return () => observer.disconnect();
  }, [selectedMedia?.blockEl, selectedMedia?.itemEl, selectedMedia?.kind, selectedMedia?.widthPct, selectedMedia?.align]);

  // Global click-outside dismissal for ALL popovers/dropdowns in the editor
  useEffect(() => {
    const handleGlobalMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('[data-gutter-popover]')) {
        setPlusMenuOpen(false);
        setPlusSubPanel(null);
      }
      if (!target.closest('[data-bubble-popover]')) {
        setBubbleSubMenu(null);
        // Clicking completely outside both editor & bubble closes the selection bar
        if (!target.closest('.feishu-wysiwyg-doc')) {
          setBubblePos(null);
          activeFontSpanRef.current = null;
        }
      }
      if (!target.closest('[data-code-popover]')) {
        setLangDropdownTargetEl(null);
      }
      if (!target.closest('[data-link-preview]') && target.tagName !== 'A') {
        setActiveLink(null);
      }
      if (
        !target.closest('[data-media-toolbar]') &&
        !target.closest('[data-media-hover-bar]') &&
        !target.closest('[data-media-resize-handle]') &&
        !target.closest('[data-media-lightbox]') &&
        !target.closest('.feishu-image, .feishu-video, .feishu-media-row') &&
        target.tagName !== 'IMG'
      ) {
        clearMediaSelection();
      }
    };
    document.addEventListener('mousedown', handleGlobalMouseDown);
    return () => document.removeEventListener('mousedown', handleGlobalMouseDown);
  }, []);

  // Global mouseup + selectionchange bridge so dragging past left/right/bottom edges or triple-clicking an entire paragraph always shows the text toolbar
  useEffect(() => {
    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateSelectionRef.current();
      });
    };

    const onWindowMouseUp = () => {
      if (isPointerSelectingRef.current) {
        isPointerSelectingRef.current = false;
        scheduleSync();
        return;
      }
      const editorEl = editorRef.current;
      const sel = window.getSelection();
      if (
        editorEl &&
        sel &&
        sel.rangeCount > 0 &&
        !sel.isCollapsed &&
        (editorEl.contains(sel.anchorNode) || editorEl.contains(sel.focusNode))
      ) {
        scheduleSync();
      }
    };

    const onSelectionChange = () => {
      if (isPointerSelectingRef.current) return;
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        bubbleSubMenuRef.current !== null ||
        activeEl?.closest('[data-bubble-popover="true"]') ||
        (activeEl && ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName))
      ) {
        return;
      }
      scheduleSync();
    };

    window.addEventListener('mouseup', onWindowMouseUp);
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('mouseup', onWindowMouseUp);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, []);

  const clearHoverCloseTimer = () => {
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    clearHoverCloseTimer();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      // Do not auto-close if user is actively typing inside a submenu input
      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl && activeEl.closest('[data-gutter-popover]')) return;
      setPlusMenuOpen(false);
      setPlusSubPanel(null);
    }, 180);
  };

  const syncHtmlToParent = () => {
    const el = editorRef.current;
    if (!el) return;
    const raw = sanitizeRichHtml(el.innerHTML);
    onChangeHtml(`<!--WYSIWYG-->${raw}`);
  };

  // Resolve top-level block inside .feishu-wysiwyg-doc from any DOM node
  const resolveTopBlock = (node: Node | null): HTMLElement | null => {
    const editorEl = editorRef.current;
    if (!editorEl || !node) return null;
    let curr: Node | null =
      node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    while (curr && curr !== editorEl && curr.parentElement !== editorEl) {
      curr = curr.parentElement;
    }
    if (curr && curr !== editorEl && curr instanceof HTMLElement) {
      return curr;
    }
    return null;
  };

  const clearTypingHistoryTimer = () => {
    if (typingHistoryTimerRef.current !== null) {
      window.clearTimeout(typingHistoryTimerRef.current);
      typingHistoryTimerRef.current = null;
    }
  };

  const captureHistorySnapshot = (): EditorHistorySnapshot => {
    const editorEl = editorRef.current;
    if (!editorEl) {
      return { html: '', blockIndex: 0, caretOffset: 0 };
    }
    const html = cleanEditorHtmlForHistory(editorEl.innerHTML);
    const children = Array.from(editorEl.children) as HTMLElement[];
    const sel = window.getSelection();
    const activeRange =
      sel && sel.rangeCount > 0 && editorEl.contains(sel.anchorNode)
        ? sel.getRangeAt(0)
        : savedRangeRef.current && editorEl.contains(savedRangeRef.current.startContainer)
        ? savedRangeRef.current
        : null;

    let blockIndex = 0;
    let caretOffset = 0;
    if (activeRange) {
      const topBlock = resolveTopBlock(activeRange.startContainer);
      if (topBlock) {
        const idx = children.indexOf(topBlock);
        if (idx >= 0) blockIndex = idx;
        try {
          const preRange = document.createRange();
          preRange.setStart(topBlock, 0);
          preRange.setEnd(activeRange.startContainer, activeRange.startOffset);
          caretOffset = preRange.toString().length;
        } catch {
          caretOffset = 0;
        }
      }
    } else if (activeBlockRef.current && editorEl.contains(activeBlockRef.current)) {
      const idx = children.indexOf(activeBlockRef.current);
      if (idx >= 0) blockIndex = idx;
    }
    return { html, blockIndex, caretOffset };
  };

  const commitHistoryNow = () => {
    clearTypingHistoryTimer();
    if (!editorRef.current) return;
    historyRef.current = pushEditorHistory(historyRef.current, captureHistorySnapshot());
  };

  const scheduleTypingHistoryCommit = () => {
    clearTypingHistoryTimer();
    typingHistoryTimerRef.current = window.setTimeout(() => {
      typingHistoryTimerRef.current = null;
      if (!editorRef.current) return;
      historyRef.current = pushEditorHistory(historyRef.current, captureHistorySnapshot());
    }, 320);
  };

  const restoreHistorySnapshot = (snapshot: EditorHistorySnapshot) => {
    clearTypingHistoryTimer();
    const editorEl = editorRef.current;
    if (!editorEl) return;
    editorEl.innerHTML = snapshot.html || '<p><br/></p>';

    setBubblePos(null);
    setBubbleSubMenu(null);
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
    setActiveLink(null);
    setHoveredMedia(null);
    setDragMediaOverlay(null);
    normalizeEditorMediaBlocks();
    syncEditorCodeBlocks();
    clearMediaSelection();
    activeFontSpanRef.current = null;

    const children = Array.from(editorEl.children) as HTMLElement[];
    const targetBlock =
      children[Math.min(snapshot.blockIndex, Math.max(0, children.length - 1))] || null;

    if (targetBlock) {
      const isMediaBlock =
        targetBlock.classList.contains('feishu-image') ||
        targetBlock.classList.contains('feishu-video') ||
        targetBlock.classList.contains('feishu-media-row') ||
        targetBlock.tagName === 'FIGURE';

      if (!isMediaBlock) {
        editorEl.focus();
        const sel = window.getSelection();
        if (sel) {
          let remaining = Math.max(0, snapshot.caretOffset);
          const walker = document.createTreeWalker(targetBlock, NodeFilter.SHOW_TEXT);
          let placed = false;
          let node = walker.nextNode() as Text | null;
          while (node) {
            const len = node.data.length;
            if (remaining <= len) {
              const range = document.createRange();
              range.setStart(node, remaining);
              range.collapse(true);
              sel.removeAllRanges();
              sel.addRange(range);
              savedRangeRef.current = range.cloneRange();
              placed = true;
              break;
            }
            remaining -= len;
            node = walker.nextNode() as Text | null;
          }
          if (!placed) {
            placeCaretAtEnd(targetBlock);
            if (sel.rangeCount > 0) {
              savedRangeRef.current = sel.getRangeAt(0).cloneRange();
            }
          }
        }
      } else {
        canvasWrapRef.current?.focus({ preventScroll: true });
      }
      updateBlockContextFromElement(targetBlock);
    } else {
      canvasWrapRef.current?.focus({ preventScroll: true });
    }

    syncHtmlToParent();
  };

  const performUndo = () => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    clearTypingHistoryTimer();
    const topEntry = historyRef.current.entries[historyRef.current.index];
    const currentClean = cleanEditorHtmlForHistory(editorEl.innerHTML);
    if (!topEntry || currentClean !== topEntry.html) {
      historyRef.current = pushEditorHistory(historyRef.current, captureHistorySnapshot());
    }
    const res = undoEditorHistory(historyRef.current);
    if (res.snapshot) {
      historyRef.current = res.state;
      restoreHistorySnapshot(res.snapshot);
    }
  };

  const performRedo = () => {
    if (!editorRef.current) return;
    clearTypingHistoryTimer();
    const res = redoEditorHistory(historyRef.current);
    if (res.snapshot) {
      historyRef.current = res.state;
      restoreHistorySnapshot(res.snapshot);
    }
  };

  // Update Left-Gutter Handle / "+" button & active CodeBlock overlay
  const updateBlockContextFromElement = (blockEl: HTMLElement | null) => {
    const docArea = docAreaRef.current;
    if (!blockEl || !docArea) return;
    activeBlockRef.current = blockEl;

    const upper = blockEl.tagName.toUpperCase();
    const cls = blockEl.className || '';
    if (upper === 'PRE' || cls.includes('feishu-codeblock')) {
      setActiveBlockTag('CODE');
    } else if (cls.includes('feishu-callout')) {
      setActiveBlockTag('CALLOUT');
    } else if (upper === 'OL') {
      setActiveBlockTag('OL');
    } else if (upper === 'UL') {
      setActiveBlockTag('UL');
    } else if (upper === 'H1' || upper === 'H2' || upper === 'H3' || upper === 'BLOCKQUOTE') {
      setActiveBlockTag(upper as 'H1' | 'H2' | 'H3' | 'BLOCKQUOTE');
    } else {
      setActiveBlockTag('P');
    }

    const areaRect = docArea.getBoundingClientRect();
    const blockRect = blockEl.getBoundingClientRect();
    const relativeTop = Math.max(0, blockRect.top - areaRect.top + 3);

    const text = (blockEl.textContent || '').replace(/\u200B/g, '').trim();
    const hasMedia = Boolean(
      blockEl.querySelector('img, video, pre, code') ||
        blockEl.classList.contains('feishu-image') ||
        blockEl.classList.contains('feishu-video') ||
        blockEl.classList.contains('feishu-media-row') ||
        blockEl.tagName === 'FIGURE'
    );
    const isEmpty = text.length === 0 && !hasMedia && blockEl.tagName !== 'PRE';
    const indicator = getBlockGutterIndicator(
      blockEl.tagName,
      isEmpty,
      blockEl.className || ''
    );
    const spaceBelow = window.innerHeight - blockRect.bottom;

    setGutterState({
      top: relativeTop,
      isEmptyLine: isEmpty,
      mode: indicator.mode,
      badge: indicator.badge,
      openUpward: spaceBelow < 340,
    });

    const codePre =
      blockEl.tagName === 'PRE'
        ? blockEl
        : (blockEl.closest('pre.feishu-codeblock, pre') as HTMLElement | null);

    if (codePre) {
      setActiveCodeBlockEl(codePre);
    } else {
      setActiveCodeBlockEl(null);
      setLangDropdownTargetEl(null);
    }
  };

  // Update floating selection bubble (FIXED horizontal position, NEVER overlaps gutter menu)
  const updateSelectionAndGutter = () => {
    const activeEl = document.activeElement as HTMLElement | null;
    if (
      bubbleSubMenuRef.current !== null ||
      activeEl?.closest('[data-bubble-popover="true"]')
    ) {
      return;
    }

    const sel = window.getSelection();
    const editorEl = editorRef.current;
    const docArea = docAreaRef.current;
    if (!sel || sel.rangeCount === 0 || !editorEl || !docArea) {
      setBubblePos(null);
      return;
    }
    const range = sel.getRangeAt(0);
    const insideEditor =
      editorEl.contains(range.commonAncestorContainer) ||
      (editorEl.contains(range.startContainer) && editorEl.contains(range.endContainer));
    if (!insideEditor) {
      setBubblePos(null);
      return;
    }
    savedRangeRef.current = range.cloneRange();
    activeFontSpanRef.current = null;

    let blockEl = resolveTopBlock(range.startContainer);
    if (!blockEl && range.startContainer === editorEl && editorEl.children.length > 0) {
      const idx = Math.max(0, Math.min(range.startOffset, editorEl.children.length - 1));
      blockEl = editorEl.children[idx] as HTMLElement;
    }
    if (blockEl) {
      updateBlockContextFromElement(blockEl);
    }

    const selectedStr = sel.toString().replace(/\u200B/g, '').trim();
    if (!selectedStr || sel.isCollapsed) {
      setBubblePos(null);
      setBubbleSubMenu(null);
      return;
    }

    // Only suppress rich-text bubble when selection lies strictly inside a Code Block
    const startAnchor =
      range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : (range.startContainer as HTMLElement);
    const endAnchor =
      range.endContainer.nodeType === Node.TEXT_NODE
        ? range.endContainer.parentElement
        : (range.endContainer as HTMLElement);
    if (
      startAnchor?.closest('pre, code.feishu-codeblock') &&
      endAnchor?.closest('pre, code.feishu-codeblock')
    ) {
      setBubblePos(null);
      return;
    }

    const areaRect = docArea.getBoundingClientRect();
    const pos = resolveSelectionBubblePosition({
      rangeRect: range.getBoundingClientRect(),
      clientRects: Array.from(range.getClientRects()),
      blockRect: blockEl ? blockEl.getBoundingClientRect() : null,
      areaTop: areaRect.top,
    });
    if (!pos) {
      setBubblePos(null);
      return;
    }

    // Mutual exclusion: close gutter menu when text is selected!
    setPlusMenuOpen(false);
    setPlusSubPanel(null);

    setBubblePos(pos);
  };
  updateSelectionRef.current = updateSelectionAndGutter;

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const execCmd = (command: string, value?: string, fromGutter = false) => {
    commitHistoryNow();
    const editorEl = editorRef.current;
    const sel = window.getSelection();
    if (
      fromGutter &&
      editorEl &&
      activeBlockRef.current &&
      editorEl.contains(activeBlockRef.current)
    ) {
      const currRange =
        sel && sel.rangeCount > 0 && editorEl.contains(sel.anchorNode)
          ? sel.getRangeAt(0)
          : savedRangeRef.current;
      const caretInActive =
        currRange && activeBlockRef.current.contains(currRange.commonAncestorContainer);
      if (!caretInActive) {
        const range = document.createRange();
        range.selectNodeContents(activeBlockRef.current);
        savedRangeRef.current = range.cloneRange();
      }
    }
    restoreSelection();
    document.execCommand(command, false, value);
    syncHtmlToParent();
    commitHistoryNow();
    window.requestAnimationFrame(updateSelectionAndGutter);
  };

  // Accurate Range intersection check ignoring zero-character edge touches
  const nodeIntersectsRange = (node: Node, range: Range): boolean => {
    try {
      if (!range.intersectsNode(node)) return false;
      if (range.collapsed) return true;
      if (node.contains(range.endContainer) && !node.contains(range.startContainer)) {
        const tailCheck = document.createRange();
        tailCheck.setStart(node, 0);
        tailCheck.setEnd(range.endContainer, range.endOffset);
        if (tailCheck.toString().length === 0) return false;
      }
      if (node.contains(range.startContainer) && !node.contains(range.endContainer)) {
        const headCheck = document.createRange();
        headCheck.setStart(range.startContainer, range.startOffset);
        headCheck.selectNodeContents(node);
        headCheck.setStart(range.startContainer, range.startOffset);
        if (headCheck.toString().length === 0) return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const getActiveRangeAndBlocks = (
    preferActiveBlock = false
  ): {
    range: Range | null;
    blocks: HTMLElement[];
    wasExpanded: boolean;
  } => {
    const editorEl = editorRef.current;
    if (!editorEl) return { range: null, blocks: [], wasExpanded: false };
    const sel = window.getSelection();
    const range =
      sel && sel.rangeCount > 0 && editorEl.contains(sel.getRangeAt(0).commonAncestorContainer)
        ? sel.getRangeAt(0)
        : savedRangeRef.current && editorEl.contains(savedRangeRef.current.commonAncestorContainer)
        ? savedRangeRef.current
        : null;

    if (
      preferActiveBlock &&
      activeBlockRef.current &&
      editorEl.contains(activeBlockRef.current)
    ) {
      const rangeInsideActive =
        range && activeBlockRef.current.contains(range.commonAncestorContainer);
      if (!rangeInsideActive) {
        return { range: null, blocks: [activeBlockRef.current], wasExpanded: false };
      }
    }

    const allTop = Array.from(editorEl.children) as HTMLElement[];
    let blocks = range ? allTop.filter((b) => nodeIntersectsRange(b, range)) : [];
    if (blocks.length === 0 && range) {
      const resolved = resolveTopBlock(range.startContainer);
      if (resolved) blocks = [resolved];
    }
    if (blocks.length === 0 && activeBlockRef.current && editorEl.contains(activeBlockRef.current)) {
      blocks = [activeBlockRef.current];
    }
    return { range, blocks, wasExpanded: Boolean(range && !range.collapsed) };
  };

  const finalizeConvertedSelection = (
    convertedEls: HTMLElement[],
    wasExpanded: boolean
  ) => {
    const editorEl = editorRef.current;
    if (!editorEl || convertedEls.length === 0) return;
    const firstEl = convertedEls[0];
    const lastEl = convertedEls[convertedEls.length - 1];
    activeBlockRef.current = firstEl;
    editorEl.focus();
    const sel = window.getSelection();
    if (sel && wasExpanded) {
      const nextRange = document.createRange();
      nextRange.setStart(firstEl, 0);
      nextRange.setEnd(lastEl, lastEl.childNodes.length);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
      updateBlockContextFromElement(firstEl);
      window.requestAnimationFrame(updateSelectionAndGutter);
    } else {
      placeCaretAtEnd(firstEl);
      if (sel && sel.rangeCount > 0) {
        savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      }
      updateBlockContextFromElement(firstEl);
    }
  };

  // Direct DOM block-tag conversion that properly unwraps <ol>/<ul> list items (removing list markers/numbers!)
  const applyBlockTag = (
    tag: 'P' | 'H1' | 'H2' | 'H3' | 'BLOCKQUOTE',
    fromGutter = false
  ) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    commitHistoryNow();

    const { range, blocks, wasExpanded } = getActiveRangeAndBlocks(fromGutter);
    if (blocks.length === 0) return;

    const targetTagLower = tag.toLowerCase();
    const createdEls: HTMLElement[] = [];

    for (const block of blocks) {
      if (block.tagName === 'OL' || block.tagName === 'UL') {
        const listTag = block.tagName.toLowerCase();
        const lis = Array.from(block.children).filter(
          (el): el is HTMLElement => el.tagName === 'LI'
        );
        if (lis.length === 0) {
          const fallback = document.createElement(targetTagLower);
          fallback.innerHTML = '<br/>';
          block.replaceWith(fallback);
          createdEls.push(fallback);
          continue;
        }

        let selectedSet = new Set<HTMLElement>(
          range ? lis.filter((li) => nodeIntersectsRange(li, range)) : []
        );
        if (selectedSet.size === 0 && range) {
          const anchorLi =
            range.startContainer.nodeType === Node.TEXT_NODE
              ? range.startContainer.parentElement?.closest('li')
              : (range.startContainer as HTMLElement).closest('li');
          if (anchorLi && block.contains(anchorLi)) {
            selectedSet.add(anchorLi as HTMLElement);
          }
        }
        if (selectedSet.size === 0) {
          selectedSet = new Set(lis);
        }

        const replacements: HTMLElement[] = [];
        let pendingList: HTMLElement | null = null;

        for (const li of lis) {
          if (selectedSet.has(li)) {
            if (pendingList) {
              replacements.push(pendingList);
              pendingList = null;
            }
            const newEl = document.createElement(targetTagLower);
            newEl.innerHTML = unwrapListItemInnerHtml(li.innerHTML);
            if (li.style.textAlign) newEl.style.textAlign = li.style.textAlign;
            replacements.push(newEl);
            createdEls.push(newEl);
          } else {
            if (!pendingList) {
              pendingList = document.createElement(listTag);
            }
            pendingList.appendChild(li.cloneNode(true));
          }
        }
        if (pendingList) {
          replacements.push(pendingList);
        }
        block.replaceWith(...replacements);
        continue;
      }

      if (block.tagName === 'PRE' || block.classList.contains('feishu-codeblock')) {
        const newEl = document.createElement(targetTagLower);
        const text = (block.textContent || '').trim();
        if (text) {
          newEl.textContent = text;
        } else {
          newEl.innerHTML = '<br/>';
        }
        block.replaceWith(newEl);
        createdEls.push(newEl);
        continue;
      }

      if (block.tagName === tag && !block.classList.contains('feishu-callout')) {
        createdEls.push(block);
        continue;
      }

      const newEl = document.createElement(targetTagLower);
      newEl.innerHTML = unwrapListItemInnerHtml(block.innerHTML);
      if (block.style.textAlign) {
        newEl.style.textAlign = block.style.textAlign;
      }
      block.replaceWith(newEl);
      createdEls.push(newEl);
    }

    finalizeConvertedSelection(createdEls, wasExpanded);
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
    syncHtmlToParent();
    commitHistoryNow();
  };

  const applyFontSize = (px: number, closePanel = false) => {
    setFontSizePx(px);
    const editorEl = editorRef.current;
    if (!editorEl) return;

    // 1. If actively dragging/adjusting an existing font-size span, update directly without stealing slider focus!
    if (activeFontSpanRef.current && editorEl.contains(activeFontSpanRef.current)) {
      activeFontSpanRef.current.style.fontSize = `${px}px`;
      syncHtmlToParent();
      if (closePanel) {
        commitHistoryNow();
        setBubbleSubMenu(null);
        setPlusSubPanel(null);
      }
      return;
    }

    commitHistoryNow();

    // 2. Wrap savedRangeRef directly without calling editorRef.focus() so <input type="range"> drag stays active
    const range = savedRangeRef.current;
    if (range && !range.collapsed && editorEl.contains(range.commonAncestorContainer)) {
      try {
        const span = document.createElement('span');
        span.style.fontSize = `${px}px`;
        const frag = range.extractContents();
        frag.querySelectorAll('span').forEach((child) => {
          if (child instanceof HTMLElement) {
            child.style.fontSize = '';
          }
        });
        span.appendChild(frag);
        range.insertNode(span);

        const nextRange = document.createRange();
        nextRange.selectNodeContents(span);
        savedRangeRef.current = nextRange;
        activeFontSpanRef.current = span;

        syncHtmlToParent();
      } catch {
        if (activeBlockRef.current) {
          activeBlockRef.current.style.fontSize = `${px}px`;
          syncHtmlToParent();
        }
      }
    } else if (activeBlockRef.current && editorEl.contains(activeBlockRef.current)) {
      activeBlockRef.current.style.fontSize = `${px}px`;
      syncHtmlToParent();
    }

    if (closePanel) {
      commitHistoryNow();
      setBubbleSubMenu(null);
      setPlusSubPanel(null);
    }
  };

  const insertHtmlAtCursor = (htmlSnippet: string, normalizeMedia = false) => {
    const el = editorRef.current;
    if (!el) return;
    commitHistoryNow();
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      document.execCommand('insertHTML', false, htmlSnippet);
    } else if (activeBlockRef.current && el.contains(activeBlockRef.current)) {
      activeBlockRef.current.insertAdjacentHTML('afterend', htmlSnippet);
    } else {
      el.insertAdjacentHTML('beforeend', htmlSnippet);
    }
    if (normalizeMedia) {
      normalizeEditorMediaBlocks();
      scheduleSyncEditorCodeBlocks();
    }
    syncHtmlToParent();
    commitHistoryNow();
  };

  const openHrefFromEditor = (rawHref: string) => {
    const safeHref = sanitizeMarkdownHref(rawHref);
    if (!safeHref) return;
    if (safeHref.startsWith('/') && onNavigate) {
      onNavigate(safeHref);
      return;
    }
    const a = document.createElement('a');
    a.href = safeHref;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  // Real-time Markdown Auto-Transformation on Input
  const handleEditorInput = () => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
      const anchorNode = sel.anchorNode;
      if (anchorNode && editorEl.contains(anchorNode)) {
        const blockEl = resolveTopBlock(anchorNode);

        if (
          blockEl &&
          blockEl !== editorEl &&
          ['P', 'DIV', 'H1', 'H2', 'H3', 'BLOCKQUOTE'].includes(blockEl.tagName)
        ) {
          const rawLineText = blockEl.textContent || '';
          const shortcut = parseLiveMarkdownBlockShortcut(rawLineText);

          if (shortcut) {
            commitHistoryNow();
            if (shortcut.kind === 'block') {
              const nextEl = document.createElement(shortcut.tag.toLowerCase());
              nextEl.innerHTML = shortcut.restHtml;
              blockEl.replaceWith(nextEl);
              placeCaretAtEnd(nextEl);
              updateBlockContextFromElement(nextEl);
              syncHtmlToParent();
              commitHistoryNow();
              return;
            }
            if (shortcut.kind === 'list') {
              const listEl = document.createElement(shortcut.listTag.toLowerCase());
              const li = document.createElement('li');
              li.innerHTML = shortcut.restHtml;
              listEl.appendChild(li);
              blockEl.replaceWith(listEl);
              placeCaretAtEnd(li);
              updateBlockContextFromElement(listEl);
              syncHtmlToParent();
              commitHistoryNow();
              return;
            }
            if (shortcut.kind === 'callout') {
              const calloutEl = document.createElement('div');
              calloutEl.className = 'feishu-callout';
              calloutEl.setAttribute('data-block', 'callout');
              calloutEl.innerHTML = '<br/>';
              blockEl.replaceWith(calloutEl);
              placeCaretAtEnd(calloutEl);
              updateBlockContextFromElement(calloutEl);
              syncHtmlToParent();
              commitHistoryNow();
              return;
            }
            if (shortcut.kind === 'code') {
              const preEl = document.createElement('pre');
              preEl.className = 'feishu-codeblock';
              preEl.setAttribute('data-block', 'code');
              preEl.setAttribute('data-lang', shortcut.lang || 'Plain Text');
              preEl.setAttribute('data-wrap', 'true');
              const codeEl = document.createElement('code');
              codeEl.innerHTML = '<br/>';
              preEl.appendChild(codeEl);
              blockEl.replaceWith(preEl);
              placeCaretAtEnd(codeEl);
              updateBlockContextFromElement(preEl);
              syncEditorCodeBlocks();
              syncHtmlToParent();
              commitHistoryNow();
              return;
            }
          }

          if (blockEl.childElementCount === 0) {
            const inlineConv = convertInlineMarkdownTokens(rawLineText);
            if (inlineConv.changed) {
              commitHistoryNow();
              blockEl.innerHTML = inlineConv.html;
              placeCaretAtEnd(blockEl);
              syncHtmlToParent();
              commitHistoryNow();
              return;
            }
          }
        }
      }
    }

    scheduleSyncEditorCodeBlocks();
    syncHtmlToParent();
    scheduleTypingHistoryCommit();
    updateSelectionAndGutter();
  };

  // Progressive Ctrl+A + Undo/Redo (Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z) + Enter Markdown shortcuts + Escape
  const handleEditorKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lowerKey = e.key.toLowerCase();
      if (lowerKey === 'z') {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) {
          performRedo();
        } else {
          performUndo();
        }
        return;
      }
      if (lowerKey === 'y' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        performRedo();
        return;
      }
    }

    if (e.key === 'Escape') {
      setBubblePos(null);
      setBubbleSubMenu(null);
      setPlusMenuOpen(false);
      setPlusSubPanel(null);
      setLangDropdownTargetEl(null);
      setActiveLink(null);
      clearMediaSelection();
      return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedMedia) {
      e.preventDefault();
      deleteSelectedMedia();
      return;
    }

    // Progressive Ctrl+A / Cmd+A:
    // 1st press selects current block (e.g., only inside the code block or paragraph);
    // 2nd press selects the entire document!
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
      const editorEl = editorRef.current;
      const sel = window.getSelection();
      if (!editorEl || !sel || sel.rangeCount === 0) return;

      const anchorEl =
        sel.anchorNode?.nodeType === Node.TEXT_NODE
          ? sel.anchorNode.parentElement
          : (sel.anchorNode as HTMLElement | null);
      const codePre = anchorEl?.closest('pre.feishu-codeblock, pre') as HTMLElement | null;
      const targetBlock = codePre || resolveTopBlock(sel.anchorNode);

      if (targetBlock && editorEl.contains(targetBlock)) {
        const blockLen = (targetBlock.textContent || '').replace(/\u200B/g, '').trim().length;
        const selectedLen = sel.toString().replace(/\u200B/g, '').trim().length;
        const stage = resolveCtrlASelectionStage({
          isInsideBlock: true,
          currentSelectedLen: selectedLen,
          blockTextLen: blockLen,
        });

        e.preventDefault();
        const range = document.createRange();
        if (stage === 'block') {
          const codeNode = codePre?.querySelector('code') || targetBlock;
          range.selectNodeContents(codeNode);
          sel.removeAllRanges();
          sel.addRange(range);
          savedRangeRef.current = range.cloneRange();
          if (codePre) {
            suppressNextKeyUpBubbleRef.current = true;
            setBubblePos(null);
          } else {
            suppressNextKeyUpBubbleRef.current = false;
            window.requestAnimationFrame(updateSelectionAndGutter);
          }
        } else {
          range.selectNodeContents(editorEl);
          sel.removeAllRanges();
          sel.addRange(range);
          savedRangeRef.current = range.cloneRange();
          suppressNextKeyUpBubbleRef.current = false;
          window.requestAnimationFrame(updateSelectionAndGutter);
        }
      }
      return;
    }

    if (e.key === 'Enter') {
      const editorEl = editorRef.current;
      const sel = window.getSelection();
      if (!editorEl || !sel || sel.rangeCount === 0) return;
      const anchor = sel.anchorNode;
      if (!anchor || !editorEl.contains(anchor)) return;

      const anchorEl =
        anchor.nodeType === Node.TEXT_NODE ? anchor.parentElement : (anchor as HTMLElement | null);
      const insidePre = anchorEl?.closest('pre.feishu-codeblock, pre') as HTMLElement | null;

      // Inside a code block: Ctrl/Cmd+Enter exits below to a new paragraph; plain Enter inserts clean '\n'
      if (insidePre) {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          commitHistoryNow();
          const nextP = document.createElement('p');
          nextP.innerHTML = '<br/>';
          insidePre.insertAdjacentElement('afterend', nextP);
          placeCaretAtEnd(nextP);
          updateBlockContextFromElement(nextP);
          syncEditorCodeBlocks();
          syncHtmlToParent();
          commitHistoryNow();
          return;
        }
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const nlNode = document.createTextNode('\n');
        range.insertNode(nlNode);
        const afterRange = document.createRange();
        afterRange.setStartAfter(nlNode);
        afterRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(afterRange);
        savedRangeRef.current = afterRange.cloneRange();
        syncEditorCodeBlocks();
        syncHtmlToParent();
        scheduleTypingHistoryCommit();
        return;
      }

      if (!e.shiftKey) {
        const blockEl = resolveTopBlock(anchor);

        if (blockEl && blockEl !== editorEl) {
          const raw = (blockEl.textContent || '').trim();
          if (/^```([a-zA-Z0-9_-]*)$/.test(raw)) {
            e.preventDefault();
            commitHistoryNow();
            const langMatch = raw.match(/^```([a-zA-Z0-9_-]+)$/);
            const lang = normalizeCodeLanguage(langMatch?.[1] || 'Plain Text');
            const preEl = document.createElement('pre');
            preEl.className = 'feishu-codeblock';
            preEl.setAttribute('data-block', 'code');
            preEl.setAttribute('data-lang', lang);
            preEl.setAttribute('data-wrap', 'true');
            const codeEl = document.createElement('code');
            codeEl.innerHTML = '<br/>';
            preEl.appendChild(codeEl);
            blockEl.replaceWith(preEl);
            placeCaretAtEnd(codeEl);
            updateBlockContextFromElement(preEl);
            syncEditorCodeBlocks();
            syncHtmlToParent();
            commitHistoryNow();
            return;
          }
          if (/^:::(callout)?$/.test(raw)) {
            e.preventDefault();
            commitHistoryNow();
            const calloutEl = document.createElement('div');
            calloutEl.className = 'feishu-callout';
            calloutEl.setAttribute('data-block', 'callout');
            calloutEl.innerHTML = '<br/>';
            blockEl.replaceWith(calloutEl);
            placeCaretAtEnd(calloutEl);
            updateBlockContextFromElement(calloutEl);
            syncHtmlToParent();
            commitHistoryNow();
            return;
          }
        }
      }
    }
  };

  const handleInsertLink = () => {
    const cleanHref = linkUrl.trim();
    if (!cleanHref || cleanHref === 'https://') {
      onError('请输入有效的跳转链接地址');
      return;
    }
    const label = linkText.trim() || cleanHref;
    insertHtmlAtCursor(
      `<a href="${cleanHref}" target="_blank" rel="noopener noreferrer">${label}</a>&nbsp;`
    );
    setLinkText('');
    setLinkUrl('https://');
    setBubbleSubMenu(null);
    setPlusSubPanel(null);
    setPlusMenuOpen(false);
    onToast('已插入超链接');
  };

  const handleInsertCallout = () => {
    commitHistoryNow();
    const targetBlock = activeBlockRef.current;
    const isEmptyTarget =
      targetBlock &&
      (targetBlock.textContent || '').trim() === '' &&
      targetBlock.tagName === 'P';

    if (isEmptyTarget && targetBlock) {
      const calloutEl = document.createElement('div');
      calloutEl.className = 'feishu-callout';
      calloutEl.setAttribute('data-block', 'callout');
      calloutEl.innerHTML = '<br/>';
      const nextP = document.createElement('p');
      nextP.innerHTML = '<br/>';
      targetBlock.replaceWith(calloutEl);
      calloutEl.insertAdjacentElement('afterend', nextP);
      placeCaretAtEnd(calloutEl);
      updateBlockContextFromElement(calloutEl);
      syncHtmlToParent();
      commitHistoryNow();
    } else {
      insertHtmlAtCursor(
        `<div class="feishu-callout" data-block="callout"><br/></div><p><br/></p>`
      );
    }
    setBubblePos(null);
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
  };

  const handleInsertCodeBlock = () => {
    commitHistoryNow();
    const targetBlock = activeBlockRef.current;
    const isEmptyTarget =
      targetBlock &&
      (targetBlock.textContent || '').trim() === '' &&
      targetBlock.tagName === 'P';

    const preEl = document.createElement('pre');
    preEl.className = 'feishu-codeblock';
    preEl.setAttribute('data-block', 'code');
    preEl.setAttribute('data-lang', 'Plain Text');
    preEl.setAttribute('data-wrap', 'true');
    const codeEl = document.createElement('code');
    codeEl.innerHTML = '<br/>';
    preEl.appendChild(codeEl);
    const nextP = document.createElement('p');
    nextP.innerHTML = '<br/>';

    if (isEmptyTarget && targetBlock) {
      targetBlock.replaceWith(preEl);
      preEl.insertAdjacentElement('afterend', nextP);
    } else if (targetBlock && editorRef.current?.contains(targetBlock)) {
      targetBlock.insertAdjacentElement('afterend', preEl);
      preEl.insertAdjacentElement('afterend', nextP);
    } else {
      editorRef.current?.appendChild(preEl);
      editorRef.current?.appendChild(nextP);
    }

    placeCaretAtEnd(codeEl);
    updateBlockContextFromElement(preEl);
    syncEditorCodeBlocks();
    syncHtmlToParent();
    commitHistoryNow();
    setBubblePos(null);
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
  };

  // List toggle & conversion: preserves inline formatting, splits partial selections cleanly, and toggles matching list back to <p>
  const handleInsertList = (listTag: 'UL' | 'OL', fromGutter = false) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    const { range, blocks, wasExpanded } = getActiveRangeAndBlocks(fromGutter);
    if (blocks.length > 0 && blocks.every((b) => b.tagName === listTag)) {
      applyBlockTag('P', fromGutter);
      return;
    }

    commitHistoryNow();
    const targetListTagLower = listTag.toLowerCase();

    if (blocks.length === 1 && (blocks[0].tagName === 'OL' || blocks[0].tagName === 'UL')) {
      const srcList = blocks[0];
      const lis = Array.from(srcList.children).filter(
        (el): el is HTMLElement => el.tagName === 'LI'
      );
      let selectedSet = new Set<HTMLElement>(
        range ? lis.filter((li) => nodeIntersectsRange(li, range)) : []
      );
      if (selectedSet.size === 0 && range) {
        const anchorLi =
          range.startContainer.nodeType === Node.TEXT_NODE
            ? range.startContainer.parentElement?.closest('li')
            : (range.startContainer as HTMLElement).closest('li');
        if (anchorLi && srcList.contains(anchorLi)) {
          selectedSet.add(anchorLi as HTMLElement);
        }
      }
      if (selectedSet.size === 0) {
        selectedSet = new Set(lis);
      }

      const replacements: HTMLElement[] = [];
      let pendingOld: HTMLElement | null = null;
      let pendingNew: HTMLElement | null = null;
      const srcTagLower = srcList.tagName.toLowerCase();
      const createdNewLists: HTMLElement[] = [];

      for (const li of lis) {
        if (selectedSet.has(li)) {
          if (pendingOld) {
            replacements.push(pendingOld);
            pendingOld = null;
          }
          if (!pendingNew) {
            pendingNew = document.createElement(targetListTagLower);
            createdNewLists.push(pendingNew);
          }
          pendingNew.appendChild(li.cloneNode(true));
        } else {
          if (pendingNew) {
            replacements.push(pendingNew);
            pendingNew = null;
          }
          if (!pendingOld) {
            pendingOld = document.createElement(srcTagLower);
          }
          pendingOld.appendChild(li.cloneNode(true));
        }
      }
      if (pendingNew) replacements.push(pendingNew);
      if (pendingOld) replacements.push(pendingOld);

      srcList.replaceWith(...replacements);
      finalizeConvertedSelection(
        createdNewLists.length > 0 ? createdNewLists : replacements,
        wasExpanded
      );
    } else if (blocks.length > 0) {
      const listEl = document.createElement(targetListTagLower);
      for (const b of blocks) {
        if (b.tagName === 'OL' || b.tagName === 'UL') {
          Array.from(b.children).forEach((child) => {
            if (child.tagName === 'LI') {
              listEl.appendChild(child.cloneNode(true));
            }
          });
        } else {
          const li = document.createElement('li');
          const inner = unwrapListItemInnerHtml(b.innerHTML);
          li.innerHTML = inner;
          listEl.appendChild(li);
        }
      }
      blocks[0].replaceWith(listEl);
      blocks.slice(1).forEach((extra) => extra.remove());
      finalizeConvertedSelection([listEl], wasExpanded);
    } else {
      const listEl = document.createElement(targetListTagLower);
      const li = document.createElement('li');
      li.innerHTML = '<br/>';
      listEl.appendChild(li);
      editorEl.appendChild(listEl);
      finalizeConvertedSelection([listEl], false);
    }

    syncHtmlToParent();
    commitHistoryNow();
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
  };

  const handleDuplicateCurrentBlock = () => {
    const target = activeBlockRef.current;
    if (!target || !editorRef.current?.contains(target)) return;
    commitHistoryNow();
    const clone = target.cloneNode(true) as HTMLElement;
    target.insertAdjacentElement('afterend', clone);
    updateBlockContextFromElement(clone);
    syncHtmlToParent();
    commitHistoryNow();
    setPlusMenuOpen(false);
    onToast('已创建副本');
  };

  const handleDeleteCurrentBlock = () => {
    const target = activeBlockRef.current;
    const editorEl = editorRef.current;
    if (!target || !editorEl?.contains(target)) return;
    commitHistoryNow();
    const fallbackNext =
      (target.nextElementSibling as HTMLElement | null) ||
      (target.previousElementSibling as HTMLElement | null);
    target.remove();
    if (editorEl.children.length === 0) {
      const p = document.createElement('p');
      p.innerHTML = '<br/>';
      editorEl.appendChild(p);
      updateBlockContextFromElement(p);
    } else if (fallbackNext) {
      updateBlockContextFromElement(fallbackNext);
    }
    syncHtmlToParent();
    commitHistoryNow();
    setPlusMenuOpen(false);
  };

  const buildMediaElement = (
    kind: 'image' | 'video',
    url: string,
    caption?: string
  ): HTMLElement => {
    const cleanUrl = url.trim();
    if (kind === 'image') {
      const fig = document.createElement('figure');
      fig.className = 'feishu-image';
      fig.setAttribute('data-block', 'image');
      fig.setAttribute('data-align', 'center');
      fig.setAttribute('contenteditable', 'false');
      fig.style.width = '100%';
      fig.style.marginLeft = 'auto';
      fig.style.marginRight = 'auto';
      const img = document.createElement('img');
      img.src = cleanUrl;
      img.alt = caption?.trim() || '';
      fig.appendChild(img);
      if (caption?.trim()) {
        const cap = document.createElement('figcaption');
        cap.textContent = caption.trim();
        fig.appendChild(cap);
      }
      return fig;
    }

    const wrap = document.createElement('div');
    wrap.className = 'feishu-video';
    wrap.setAttribute('data-block', 'video');
    wrap.setAttribute('data-align', 'center');
    wrap.setAttribute('contenteditable', 'false');
    wrap.style.width = '100%';
    wrap.style.marginLeft = 'auto';
    wrap.style.marginRight = 'auto';
    const isDirectVideo =
      /\.(mp4|webm|ogg)(\?|$)/i.test(cleanUrl) || cleanUrl.startsWith('/uploads/');
    if (isDirectVideo) {
      const vid = document.createElement('video');
      vid.src = cleanUrl;
      vid.controls = true;
      vid.preload = 'metadata';
      wrap.appendChild(vid);
      if (caption?.trim()) {
        const p = document.createElement('p');
        p.textContent = caption.trim();
        wrap.appendChild(p);
      }
    } else {
      const a = document.createElement('a');
      a.href = cleanUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `🎬 ${caption?.trim() || cleanUrl} ↗`;
      wrap.appendChild(a);
    }
    return wrap;
  };

  const insertMediaBlocksIntoCanvas = (nodes: HTMLElement[]) => {
    const editorEl = editorRef.current;
    if (!editorEl || nodes.length === 0) return;
    commitHistoryNow();

    const blocksToInsert: HTMLElement[] = [];
    if (nodes.length === 1) {
      blocksToInsert.push(nodes[0]);
    } else {
      const rowSizes = chunkMediaRowSizes(nodes.length, 4);
      let cursor = 0;
      for (const size of rowSizes) {
        const slice = nodes.slice(cursor, cursor + size);
        cursor += size;
        if (slice.length === 1) {
          blocksToInsert.push(slice[0]);
        } else if (slice.length >= 2) {
          const row = document.createElement('div');
          row.className = 'feishu-media-row';
          row.setAttribute('data-block', 'media-row');
          row.setAttribute('data-cols', String(Math.min(4, slice.length)));
          row.setAttribute('data-align', 'center');
          row.setAttribute('contenteditable', 'false');
          row.style.width = '100%';
          row.style.marginLeft = 'auto';
          row.style.marginRight = 'auto';

          for (const item of slice) {
            const col = document.createElement('div');
            col.className = 'feishu-media-col';
            col.setAttribute('contenteditable', 'false');
            item.style.width = '100%';
            item.style.margin = '0';
            col.appendChild(item);
            row.appendChild(col);
          }
          blocksToInsert.push(row);
        }
      }
    }

    const targetBlock = activeBlockRef.current;
    const isEmptyTarget =
      targetBlock &&
      editorEl.contains(targetBlock) &&
      (targetBlock.textContent || '').trim() === '' &&
      targetBlock.tagName === 'P' &&
      !targetBlock.querySelector('img, video');

    const trailingP = document.createElement('p');
    trailingP.innerHTML = '<br/>';

    if (isEmptyTarget && targetBlock) {
      targetBlock.replaceWith(...blocksToInsert);
      blocksToInsert[blocksToInsert.length - 1].insertAdjacentElement('afterend', trailingP);
    } else if (targetBlock && editorEl.contains(targetBlock)) {
      targetBlock.after(...blocksToInsert, trailingP);
    } else {
      editorEl.append(...blocksToInsert, trailingP);
    }

    normalizeEditorMediaBlocks();
    syncHtmlToParent();
    commitHistoryNow();
    window.requestAnimationFrame(() => selectMediaElement(nodes[0]));
  };

  const handleInsertImageUrl = (url: string, caption?: string) => {
    const cleanUrl = url.trim();
    if (!cleanUrl) return;
    const fig = buildMediaElement('image', cleanUrl, caption);
    insertMediaBlocksIntoCanvas([fig]);
    setMediaUrlInput('');
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
  };

  const handleInsertVideoUrl = (url: string, caption?: string) => {
    const cleanUrl = url.trim();
    if (!cleanUrl) return;
    const vid = buildMediaElement('video', cleanUrl, caption);
    insertMediaBlocksIntoCanvas([vid]);
    setMediaUrlInput('');
    setPlusMenuOpen(false);
    setPlusSubPanel(null);
  };

  const isSingleMediaEl = (el: HTMLElement | null): boolean =>
    Boolean(
      el &&
        (el.classList.contains('feishu-image') ||
          el.classList.contains('feishu-video') ||
          el.tagName === 'FIGURE') &&
        !el.classList.contains('feishu-media-row')
    );

  // Drag & Drop: BOTH block reordering / direct image-video side-by-side merging AND file upload
  const handleBlockHandleDragStart = (e: DragEvent<HTMLButtonElement>) => {
    const blockEl = activeBlockRef.current;
    if (!blockEl || !editorRef.current?.contains(blockEl)) return;
    draggedBlockRef.current = blockEl;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/x-beifeng-block', '1');
    blockEl.style.opacity = '0.45';
    setPlusMenuOpen(false);
    setBubblePos(null);
    setHoveredMedia(null);
    clearMediaSelection();
  };

  const handleEditorMediaDragStart = (e: DragEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('.feishu-image, .feishu-video, figure')) {
      e.preventDefault();
    }
  };

  const handleBlockHandleDragEnd = () => {
    if (draggedBlockRef.current) {
      draggedBlockRef.current.style.opacity = '';
      draggedBlockRef.current = null;
    }
    setDropIndicator(null);
    setDragMediaOverlay(null);
  };

  const resolveDropTargetAndZone = (
    targetNode: EventTarget | null,
    clientX: number,
    clientY: number
  ): {
    dragged: HTMLElement;
    targetBlock: HTMLElement;
    zone: 'before' | 'after' | 'left' | 'right';
  } | null => {
    const dragged = draggedBlockRef.current;
    const editorEl = editorRef.current;
    if (!dragged || !editorEl) return null;

    const targetEl = targetNode as HTMLElement | null;
    const directMedia = targetEl?.closest?.(
      '.feishu-image, .feishu-video, .feishu-media-row, figure'
    ) as HTMLElement | null;
    const topBlock =
      (directMedia?.closest('.feishu-media-row') as HTMLElement | null) ||
      directMedia ||
      resolveTopBlock(targetNode as Node);

    if (!topBlock || !editorEl.contains(topBlock)) return null;
    if (topBlock === dragged || dragged.contains(topBlock)) return null;

    const draggingSingleMedia = isSingleMediaEl(dragged);
    const targetIsRow = topBlock.classList.contains('feishu-media-row');
    const targetIsMedia = targetIsRow || isSingleMediaEl(topBlock);
    const draggedParentRow = dragged.closest('.feishu-media-row');
    const allowSideMerge =
      draggingSingleMedia &&
      targetIsMedia &&
      draggedParentRow !== topBlock &&
      (!targetIsRow || topBlock.children.length < 4);

    const rect = topBlock.getBoundingClientRect();
    const zone = resolveMediaDropZone(
      { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      clientX,
      clientY,
      allowSideMerge
    );
    return { dragged, targetBlock: topBlock, zone };
  };

  // Compute full 4-direction Feishu drop target + visual hairline indicator from pointer coords
  const computeFeishuMediaDrop = (
    draggedEl: HTMLElement,
    clientX: number,
    clientY: number
  ): {
    action: FeishuDropAction | null;
    indicator: MediaDragIndicator | null;
  } => {
    const editorEl = editorRef.current;
    const docArea = docAreaRef.current;
    if (!editorEl || !docArea) return { action: null, indicator: null };
    const areaRect = docArea.getBoundingClientRect();
    const editorRect = editorEl.getBoundingClientRect();
    // editorEl is already offset by docArea's pl-12 gutter; do not add +48 twice
    const docLeft = editorRect.left - areaRect.left;
    const docWidth = Math.max(120, editorRect.width);

    const children = Array.from(editorEl.children) as HTMLElement[];
    const sourceCol = draggedEl.closest('.feishu-media-col') as HTMLElement | null;
    const sourceRow = draggedEl.closest('.feishu-media-row') as HTMLElement | null;

    // 1. Check if pointer hits or hovers a multi-column .feishu-media-row
    for (let blockIdx = 0; blockIdx < children.length; blockIdx++) {
      const block = children[blockIdx];
      if (!block.classList.contains('feishu-media-row')) continue;
      const rowRect = block.getBoundingClientRect();
      if (
        clientX >= rowRect.left - 24 &&
        clientX <= rowRect.right + 24 &&
        clientY >= rowRect.top - 12 &&
        clientY <= rowRect.bottom + 12
      ) {
        const colEls = Array.from(block.children).filter((c) =>
          c.classList.contains('feishu-media-col')
        ) as HTMLElement[];
        const colsGeom: RowColumnGeometry[] = colEls.map((colEl) => {
          const cr = colEl.getBoundingClientRect();
          const itemEls = Array.from(colEl.children) as HTMLElement[];
          return {
            left: cr.left,
            right: cr.right,
            top: cr.top,
            bottom: cr.bottom,
            items: itemEls.map((it) => {
              const ir = it.getBoundingClientRect();
              return { top: ir.top, bottom: ir.bottom };
            }),
          };
        });

        const sameRowSingleItemCol =
          sourceRow === block && (sourceCol?.children.length || 0) <= 1;
        const canInsertColumn = colEls.length < 4 || sameRowSingleItemCol;

        const placement = resolveRowDropPlacement({
          rowRect: {
            top: rowRect.top,
            bottom: rowRect.bottom,
            left: rowRect.left,
            right: rowRect.right,
          },
          cols: colsGeom,
          clientX,
          clientY,
          canInsertColumn,
        });

        if (placement.kind === 'row-outer') {
          const prevRect = blockIdx > 0 ? children[blockIdx - 1].getBoundingClientRect() : null;
          const nextRect =
            blockIdx < children.length - 1
              ? children[blockIdx + 1].getBoundingClientRect()
              : null;
          const lineY = resolveHorizontalGapLineY({
            blockTop: rowRect.top,
            blockBottom: rowRect.bottom,
            prevBlockBottom: prevRect?.bottom,
            nextBlockTop: nextRect?.top,
            zone: placement.zone,
          });
          return {
            action: { kind: 'row-outer', targetRow: block, zone: placement.zone },
            indicator: {
              kind: 'horizontal',
              top: lineY - areaRect.top,
              left: docLeft,
              width: docWidth,
            },
          };
        }

        if (placement.kind === 'col-insert') {
          const targetCol = colEls[placement.colIndex];
          if (!targetCol) return { action: null, indicator: null };
          const sourceColIndex = sourceRow === block && sourceCol ? colEls.indexOf(sourceCol) : -1;
          if (
            isSameRowColumnNoOpDrop({
              sourceColIndex,
              sourceColItemCount: sourceCol?.children.length || 0,
              targetColIndex: placement.colIndex,
              side: placement.side,
            })
          ) {
            return { action: null, indicator: null };
          }
          return {
            action: {
              kind: 'col-insert',
              targetRow: block,
              targetCol,
              side: placement.side,
            },
            indicator: resolveColumnSplitIndicator({
              areaRect: { left: areaRect.left, top: areaRect.top },
              editorRect: { left: editorRect.left, width: editorRect.width },
              rowRect: {
                top: rowRect.top,
                bottom: rowRect.bottom,
                height: rowRect.height,
              },
              cols: colsGeom,
              targetColIndex: placement.colIndex,
              side: placement.side,
            }),
          };
        }

        const targetCol = colEls[placement.colIndex];
        if (!targetCol) return { action: null, indicator: null };
        const colItems = Array.from(targetCol.children) as HTMLElement[];
        const targetItem = colItems[placement.itemIndex] || null;
        if (targetItem === draggedEl) {
          return { action: null, indicator: null };
        }
        const colRect = targetCol.getBoundingClientRect();
        const itemRect = (targetItem || targetCol).getBoundingClientRect();
        const prevItemRect =
          placement.itemIndex > 0 ? colItems[placement.itemIndex - 1].getBoundingClientRect() : null;
        const nextItemRect =
          placement.itemIndex < colItems.length - 1
            ? colItems[placement.itemIndex + 1].getBoundingClientRect()
            : null;
        const lineY =
          placement.zone === 'before'
            ? prevItemRect
              ? (prevItemRect.bottom + itemRect.top) / 2
              : colRect.top + 3
            : nextItemRect
              ? (itemRect.bottom + nextItemRect.top) / 2
              : itemRect.bottom + 4;
        return {
          action: {
            kind: 'col-stack',
            targetRow: block,
            targetCol,
            targetItem,
            zone: placement.zone,
          },
          indicator: {
            kind: 'horizontal',
            top: lineY - areaRect.top,
            left: colRect.left - areaRect.left + 6,
            width: Math.max(36, colRect.width - 12),
          },
        };
      }
    }

    // 2. Check standalone blocks (media or text/heading/code)
    for (let blockIdx = 0; blockIdx < children.length; blockIdx++) {
      const block = children[blockIdx];
      if (block === draggedEl || block.contains(draggedEl)) continue;
      if (block.classList.contains('feishu-media-row')) continue;
      const rect = block.getBoundingClientRect();
      if (clientY >= rect.top - 6 && clientY <= rect.bottom + 6) {
        const allowSideMerge = isSingleMediaEl(block);
        const zone = resolveMediaDropZone(
          { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          clientX,
          clientY,
          allowSideMerge
        );
        if (zone === 'left' || zone === 'right') {
          const xPos =
            zone === 'left'
              ? Math.max(editorRect.left, rect.left - 6)
              : Math.min(editorRect.right - 2, rect.right + 6);
          return {
            action: { kind: 'block', targetBlock: block, zone },
            indicator: {
              kind: 'vertical',
              top: rect.top - areaRect.top,
              left: xPos - areaRect.left,
              height: Math.max(24, Math.round(rect.height)),
            },
          };
        }
        const prevRect = blockIdx > 0 ? children[blockIdx - 1].getBoundingClientRect() : null;
        const nextRect =
          blockIdx < children.length - 1
            ? children[blockIdx + 1].getBoundingClientRect()
            : null;
        const lineY = resolveHorizontalGapLineY({
          blockTop: rect.top,
          blockBottom: rect.bottom,
          prevBlockBottom: prevRect?.bottom,
          nextBlockTop: nextRect?.top,
          zone,
        });
        return {
          action: { kind: 'block', targetBlock: block, zone },
          indicator: {
            kind: 'horizontal',
            top: lineY - areaRect.top,
            left: docLeft,
            width: docWidth,
          },
        };
      }
    }

    // 3. Fallback: vertical gap or end of document
    const rects = children.map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    const gap = resolveInterBlockGapIndex(rects, clientY, 12);
    if (gap) {
      return {
        action: { kind: 'gap', insertIndex: gap.insertIndex },
        indicator: {
          kind: 'horizontal',
          top: gap.lineY - areaRect.top,
          left: docLeft,
          width: docWidth,
        },
      };
    }

    return { action: null, indicator: null };
  };

  const executeFeishuMediaPointerDrop = (
    dragged: HTMLElement,
    action: FeishuDropAction
  ) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;

    commitHistoryNow();
    const sourceCol = dragged.closest('.feishu-media-col') as HTMLElement | null;
    const sourceRow = dragged.closest('.feishu-media-row') as HTMLElement | null;

    if (action.kind === 'col-insert') {
      const newCol = document.createElement('div');
      newCol.className = 'feishu-media-col';
      newCol.setAttribute('contenteditable', 'false');
      dragged.style.width = '100%';
      dragged.style.margin = '0';
      newCol.appendChild(dragged);
      if (action.side === 'left') {
        action.targetCol.before(newCol);
      } else {
        action.targetCol.after(newCol);
      }
    } else if (action.kind === 'col-stack') {
      dragged.style.width = '100%';
      dragged.style.margin = '0';
      if (action.targetItem && action.targetCol.contains(action.targetItem)) {
        if (action.zone === 'before') {
          action.targetItem.before(dragged);
        } else {
          action.targetItem.after(dragged);
        }
      } else {
        action.targetCol.appendChild(dragged);
      }
    } else if (
      action.kind === 'block' &&
      (action.zone === 'left' || action.zone === 'right')
    ) {
      const row = document.createElement('div');
      row.className = 'feishu-media-row';
      row.setAttribute('data-block', 'media-row');
      row.setAttribute('data-cols', '2');
      row.setAttribute('data-align', 'center');
      row.setAttribute('contenteditable', 'false');
      row.style.width = '100%';
      row.style.marginLeft = 'auto';
      row.style.marginRight = 'auto';

      const targetCol = document.createElement('div');
      targetCol.className = 'feishu-media-col';
      targetCol.setAttribute('contenteditable', 'false');
      const targetClone = action.targetBlock.cloneNode(true) as HTMLElement;
      targetClone.removeAttribute('data-media-selected');
      targetClone.style.width = '100%';
      targetClone.style.margin = '0';
      targetCol.appendChild(targetClone);

      const draggedCol = document.createElement('div');
      draggedCol.className = 'feishu-media-col';
      draggedCol.setAttribute('contenteditable', 'false');
      dragged.style.width = '100%';
      dragged.style.margin = '0';
      draggedCol.appendChild(dragged);

      if (action.zone === 'left') {
        row.appendChild(draggedCol);
        row.appendChild(targetCol);
      } else {
        row.appendChild(targetCol);
        row.appendChild(draggedCol);
      }
      action.targetBlock.replaceWith(row);
    } else {
      if (sourceRow) {
        dragged.style.width = '100%';
      }
      dragged.setAttribute('data-align', 'center');
      dragged.style.marginTop = '';
      dragged.style.marginBottom = '';
      dragged.style.marginLeft = 'auto';
      dragged.style.marginRight = 'auto';

      if (action.kind === 'row-outer') {
        if (action.zone === 'before') {
          action.targetRow.before(dragged);
        } else {
          action.targetRow.after(dragged);
        }
      } else if (action.kind === 'block') {
        if (action.zone === 'before') {
          action.targetBlock.before(dragged);
        } else {
          action.targetBlock.after(dragged);
        }
      } else if (action.kind === 'gap') {
        const blocks = Array.from(editorEl.children) as HTMLElement[];
        if (action.insertIndex >= blocks.length) {
          editorEl.appendChild(dragged);
        } else {
          const refBlock = blocks[action.insertIndex];
          if (refBlock !== dragged) {
            refBlock.before(dragged);
          }
        }
      }
    }

    if (sourceCol && sourceCol.children.length === 0) {
      sourceCol.remove();
    }
    if (sourceRow && editorEl.contains(sourceRow)) {
      const remCols = Array.from(sourceRow.children).filter(
        (c) => c.classList.contains('feishu-media-col') && c.children.length > 0
      );
      if (remCols.length >= 2) {
        sourceRow.setAttribute('data-cols', String(Math.min(4, remCols.length)));
      }
    }

    normalizeEditorMediaBlocks();
    updateBlockContextFromElement(dragged);
    syncHtmlToParent();
    commitHistoryNow();
    window.requestAnimationFrame(() => selectMediaElement(dragged));
  };

  useEffect(() => {
    const onWindowMouseMove = (moveEvent: MouseEvent) => {
      const pending = pendingMediaDragRef.current;
      if (!pending || !editorRef.current) return;

      const dist = Math.hypot(
        moveEvent.clientX - pending.startX,
        moveEvent.clientY - pending.startY
      );
      if (!pending.started) {
        if (dist < 6) return;
        pending.started = true;
        suppressMediaClickRef.current = true;
        pending.sourceEl.style.opacity = '0.35';
        editorRef.current.setAttribute('data-media-dragging', 'true');
        setPlusMenuOpen(false);
        setBubblePos(null);
        setHoveredMedia(null);
        clearMediaSelection();
      }

      const { action, indicator } = computeFeishuMediaDrop(
        pending.sourceEl,
        moveEvent.clientX,
        moveEvent.clientY
      );
      pending.dropAction = action;
      setMediaDragPreview({
        ghost: {
          x: moveEvent.clientX,
          y: moveEvent.clientY,
          isImage: pending.isImage,
          src: pending.src,
          label: pending.label,
        },
        indicator,
      });
    };

    const onWindowMouseUp = () => {
      const pending = pendingMediaDragRef.current;
      if (!pending) return;
      pendingMediaDragRef.current = null;

      if (editorRef.current) {
        editorRef.current.removeAttribute('data-media-dragging');
      }
      pending.sourceEl.style.opacity = '';
      setMediaDragPreview(null);

      if (pending.started) {
        if (pending.dropAction) {
          executeFeishuMediaPointerDrop(pending.sourceEl, pending.dropAction);
        }
        window.setTimeout(() => {
          suppressMediaClickRef.current = false;
        }, 60);
      }
    };

    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  });

  const handleEditorMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || isResizingMedia) return;
    const target = e.target as HTMLElement | null;
    if (!target || !editorRef.current) return;
    if (
      target.closest('[data-media-resize-handle]') ||
      target.closest('[data-media-toolbar]') ||
      target.closest('[data-media-hover-bar]')
    ) {
      return;
    }

    const mediaEl = target.closest('.feishu-image, .feishu-video, figure') as HTMLElement | null;
    if (!mediaEl || !editorRef.current.contains(mediaEl)) {
      isPointerSelectingRef.current = true;
      return;
    }

    // Keep native bottom control bar of <video controls> clickable for play/seek
    const videoTag = target.closest('video') as HTMLVideoElement | null;
    if (videoTag) {
      const vr = videoTag.getBoundingClientRect();
      if (e.clientY >= vr.bottom - 44) {
        return;
      }
    }

    e.preventDefault();
    const meta = getMediaMetaFromItem(mediaEl);
    pendingMediaDragRef.current = {
      sourceEl: mediaEl,
      startX: e.clientX,
      startY: e.clientY,
      started: false,
      isImage: meta.isImage,
      src: meta.src,
      label: meta.caption || (meta.isImage ? '图片' : '视频'),
      dropAction: null,
    };
  };

  const handleCanvasDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (draggedBlockRef.current && editorRef.current && docAreaRef.current) {
      const resolved = resolveDropTargetAndZone(e.target, e.clientX, e.clientY);
      if (resolved) {
        const rect = resolved.targetBlock.getBoundingClientRect();
        const areaRect = docAreaRef.current.getBoundingClientRect();
        if (resolved.zone === 'left' || resolved.zone === 'right') {
          setDropIndicator(null);
          setDragMediaOverlay({
            top: rect.top - areaRect.top,
            left: rect.left - areaRect.left,
            width: rect.width,
            height: rect.height,
            zone: resolved.zone,
          });
        } else {
          setDragMediaOverlay(null);
          setDropIndicator({
            top: (resolved.zone === 'before' ? rect.top : rect.bottom) - areaRect.top,
          });
        }
      }
      return;
    }
    if (!isDraggingOver) setIsDraggingOver(true);
  };

  const handleCanvasDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    setDropIndicator(null);
    setDragMediaOverlay(null);

    // Case 1: Reordering an existing paragraph/block from left-gutter handle
    if (draggedBlockRef.current && editorRef.current) {
      const resolved = resolveDropTargetAndZone(e.target, e.clientX, e.clientY);
      const dragged = draggedBlockRef.current;
      dragged.style.opacity = '';
      draggedBlockRef.current = null;

      if (!resolved) return;
      const { targetBlock, zone } = resolved;

      if (
        (zone === 'left' || zone === 'right') &&
        isSingleMediaEl(dragged) &&
        (isSingleMediaEl(targetBlock) || targetBlock.classList.contains('feishu-media-row'))
      ) {
        if (targetBlock.classList.contains('feishu-media-row')) {
          const cols = Array.from(targetBlock.children).filter((c) =>
            c.classList.contains('feishu-media-col')
          ) as HTMLElement[];
          const edgeCol = zone === 'left' ? cols[0] : cols[cols.length - 1];
          if (edgeCol) {
            executeFeishuMediaPointerDrop(dragged, {
              kind: 'col-insert',
              targetRow: targetBlock,
              targetCol: edgeCol,
              side: zone,
            });
            return;
          }
        } else {
          executeFeishuMediaPointerDrop(dragged, {
            kind: 'block',
            targetBlock,
            zone,
          });
          return;
        }
      }

      commitHistoryNow();
      if (zone === 'before') {
        targetBlock.before(dragged);
      } else {
        targetBlock.after(dragged);
      }
      normalizeEditorMediaBlocks();
      updateBlockContextFromElement(dragged);
      syncHtmlToParent();
      commitHistoryNow();
      if (isSingleMediaEl(dragged) || dragged.classList.contains('feishu-media-row')) {
        window.requestAnimationFrame(() => selectMediaElement(dragged));
      }
      return;
    }

    // Case 2: Dropping 1 or multiple image/video files from computer (zero auto-filename caption)
    const files = Array.from(e.dataTransfer?.files || []).filter(
      (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
    );
    if (files.length === 0) {
      if ((e.dataTransfer?.files?.length || 0) > 0) {
        onError('仅支持拖拽图片或视频文件');
      }
      return;
    }
    setUploadingMedia(true);
    try {
      const nodes: HTMLElement[] = [];
      for (const file of files.slice(0, 12)) {
        const url = await uploadMediaAsset(file, onRefreshMedia);
        const kind = file.type.startsWith('video/') ? 'video' : 'image';
        nodes.push(buildMediaElement(kind, url, ''));
      }
      insertMediaBlocksIntoCanvas(nodes);
      onToast(nodes.length > 1 ? `已插入 ${nodes.length} 个媒体` : '媒体已插入');
    } catch (err) {
      onError((err as Error).message || '上传失败');
    } finally {
      setUploadingMedia(false);
    }
  };

  // Paste image, raw plain text inside code blocks, or auto-convert pasted Markdown text into rich WYSIWYG HTML
  const handleCanvasPaste = async (e: ClipboardEvent<HTMLDivElement>) => {
    const sel = window.getSelection();
    const anchorEl =
      sel?.anchorNode?.nodeType === Node.TEXT_NODE
        ? sel.anchorNode.parentElement
        : (sel?.anchorNode as HTMLElement | null);
    const insideCodePre = anchorEl?.closest('pre.feishu-codeblock, pre') as HTMLElement | null;

    if (insideCodePre) {
      e.preventDefault();
      const rawPlain = normalizePastedCodeText(e.clipboardData?.getData('text/plain') || '');
      if (!rawPlain) return;
      commitHistoryNow();
      const codeTarget = (insideCodePre.querySelector('code') as HTMLElement | null) || insideCodePre;
      if (
        codeTarget.childNodes.length === 1 &&
        codeTarget.firstChild?.nodeName === 'BR'
      ) {
        codeTarget.innerHTML = '';
      }
      if (sel && sel.rangeCount > 0 && insideCodePre.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const textNode = document.createTextNode(rawPlain);
        range.insertNode(textNode);
        const after = document.createRange();
        after.setStartAfter(textNode);
        after.collapse(true);
        sel.removeAllRanges();
        sel.addRange(after);
        savedRangeRef.current = after.cloneRange();
      } else {
        codeTarget.appendChild(document.createTextNode(rawPlain));
        placeCaretAtEnd(codeTarget);
      }
      syncEditorCodeBlocks();
      syncHtmlToParent();
      commitHistoryNow();
      return;
    }

    const htmlData = e.clipboardData?.getData('text/html') || '';
    const importedHtml = normalizeImportedEditorHtml(htmlData);
    if (importedHtml) {
      e.preventDefault();
      insertHtmlAtCursor(importedHtml, true);
      return;
    }

    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          e.preventDefault();
          setUploadingMedia(true);
          try {
            const url = await uploadMediaAsset(file, onRefreshMedia);
            handleInsertImageUrl(url, '');
            onToast('图片已粘贴上传');
          } catch (err) {
            onError((err as Error).message || '粘贴图片失败');
          } finally {
            setUploadingMedia(false);
          }
          return;
        }
      }
    }

    const plain = e.clipboardData?.getData('text/plain') || '';
    if (
      plain &&
      !htmlData &&
      (/(^|\n)(#{1,3}\s+|[-*]\s+|\d+\.\s+|>\s+|```|:::)/.test(plain) ||
        /\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\)/.test(plain))
    ) {
      e.preventDefault();
      const convertedHtml = contentToWysiwygHtml(plain);
      insertHtmlAtCursor(convertedHtml);
      window.requestAnimationFrame(syncEditorCodeBlocks);
    }
  };

  const buildMediaSelectionPayload = (
    blockEl: HTMLElement,
    itemEl: HTMLElement,
    kind: 'image' | 'video' | 'media-row',
    widthPct: number,
    align: MediaAlign
  ) => {
    const docArea = docAreaRef.current;
    if (!docArea) return null;
    const areaRect = docArea.getBoundingClientRect();
    const targetBoxEl = kind === 'media-row' ? itemEl : blockEl;
    const targetRect = targetBoxEl.getBoundingClientRect();
    const boxTop = targetRect.top - areaRect.top;
    const boxLeft = targetRect.left - areaRect.left;
    const stickyFloorInArea = 56 - areaRect.top;
    const barTop = Math.min(
      Math.max(boxTop, boxTop + targetRect.height - 40),
      Math.max(boxTop - 44, stickyFloorInArea)
    );
    const barCenterLeft = resolveCenteredToolbarLeft(
      boxLeft + targetRect.width / 2,
      areaRect.width,
      48,
      128
    );

    return {
      blockEl,
      itemEl,
      kind,
      widthPct,
      align,
      barTop,
      barCenterLeft,
      boxTop,
      boxLeft,
      boxWidth: targetRect.width,
      boxHeight: targetRect.height,
    };
  };

  const getMediaMetaFromItem = (itemEl: HTMLElement): {
    isImage: boolean;
    src: string;
    caption: string;
  } => {
    const img = itemEl.querySelector('img') as HTMLImageElement | null;
    if (img || itemEl.tagName === 'FIGURE' || itemEl.classList.contains('feishu-image')) {
      const cap = itemEl.querySelector('figcaption')?.textContent || img?.alt || '';
      return { isImage: true, src: img?.src || '', caption: cap };
    }
    const vid = itemEl.querySelector('video') as HTMLVideoElement | null;
    const lnk = itemEl.querySelector('a') as HTMLAnchorElement | null;
    const cap = itemEl.querySelector('p')?.textContent || lnk?.textContent || '';
    return { isImage: false, src: vid?.src || lnk?.href || '', caption: cap };
  };

  const selectMediaElement = (targetEl: HTMLElement) => {
    const editorEl = editorRef.current;
    const docArea = docAreaRef.current;
    if (!editorEl || !docArea || !editorEl.contains(targetEl)) return;

    const rowEl = targetEl.closest('.feishu-media-row') as HTMLElement | null;
    const itemEl =
      (targetEl.closest('.feishu-image, .feishu-video, figure') as HTMLElement | null) ||
      (rowEl ? ((rowEl.querySelector('.feishu-image, .feishu-video, figure') as HTMLElement | null) || rowEl) : targetEl);
    const blockEl = rowEl || itemEl;
    const kind: 'image' | 'video' | 'media-row' = rowEl
      ? 'media-row'
      : blockEl.classList.contains('feishu-video')
      ? 'video'
      : 'image';

    editorEl.querySelectorAll('[data-media-selected="true"]').forEach((n) => {
      n.removeAttribute('data-media-selected');
    });
    const activeTargetEl = kind === 'media-row' ? itemEl : blockEl;
    activeTargetEl.setAttribute('data-media-selected', 'true');

    let widthPct = 100;
    const styleW = activeTargetEl.style.width;
    if (styleW && styleW.endsWith('%')) {
      widthPct = clampMediaWidthPct(parseInt(styleW, 10));
    } else if (kind === 'image') {
      const innerImg = activeTargetEl.querySelector('img') as HTMLImageElement | null;
      if (innerImg?.style.width?.endsWith('%')) {
        widthPct = clampMediaWidthPct(parseInt(innerImg.style.width, 10));
        activeTargetEl.style.width = `${widthPct}%`;
        innerImg.style.width = '100%';
      }
    }

    const attrAlign = activeTargetEl.getAttribute('data-align') as MediaAlign | null;
    const align: MediaAlign =
      attrAlign === 'left' || attrAlign === 'center' || attrAlign === 'right'
        ? attrAlign
        : activeTargetEl.style.marginLeft === 'auto' && activeTargetEl.style.marginRight === '0px'
        ? 'right'
        : activeTargetEl.style.marginLeft === '0px' && activeTargetEl.style.marginRight === 'auto'
        ? 'left'
        : 'center';

    const payload = buildMediaSelectionPayload(blockEl, itemEl, kind, widthPct, align);
    if (!payload) return;

    const meta = getMediaMetaFromItem(itemEl);
    setMediaCaptionInput(meta.caption);
    setBubblePos(null);
    setPlusMenuOpen(false);
    setSelectedMedia(payload);
    updateBlockContextFromElement(blockEl);
    canvasWrapRef.current?.focus({ preventScroll: true });
  };

  const refreshSelectedMediaRect = (
    blockEl: HTMLElement,
    itemEl: HTMLElement,
    kind: 'image' | 'video' | 'media-row',
    widthPct: number,
    align: MediaAlign
  ) => {
    const payload = buildMediaSelectionPayload(blockEl, itemEl, kind, widthPct, align);
    if (payload) {
      setSelectedMedia(payload);
    }
  };

  const handleEditorClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (suppressMediaClickRef.current) {
      e.preventDefault();
      return;
    }
    const target = e.target as HTMLElement;
    const anchorEl = target.closest('a') as HTMLAnchorElement | null;

    // Ctrl+Click (or Cmd+Click) jumps immediately to the hyperlink!
    if (anchorEl && (e.ctrlKey || e.metaKey) && !target.closest('.feishu-video')) {
      e.preventDefault();
      const href = anchorEl.getAttribute('href') || '';
      openHrefFromEditor(href);
      return;
    }

    const mediaEl =
      (target.closest('.feishu-image, .feishu-video, figure') as HTMLElement | null) ||
      (target.closest('.feishu-media-row') as HTMLElement | null) ||
      (target.tagName === 'IMG' ? target : null);

    if (mediaEl && editorRef.current?.contains(mediaEl)) {
      setActiveLink(null);
      if (mediaEl.tagName === 'IMG' && !mediaEl.closest('figure')) {
        commitHistoryNow();
        const fig = buildMediaElement(
          'image',
          (mediaEl as HTMLImageElement).src,
          (mediaEl as HTMLImageElement).alt
        );
        mediaEl.replaceWith(fig);
        normalizeEditorMediaBlocks();
        syncHtmlToParent();
        commitHistoryNow();
        selectMediaElement(fig);
      } else {
        selectMediaElement(mediaEl);
      }
      return;
    }

    clearMediaSelection();

    // Normal click on a link shows a clean interactive link tooltip
    if (anchorEl && docAreaRef.current) {
      const aRect = anchorEl.getBoundingClientRect();
      const areaRect = docAreaRef.current.getBoundingClientRect();
      setActiveLink({
        el: anchorEl,
        href: anchorEl.getAttribute('href') || '',
        top: Math.max(0, aRect.bottom - areaRect.top + 6),
      });
    } else {
      setActiveLink(null);
    }

    updateSelectionAndGutter();
    const blockEl = resolveTopBlock(target);
    if (blockEl) {
      updateBlockContextFromElement(blockEl);
    }
  };

  // Ctrl + Right-Click on any hyperlink inside editor jumps directly to target URL!
  const handleEditorContextMenu = (e: ReactMouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const anchorEl = target.closest('a') as HTMLAnchorElement | null;
    if (anchorEl && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const href = anchorEl.getAttribute('href') || '';
      openHrefFromEditor(href);
    }
  };

  const handleEditorMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (
      plusMenuOpen ||
      draggedBlockRef.current ||
      isResizingMedia ||
      pendingMediaDragRef.current?.started
    ) {
      return;
    }
    const editorEl = editorRef.current;
    const docArea = docAreaRef.current;
    const target = e.target as HTMLElement;

    // Detect pointer hovering over an image/video block for quick Feishu overlay controls
    if (editorEl && docArea) {
      const hoverItem = target.closest('.feishu-image, .feishu-video, figure') as HTMLElement | null;
      if (hoverItem && editorEl.contains(hoverItem)) {
        const blockEl = (hoverItem.closest('.feishu-media-row') as HTMLElement | null) || hoverItem;
        const areaRect = docArea.getBoundingClientRect();
        const itemRect = hoverItem.getBoundingClientRect();
        const meta = getMediaMetaFromItem(hoverItem);
        setHoveredMedia((prev) => {
          if (
            prev &&
            prev.itemEl === hoverItem &&
            Math.abs(prev.boxTop - (itemRect.top - areaRect.top)) < 2
          ) {
            return prev;
          }
          return {
            blockEl,
            itemEl: hoverItem,
            boxTop: itemRect.top - areaRect.top,
            boxLeft: itemRect.left - areaRect.left,
            boxWidth: itemRect.width,
            isImage: meta.isImage,
            src: meta.src,
            caption: meta.caption,
          };
        });
      } else if (!target.closest('[data-media-hover-bar]')) {
        setHoveredMedia(null);
      }
    }

    // Detect pointer hovering inside vertical gap between two blocks (for double-click new line)
    if (editorEl && docArea && (target === editorEl || target === docArea)) {
      const rects = (Array.from(editorEl.children) as HTMLElement[]).map((el) => {
        const r = el.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom };
      });
      const gap = resolveInterBlockGapIndex(rects, e.clientY, 4);
      if (gap && gap.insertIndex > 0) {
        const areaRect = docArea.getBoundingClientRect();
        setGapHoverTop(Math.max(0, gap.lineY - areaRect.top));
      } else {
        setGapHoverTop(null);
      }
    } else {
      setGapHoverTop(null);
    }

    const blockEl = resolveTopBlock(target);
    if (blockEl && blockEl !== activeBlockRef.current) {
      updateBlockContextFromElement(blockEl);
    }
  };

  // Double-click image opens Lightbox Preview; Double-click gap between blocks inserts a new blank line
  const handleEditorDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    const target = e.target as HTMLElement;

    const mediaImgWrap = target.closest('.feishu-image, figure') as HTMLElement | null;
    if (mediaImgWrap && editorEl.contains(mediaImgWrap)) {
      const meta = getMediaMetaFromItem(mediaImgWrap);
      if (meta.src) {
        e.preventDefault();
        setLightboxMedia({ kind: 'image', src: meta.src, caption: meta.caption });
        return;
      }
    }

    if (target !== editorEl && target !== docAreaRef.current) return;

    const children = Array.from(editorEl.children) as HTMLElement[];
    const rects = children.map((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom };
    });
    const gap = resolveInterBlockGapIndex(rects, e.clientY, 4);
    if (!gap) return;

    e.preventDefault();
    commitHistoryNow();
    const newP = document.createElement('p');
    newP.innerHTML = '<br/>';
    if (gap.insertIndex >= children.length) {
      editorEl.appendChild(newP);
    } else {
      children[gap.insertIndex].before(newP);
    }
    placeCaretAtEnd(newP);
    updateBlockContextFromElement(newP);
    setGapHoverTop(null);
    setBubblePos(null);
    syncHtmlToParent();
    commitHistoryNow();
  };

  // 4-Corner Feishu-style drag resize
  const startMediaResizeDrag = (
    e: ReactMouseEvent<HTMLElement>,
    edge: MediaResizeHandle = 'bottom-right'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedMedia || !editorRef.current) return;
    commitHistoryNow();

    const { blockEl, itemEl, kind, align } = selectedMedia;
    const targetEl = kind === 'media-row' ? itemEl : blockEl;
    const colEl =
      kind === 'media-row'
        ? (itemEl.closest('.feishu-media-col') as HTMLElement | null) || blockEl
        : editorRef.current;
    const startX = e.clientX;
    const startWidthPx = targetEl.getBoundingClientRect().width;
    const containerWidth = colEl.getBoundingClientRect().width || 680;
    resizeStartRef.current = {
      edge,
      startX,
      startWidthPx,
      containerWidth,
      blockEl,
      itemEl,
      targetEl,
      kind,
      align,
    };
    setIsResizingMedia(true);

    const handleMove = (moveEvent: MouseEvent) => {
      const state = resizeStartRef.current;
      if (!state) return;
      const pct = resolveMediaResizeWidthPct({
        edge: state.edge,
        align: state.align,
        startWidthPx: state.startWidthPx,
        deltaX: moveEvent.clientX - state.startX,
        containerWidth: state.containerWidth,
      });
      state.targetEl.style.width = `${pct}%`;
      const margins = getMediaAlignmentMargins(state.align);
      state.targetEl.style.marginLeft = margins.marginLeft;
      state.targetEl.style.marginRight = margins.marginRight;
      refreshSelectedMediaRect(
        state.blockEl,
        state.itemEl,
        state.kind,
        pct,
        state.align
      );
    };

    const handleUp = () => {
      resizeStartRef.current = null;
      setIsResizingMedia(false);
      syncHtmlToParent();
      commitHistoryNow();
      canvasWrapRef.current?.focus({ preventScroll: true });
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
  };

  const applySelectedMediaAlign = (align: MediaAlign) => {
    if (!selectedMedia) return;
    commitHistoryNow();
    const { blockEl, itemEl, kind, widthPct } = selectedMedia;
    const targetEl = kind === 'media-row' ? itemEl : blockEl;
    const margins = getMediaAlignmentMargins(align);
    targetEl.setAttribute('data-align', align);
    targetEl.style.marginLeft = margins.marginLeft;
    targetEl.style.marginRight = margins.marginRight;
    if (getMediaMetaFromItem(itemEl).isImage) {
      targetEl.style.textAlign = margins.textAlign;
    }
    refreshSelectedMediaRect(blockEl, itemEl, kind, widthPct, align);
    syncHtmlToParent();
    commitHistoryNow();
  };

  const applySelectedMediaCaption = (captionText: string) => {
    if (!selectedMedia) return;
    commitHistoryNow();
    const { blockEl, itemEl, kind, widthPct, align } = selectedMedia;
    const trimmed = captionText.trim();
    const meta = getMediaMetaFromItem(itemEl);

    if (meta.isImage) {
      const img = itemEl.querySelector('img');
      if (img) img.alt = trimmed;
      let capEl = itemEl.querySelector('figcaption');
      if (trimmed) {
        if (!capEl) {
          capEl = document.createElement('figcaption');
          itemEl.appendChild(capEl);
        }
        capEl.textContent = trimmed;
      } else if (capEl) {
        capEl.remove();
      }
    } else {
      let capP = itemEl.querySelector('p');
      if (trimmed) {
        if (!capP) {
          capP = document.createElement('p');
          itemEl.appendChild(capP);
        }
        capP.textContent = trimmed;
      } else if (capP) {
        capP.remove();
      }
    }

    setMediaCaptionInput(trimmed);
    setMediaBarSub(null);
    syncHtmlToParent();
    commitHistoryNow();
    window.requestAnimationFrame(() => {
      refreshSelectedMediaRect(blockEl, itemEl, kind, widthPct, align);
      canvasWrapRef.current?.focus({ preventScroll: true });
    });
  };

  const replaceSelectedMediaSource = (newKind: 'image' | 'video', newUrl: string, caption?: string) => {
    if (!selectedMedia || !newUrl.trim()) return;
    commitHistoryNow();
    const { blockEl, itemEl, kind, widthPct, align } = selectedMedia;
    const existingMeta = getMediaMetaFromItem(itemEl);
    const nextCaption = caption !== undefined ? caption : existingMeta.caption;
    const replacement = buildMediaElement(newKind, newUrl.trim(), nextCaption);

    if (kind === 'media-row' && itemEl !== blockEl && blockEl.contains(itemEl)) {
      replacement.style.width = `${widthPct}%`;
      replacement.style.margin = '0';
      itemEl.replaceWith(replacement);
    } else {
      replacement.style.width = `${widthPct}%`;
      replacement.setAttribute('data-align', align);
      const margins = getMediaAlignmentMargins(align);
      replacement.style.marginLeft = margins.marginLeft;
      replacement.style.marginRight = margins.marginRight;
      blockEl.replaceWith(replacement);
    }

    setMediaReplaceUrl('');
    setMediaBarSub(null);
    normalizeEditorMediaBlocks();
    syncHtmlToParent();
    commitHistoryNow();
    window.requestAnimationFrame(() => selectMediaElement(replacement));
    onToast('媒体已替换');
  };

  const insertParagraphAfterSelectedMedia = () => {
    if (!selectedMedia || !editorRef.current) return;
    commitHistoryNow();
    const { blockEl } = selectedMedia;
    const next = blockEl.nextElementSibling as HTMLElement | null;
    if (next && !isSingleMediaEl(next) && !next.classList.contains('feishu-media-row')) {
      clearMediaSelection();
      placeCaretAtEnd(next);
      updateBlockContextFromElement(next);
      return;
    }
    const p = document.createElement('p');
    p.innerHTML = '<br/>';
    blockEl.after(p);
    clearMediaSelection();
    placeCaretAtEnd(p);
    updateBlockContextFromElement(p);
    syncHtmlToParent();
    commitHistoryNow();
  };

  const deleteSelectedMedia = (targetItemOverride?: HTMLElement, targetBlockOverride?: HTMLElement) => {
    const editorEl = editorRef.current;
    if (!editorEl) return;
    const blockEl = targetBlockOverride || selectedMedia?.blockEl;
    const itemEl = targetItemOverride || selectedMedia?.itemEl;
    if (!blockEl || !editorEl.contains(blockEl)) return;
    const kind = blockEl.classList.contains('feishu-media-row')
      ? 'media-row'
      : selectedMedia?.kind || 'image';

    commitHistoryNow();
    setHoveredMedia(null);

    if (kind === 'media-row' && itemEl && itemEl !== blockEl && blockEl.contains(itemEl)) {
      const colEl = itemEl.closest('.feishu-media-col') as HTMLElement | null;
      itemEl.remove();
      if (colEl && colEl.children.length === 0) {
        colEl.remove();
      }
      normalizeEditorMediaBlocks();
      syncHtmlToParent();
      commitHistoryNow();
      clearMediaSelection();
      canvasWrapRef.current?.focus({ preventScroll: true });
      return;
    }

    const fallback =
      (blockEl.nextElementSibling as HTMLElement | null) ||
      (blockEl.previousElementSibling as HTMLElement | null);
    blockEl.remove();
    if (editorEl.children.length === 0) {
      const p = document.createElement('p');
      p.innerHTML = '<br/>';
      editorEl.appendChild(p);
      placeCaretAtEnd(p);
      updateBlockContextFromElement(p);
    } else if (fallback) {
      updateBlockContextFromElement(fallback);
      const fallbackIsMedia =
        isSingleMediaEl(fallback) || fallback.classList.contains('feishu-media-row');
      if (!fallbackIsMedia) {
        placeCaretAtEnd(fallback);
      } else {
        canvasWrapRef.current?.focus({ preventScroll: true });
      }
    }
    clearMediaSelection();
    syncHtmlToParent();
    commitHistoryNow();
  };

  const filteredCodeLangs = useMemo(() => {
    const q = langSearchQuery.trim().toLowerCase();
    if (!q) return CODE_LANGUAGES;
    return CODE_LANGUAGES.filter((l) => l.toLowerCase().includes(q));
  }, [langSearchQuery]);

  const renderGutterBlockIcon = (badge: string) => {
    switch (badge) {
      case 'H1':
        return <Heading1 className="h-3.5 w-3.5" />;
      case 'H2':
        return <Heading2 className="h-3.5 w-3.5" />;
      case 'H3':
        return <Heading3 className="h-3.5 w-3.5" />;
      case '{}':
        return <Code2 className="h-3.5 w-3.5" />;
      case '“':
        return <Quote className="h-3.5 w-3.5" />;
      case '•':
        return <List className="h-3.5 w-3.5" />;
      case '1.':
        return <ListOrdered className="h-3.5 w-3.5" />;
      case '💡':
        return <Lightbulb className="h-3.5 w-3.5" />;
      case 'IMG':
        return <ImageIcon className="h-3.5 w-3.5" />;
      case 'VID':
        return <Video className="h-3.5 w-3.5" />;
      case 'ROW':
        return <Columns2 className="h-3.5 w-3.5" />;
      default:
        return <Type className="h-3.5 w-3.5" />;
    }
  };

  // Shared draggable Font Size Slider UI (clicking presets keeps panel open until click outside!)
  const renderFontSizeSlider = () => (
    <div className="space-y-2 p-2.5 w-60">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[var(--ink-muted)]">字号</span>
        <span className="font-mono font-semibold text-[var(--accent)] tabular-nums">
          {fontSizePx}px
        </span>
      </div>
      <input
        type="range"
        min={12}
        max={42}
        step={1}
        value={fontSizePx}
        aria-label="字号滑块"
        onInput={(e) =>
          applyFontSize(Number((e.target as HTMLInputElement).value), false)
        }
        onChange={(e) => applyFontSize(Number(e.target.value), false)}
        onPointerUp={() => commitHistoryNow()}
        onKeyUp={() => commitHistoryNow()}
        className="w-full accent-[var(--accent)] cursor-pointer"
      />
      <div className="grid grid-cols-4 gap-1">
        {FONT_SIZE_PRESETS.map((sz) => (
          <button
            key={sz}
            type="button"
            onClick={() => {
              applyFontSize(sz, false);
              commitHistoryNow();
            }}
            className={`rounded-md py-1 font-mono text-[11px] font-medium cursor-pointer ${
              fontSizePx === sz
                ? 'bg-[var(--accent)] text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--ink)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {sz}px
          </button>
        ))}
      </div>
    </div>
  );

  const handleSharedShortcutKeyDown = (
    e: KeyboardEvent | ReactKeyboardEvent<HTMLDivElement>
  ) => {
    if (e.defaultPrevented) return;
    const target = (e.target as HTMLElement | null) || (document.activeElement as HTMLElement | null);

    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const lower = e.key.toLowerCase();
      if (lower !== 'z' && lower !== 'y') return;
      if (isTextEditableField(target)) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (lower === 'z' && e.shiftKey) {
        performRedo();
      } else if (lower === 'y' && !e.shiftKey) {
        performRedo();
      } else if (lower === 'z') {
        performUndo();
      }
      return;
    }

    if (e.key === 'Escape') {
      if (lightboxMedia) {
        e.preventDefault();
        e.stopPropagation();
        setLightboxMedia(null);
        return;
      }
      if (selectedMedia) {
        e.stopPropagation();
        clearMediaSelection();
        return;
      }
    }

    if (selectedMedia && !isTextEditableField(target)) {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        deleteSelectedMedia();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        insertParagraphAfterSelectedMedia();
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const sibling =
          e.key === 'ArrowUp'
            ? (selectedMedia.blockEl.previousElementSibling as HTMLElement | null)
            : (selectedMedia.blockEl.nextElementSibling as HTMLElement | null);
        if (sibling && editorRef.current?.contains(sibling)) {
          e.preventDefault();
          e.stopPropagation();
          if (isSingleMediaEl(sibling) || sibling.classList.contains('feishu-media-row')) {
            selectMediaElement(sibling);
          } else {
            clearMediaSelection();
            placeCaretAtEnd(sibling);
            updateBlockContextFromElement(sibling);
          }
        }
      }
    }
  };

  globalKeyHandlerRef.current = (e: KeyboardEvent) => {
    handleSharedShortcutKeyDown(e);
  };

  const handleCanvasWrapKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    handleSharedShortcutKeyDown(e);
  };

  return (
    <div
      ref={canvasWrapRef}
      tabIndex={-1}
      onKeyDown={handleCanvasWrapKeyDown}
      className="relative flex flex-1 flex-col outline-none"
    >
      {/* Minimal Single-Line Top Bar */}
      <div
        className={`site-chrome sticky top-0 z-30 flex h-11 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg-chrome)] px-3 sm:px-4 backdrop-blur-md ${
          sidebarCollapsed
            ? 'rounded-t-lg'
            : 'rounded-t-lg lg:rounded-tl-none lg:rounded-tr-2xl'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">{topLeftSlot}</div>
        <div className="flex items-center gap-1.5 shrink-0">{topRightSlot}</div>
      </div>

      {/* Unified Pure Feishu Paper Canvas (Compact Left Margin + Inline Cover/Title/Summary + Body) */}
      <div
        onDragOver={handleCanvasDragOver}
        onDragLeave={() => {
          setIsDraggingOver(false);
          setDropIndicator(null);
          setDragMediaOverlay(null);
        }}
        onDrop={handleCanvasDrop}
        className={`relative flex-1 px-3 py-4 sm:px-5 lg:px-6 transition-colors ${
          isDraggingOver
            ? 'bg-[var(--bg-active)]/25 ring-1 ring-inset ring-[var(--accent)]/40'
            : ''
        }`}
      >
        <div className="w-full max-w-[1060px] space-y-2.5">
          {/* Document Cover + Clearly Framed Title/Summary Fields Inside Paper */}
          <div className="pl-12">{docHeaderSlot}</div>

          {/* Live Feishu Document Canvas with Left-Gutter Handle/Plus & Left-Aligned Selection Bubble */}
          <div
            ref={docAreaRef}
            onMouseMove={handleEditorMouseMove}
            onMouseLeave={() => {
              setGapHoverTop(null);
              setHoveredMedia(null);
            }}
            onDoubleClick={handleEditorDoubleClick}
            className="relative pl-12 pt-0"
          >
            {/* Silent Inter-Block Gap Hover Hairline (Vertically Centered, No Guidance Text) */}
            {gapHoverTop !== null && !dropIndicator && !dragMediaOverlay && !mediaDragPreview && (
              <div
                style={{ top: `${gapHoverTop}px` }}
                className="pointer-events-none absolute left-12 right-0 z-10 -translate-y-1/2"
              >
                <div className="h-px w-full bg-[var(--border-strong)]/55" />
              </div>
            )}

            {/* Block Drag-Reorder Horizontal Drop Hairline Indicator */}
            {dropIndicator && (
              <div
                style={{ top: `${dropIndicator.top}px` }}
                className="pointer-events-none absolute left-12 right-0 z-40 h-[2px] -translate-y-1/2 rounded-full bg-[var(--accent)]"
              >
                <span className="absolute -left-[3px] -top-[2px] h-[6px] w-[6px] rounded-full bg-[var(--accent)]" />
              </div>
            )}

            {/* Feishu Left/Right Side-by-Side Drag Merge Hairline Indicator */}
            {dragMediaOverlay &&
              (dragMediaOverlay.zone === 'left' || dragMediaOverlay.zone === 'right') && (
                <div
                  style={{
                    top: `${dragMediaOverlay.top}px`,
                    left:
                      dragMediaOverlay.zone === 'left'
                        ? `${dragMediaOverlay.left - 6}px`
                        : `${dragMediaOverlay.left + dragMediaOverlay.width + 6}px`,
                    height: `${dragMediaOverlay.height}px`,
                  }}
                  className="pointer-events-none absolute z-50 w-[2px] -translate-x-1/2 rounded-full bg-[var(--accent)]"
                >
                  <span className="absolute -top-[3px] -left-[2px] h-[6px] w-[6px] rounded-full bg-[var(--accent)]" />
                </div>
              )}

            {/* Feishu Pointer Drag 4-Direction (上下左右) Live Crisp Hairline + Floating Thumbnail Ghost */}
            {mediaDragPreview?.indicator?.kind === 'vertical' && (
              <div
                data-testid="media-drop-line-vertical"
                style={{
                  top: `${mediaDragPreview.indicator.top}px`,
                  left: `${mediaDragPreview.indicator.left}px`,
                  height: `${mediaDragPreview.indicator.height}px`,
                }}
                className="pointer-events-none absolute z-50 w-[2px] -translate-x-1/2 rounded-full bg-[var(--accent)]"
              >
                <span className="absolute -top-[3px] -left-[2px] h-[6px] w-[6px] rounded-full bg-[var(--accent)]" />
              </div>
            )}
            {mediaDragPreview?.indicator?.kind === 'horizontal' && (
              <div
                data-testid="media-drop-line-horizontal"
                style={{
                  top: `${mediaDragPreview.indicator.top}px`,
                  left: `${mediaDragPreview.indicator.left}px`,
                  width: `${mediaDragPreview.indicator.width}px`,
                }}
                className="pointer-events-none absolute z-50 h-[2px] -translate-y-1/2 rounded-full bg-[var(--accent)]"
              >
                <span className="absolute -left-[3px] -top-[2px] h-[6px] w-[6px] rounded-full bg-[var(--accent)]" />
              </div>
            )}
            {mediaDragPreview?.ghost && (
              <div
                style={{
                  left: `${mediaDragPreview.ghost.x + 14}px`,
                  top: `${mediaDragPreview.ghost.y + 14}px`,
                }}
                className="glass-modal pointer-events-none fixed z-[90] overflow-hidden rounded-md border border-[var(--border)] shadow-xl"
              >
                {mediaDragPreview.ghost.isImage && mediaDragPreview.ghost.src ? (
                  <img
                    src={mediaDragPreview.ghost.src}
                    alt=""
                    className="h-24 w-36 object-cover opacity-90"
                  />
                ) : (
                  <div className="flex h-16 w-44 items-center gap-2 px-3 text-xs font-medium text-[var(--ink)]">
                    <Video className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                    <span className="truncate">{mediaDragPreview.ghost.label || '视频'}</span>
                  </div>
                )}
              </div>
            )}

            {/* Feishu Hover Quick Overlay Bar on Unselected or Row Media Items */}
            {hoveredMedia &&
              !isResizingMedia &&
              !mediaDragPreview &&
              !draggedBlockRef.current &&
              hoveredMedia.itemEl !== selectedMedia?.itemEl && (
              <div
                data-media-hover-bar="true"
                data-testid="media-hover-bar"
                style={{
                  top: `${Math.max(4, hoveredMedia.boxTop + 6)}px`,
                  left: `${Math.max(52, hoveredMedia.boxLeft + hoveredMedia.boxWidth - 58)}px`,
                }}
                onMouseDown={(e) => e.preventDefault()}
                className="glass-modal absolute z-40 flex items-center gap-0.5 rounded-lg border border-[var(--border)] px-1 py-0.5 shadow-sm"
              >
                {hoveredMedia.isImage && hoveredMedia.src && (
                  <button
                    type="button"
                    title="预览大图"
                    onClick={() =>
                      setLightboxMedia({
                        kind: 'image',
                        src: hoveredMedia.src,
                        caption: hoveredMedia.caption,
                      })
                    }
                    className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  title="删除"
                  onClick={() =>
                    deleteSelectedMedia(hoveredMedia.itemEl, hoveredMedia.blockEl)
                  }
                  className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}

            {/* Feishu 4-Corner Circular Resize Handles & Centered Non-Wrapping Top Toolbar */}
            {selectedMedia && !mediaDragPreview && (
              <>
                {/* Top-Left Corner Handle */}
                <div
                  data-media-resize-handle="top-left"
                  onMouseDown={(e) => startMediaResizeDrag(e, 'top-left')}
                  title="拖角缩放"
                  style={{
                    top: `${selectedMedia.boxTop - 9}px`,
                    left: `${selectedMedia.boxLeft - 9}px`,
                  }}
                  className="group absolute z-40 flex h-[18px] w-[18px] cursor-nwse-resize items-center justify-center"
                >
                  <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-[var(--accent)] bg-white shadow-xs transition-transform group-hover:scale-125" />
                </div>
                {/* Top-Right Corner Handle */}
                <div
                  data-media-resize-handle="top-right"
                  onMouseDown={(e) => startMediaResizeDrag(e, 'top-right')}
                  title="拖角缩放"
                  style={{
                    top: `${selectedMedia.boxTop - 9}px`,
                    left: `${selectedMedia.boxLeft + selectedMedia.boxWidth - 9}px`,
                  }}
                  className="group absolute z-40 flex h-[18px] w-[18px] cursor-nesw-resize items-center justify-center"
                >
                  <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-[var(--accent)] bg-white shadow-xs transition-transform group-hover:scale-125" />
                </div>
                {/* Bottom-Left Corner Handle */}
                <div
                  data-media-resize-handle="bottom-left"
                  onMouseDown={(e) => startMediaResizeDrag(e, 'bottom-left')}
                  title="拖角缩放"
                  style={{
                    top: `${selectedMedia.boxTop + selectedMedia.boxHeight - 9}px`,
                    left: `${selectedMedia.boxLeft - 9}px`,
                  }}
                  className="group absolute z-40 flex h-[18px] w-[18px] cursor-nesw-resize items-center justify-center"
                >
                  <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-[var(--accent)] bg-white shadow-xs transition-transform group-hover:scale-125" />
                </div>
                {/* Bottom-Right Corner Handle */}
                <div
                  data-media-resize-handle="bottom-right"
                  onMouseDown={(e) => startMediaResizeDrag(e, 'bottom-right')}
                  title="拖角缩放"
                  style={{
                    top: `${selectedMedia.boxTop + selectedMedia.boxHeight - 9}px`,
                    left: `${selectedMedia.boxLeft + selectedMedia.boxWidth - 9}px`,
                  }}
                  className="group absolute z-40 flex h-[18px] w-[18px] cursor-nwse-resize items-center justify-center"
                >
                  <span className="h-2.5 w-2.5 rounded-full border-[1.5px] border-[var(--accent)] bg-white shadow-xs transition-transform group-hover:scale-125" />
                </div>

                {/* Live Width / Pixel Badge While Drag-Resizing */}
                {isResizingMedia && (
                  <div
                    style={{
                      top: `${selectedMedia.boxTop + selectedMedia.boxHeight - 32}px`,
                      left: `${selectedMedia.boxLeft + selectedMedia.boxWidth / 2}px`,
                    }}
                    className="pointer-events-none absolute z-50 -translate-x-1/2 rounded-full bg-[#171615]/88 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-white shadow-md backdrop-blur-sm tabular-nums"
                  >
                    {selectedMedia.widthPct}% · {Math.round(selectedMedia.boxWidth)}px
                  </div>
                )}

                {/* Centered Above-Media Floating Toolbar (Never wraps based on image width; wraps only on narrow mobile window) */}
                <div
                  data-testid="media-floating-bar"
                  data-media-toolbar="true"
                  style={{
                    top: `${selectedMedia.barTop}px`,
                    left: `${selectedMedia.barCenterLeft}px`,
                    transform: 'translateX(-50%)',
                  }}
                  onMouseDown={(e) => {
                    const t = e.target as HTMLElement;
                    if (!['INPUT', 'TEXTAREA'].includes(t.tagName)) {
                      e.preventDefault();
                    }
                  }}
                  className="glass-modal absolute z-50 inline-flex items-center gap-0.5 whitespace-nowrap rounded-md border border-[var(--border-strong)] px-1.5 py-1 text-xs shadow-xl max-sm:max-w-[calc(100vw-24px)] max-sm:flex-wrap"
                >
                  <button
                    type="button"
                    title="左对齐"
                    onClick={() => applySelectedMediaAlign('left')}
                    className={`${iconBtnCls} ${
                      selectedMedia.align === 'left'
                        ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                        : ''
                    }`}
                  >
                    <AlignLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="居中"
                    onClick={() => applySelectedMediaAlign('center')}
                    className={`${iconBtnCls} ${
                      selectedMedia.align === 'center'
                        ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                        : ''
                    }`}
                  >
                    <AlignCenter className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="右对齐"
                    onClick={() => applySelectedMediaAlign('right')}
                    className={`${iconBtnCls} ${
                      selectedMedia.align === 'right'
                        ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                        : ''
                    }`}
                  >
                    <AlignRight className="h-3.5 w-3.5" />
                  </button>

                  <span className="mx-0.5 h-3.5 w-[1px] bg-[var(--border)]" />

                  {getMediaMetaFromItem(selectedMedia.itemEl).isImage && (
                    <button
                      type="button"
                      title="大图预览"
                      onClick={() => {
                        const m = getMediaMetaFromItem(selectedMedia.itemEl);
                        if (m.src) {
                          setLightboxMedia({ kind: 'image', src: m.src, caption: m.caption });
                        }
                      }}
                      className={iconBtnCls}
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    type="button"
                    title="编辑图注"
                    onClick={() =>
                      setMediaBarSub((prev) => (prev === 'caption' ? null : 'caption'))
                    }
                    className={`${iconBtnCls} ${
                      mediaBarSub === 'caption'
                        ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                        : ''
                    }`}
                  >
                    <MessageSquareText className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    title="替换图片或视频"
                    onClick={() =>
                      setMediaBarSub((prev) => (prev === 'replace' ? null : 'replace'))
                    }
                    className={`${iconBtnCls} ${
                      mediaBarSub === 'replace'
                        ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                        : ''
                    }`}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>

                  <span className="mx-0.5 h-3.5 w-[1px] bg-[var(--border)]" />

                  <button
                    type="button"
                    title="删除当前媒体"
                    onClick={() => deleteSelectedMedia()}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  {mediaBarSub === 'caption' && (
                    <div className="glass-modal absolute left-1/2 top-full z-50 mt-1.5 flex w-72 -translate-x-1/2 items-center gap-1.5 rounded-md border border-[var(--border)] p-2 shadow-xl">
                      <input
                        type="text"
                        value={mediaCaptionInput}
                        onChange={(e) => setMediaCaptionInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            applySelectedMediaCaption(mediaCaptionInput);
                          }
                        }}
                        placeholder="输入图片/视频说明文字..."
                        className="h-7 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 text-xs text-[var(--ink)] focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => applySelectedMediaCaption(mediaCaptionInput)}
                        className="h-7 shrink-0 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        保存
                      </button>
                      {mediaCaptionInput && (
                        <button
                          type="button"
                          onClick={() => applySelectedMediaCaption('')}
                          className="h-7 shrink-0 rounded-lg bg-[var(--bg-subtle)] px-2 text-xs text-[var(--ink-muted)] hover:text-red-500 cursor-pointer"
                        >
                          清除
                        </button>
                      )}
                    </div>
                  )}

                  {mediaBarSub === 'replace' && (
                    <div className="glass-modal absolute left-1/2 top-full z-50 mt-1.5 w-72 -translate-x-1/2 space-y-1.5 rounded-md border border-[var(--border)] p-2 shadow-xl">
                      <div className="flex items-center gap-1.5">
                        <label className="inline-flex h-7 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg bg-[var(--accent)] px-2 text-[11px] font-semibold text-white hover:bg-[var(--accent-hover)]">
                          <ImagePlus className="h-3 w-3" />
                          <span>上传替换</span>
                          <input
                            type="file"
                            accept="image/*,video/mp4,video/webm,video/ogg"
                            className="sr-only"
                            onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                              const inputEl = e.currentTarget;
                              const f = inputEl.files?.[0];
                              if (!f) return;
                              setUploadingMedia(true);
                              try {
                                const url = await uploadMediaAsset(f, onRefreshMedia);
                                const kind = f.type.startsWith('video/') ? 'video' : 'image';
                                replaceSelectedMediaSource(kind, url);
                              } catch (err) {
                                onError((err as Error).message);
                              } finally {
                                setUploadingMedia(false);
                                inputEl.value = '';
                                inputEl.blur();
                              }
                            }}
                          />
                        </label>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          value={mediaReplaceUrl}
                          onChange={(e) => setMediaReplaceUrl(e.target.value)}
                          placeholder="或粘贴新图片/视频链接..."
                          className="h-7 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 font-mono text-xs text-[var(--ink)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!mediaReplaceUrl.trim()) return;
                            const isVid =
                              !getMediaMetaFromItem(selectedMedia.itemEl).isImage ||
                              /\.(mp4|webm|ogg)(\?|$)/i.test(mediaReplaceUrl.trim());
                            replaceSelectedMediaSource(isVid ? 'video' : 'image', mediaReplaceUrl);
                          }}
                          className="h-7 shrink-0 rounded-lg bg-[var(--bg-subtle)] px-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          替换
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}


            {/* FLOATING SELECTION BUBBLE TOOLBAR (Left-Aligned, Never Jumps Horizontally!) */}
            {bubblePos && (
              <div
                data-testid="selection-bubble-bar"
                data-bubble-popover="true"
                style={{
                  top: `${bubblePos.top}px`,
                  left: '48px',
                }}
                onMouseDown={(e) => {
                  const t = e.target as HTMLElement;
                  if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) {
                    e.preventDefault();
                  }
                }}
                className="glass-modal absolute z-50 flex items-center gap-0.5 rounded-md border border-[var(--border-strong)] px-1.5 py-1 shadow-xl"
              >
                <button
                  type="button"
                  title="正文"
                  onClick={() => applyBlockTag('P')}
                  className={`${iconBtnCls} font-serif text-xs font-bold ${
                    activeBlockTag === 'P'
                      ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                      : ''
                  }`}
                >
                  T
                </button>
                <button
                  type="button"
                  title="H1 标题"
                  onClick={() => applyBlockTag('H1')}
                  className={`${iconBtnCls} ${
                    activeBlockTag === 'H1'
                      ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                      : ''
                  }`}
                >
                  <Heading1 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="H2 标题"
                  onClick={() => applyBlockTag('H2')}
                  className={`${iconBtnCls} ${
                    activeBlockTag === 'H2'
                      ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                      : ''
                  }`}
                >
                  <Heading2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="H3 标题"
                  onClick={() => applyBlockTag('H3')}
                  className={`${iconBtnCls} ${
                    activeBlockTag === 'H3'
                      ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                      : ''
                  }`}
                >
                  <Heading3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="有序列表"
                  onClick={() => handleInsertList('OL')}
                  className={`${iconBtnCls} ${
                    activeBlockTag === 'OL'
                      ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                      : ''
                  }`}
                >
                  <ListOrdered className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="无序列表"
                  onClick={() => handleInsertList('UL')}
                  className={`${iconBtnCls} ${
                    activeBlockTag === 'UL'
                      ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                      : ''
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>

                <span className="mx-0.5 h-3.5 w-[1px] bg-[var(--border)]" />

                <button
                  type="button"
                  title="拖动调整字号"
                  onClick={() =>
                    setBubbleSubMenu((prev) => (prev === 'size' ? null : 'size'))
                  }
                  className={`${iconBtnCls} ${
                    bubbleSubMenu === 'size' ? 'bg-[var(--bg-active)] text-[var(--accent)]' : ''
                  }`}
                >
                  <Type className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="加粗"
                  onClick={() => execCmd('bold')}
                  className={iconBtnCls}
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="斜体"
                  onClick={() => execCmd('italic')}
                  className={iconBtnCls}
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="下划线"
                  onClick={() => execCmd('underline')}
                  className={iconBtnCls}
                >
                  <Underline className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="文字颜色与背景色"
                  onClick={() =>
                    setBubbleSubMenu((prev) => (prev === 'color' ? null : 'color'))
                  }
                  className={iconBtnCls}
                >
                  <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
                </button>

                <span className="mx-0.5 h-3.5 w-[1px] bg-[var(--border)]" />

                <button
                  type="button"
                  title="左对齐"
                  onClick={() => execCmd('justifyLeft')}
                  className={iconBtnCls}
                >
                  <AlignLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="居中对齐"
                  onClick={() => execCmd('justifyCenter')}
                  className={iconBtnCls}
                >
                  <AlignCenter className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="右对齐"
                  onClick={() => execCmd('justifyRight')}
                  className={iconBtnCls}
                >
                  <AlignRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="两端对齐"
                  onClick={() => execCmd('justifyFull')}
                  className={iconBtnCls}
                >
                  <AlignJustify className="h-3.5 w-3.5" />
                </button>

                <span className="mx-0.5 h-3.5 w-[1px] bg-[var(--border)]" />

                <button
                  type="button"
                  title="添加超链接"
                  onClick={() => {
                    const sel = window.getSelection();
                    if (sel && sel.toString().trim()) {
                      setLinkText(sel.toString().trim());
                    }
                    setBubbleSubMenu((prev) => (prev === 'link' ? null : 'link'));
                  }}
                  className={iconBtnCls}
                >
                  <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                </button>
                <button
                  type="button"
                  title="转为高亮块"
                  onClick={handleInsertCallout}
                  className={iconBtnCls}
                >
                  <Lightbulb className="h-3.5 w-3.5 text-[var(--accent)]" />
                </button>
                <button
                  type="button"
                  title="转为代码块"
                  onClick={handleInsertCodeBlock}
                  className={iconBtnCls}
                >
                  <Code2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                </button>

                {/* Bubble Sub-Menus (Left-Aligned: Draggable Size Slider / Color / Link) */}
                {bubbleSubMenu === 'size' && (
                  <div className="glass-modal absolute left-0 top-full z-50 mt-1.5 rounded-md border border-[var(--border)] shadow-xl">
                    {renderFontSizeSlider()}
                  </div>
                )}

                {bubbleSubMenu === 'color' && (
                  <div className="glass-modal absolute left-0 top-full z-50 mt-1.5 w-48 rounded-md border border-[var(--border)] p-2.5 shadow-xl space-y-2">
                    <div className="grid grid-cols-4 gap-1.5">
                      {TEXT_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          title={c.label}
                          onClick={() => {
                            execCmd('foreColor', c.value);
                            setBubbleSubMenu(null);
                          }}
                          className="flex h-6 items-center justify-center rounded-md border border-[var(--border)] hover:scale-105 cursor-pointer"
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{ backgroundColor: c.value }}
                          />
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-6 gap-1 pt-1 border-t border-[var(--border)]">
                      {BG_HIGHLIGHTS.map((bg) => (
                        <button
                          key={bg.label}
                          type="button"
                          onClick={() => {
                            execCmd('hiliteColor', bg.value);
                            setBubbleSubMenu(null);
                          }}
                          className="h-6 rounded-md border border-[var(--border)] text-[10px] font-medium text-[#171615] cursor-pointer"
                          style={{
                            backgroundColor:
                              bg.value === 'transparent' ? 'var(--bg-subtle)' : bg.value,
                          }}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {bubbleSubMenu === 'link' && (
                  <div className="glass-modal absolute left-0 top-full z-50 mt-1.5 flex w-64 items-center gap-1.5 rounded-md border border-[var(--border)] p-2 shadow-xl">
                    <input
                      type="url"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="https://..."
                      className="h-7 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 font-mono text-xs text-[var(--ink)] focus:outline-none"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={handleInsertLink}
                      className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      确定
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Uniform Left-Gutter Handle/Plus (Fixed 36x24 Handle & 24x24 Plus aligned on same track) */}
            {!bubblePos && (
              <div
                data-gutter-popover="true"
                style={{ top: `${gutterState.top}px` }}
                onMouseEnter={() => {
                  clearHoverCloseTimer();
                  setPlusMenuOpen(true);
                }}
                onMouseLeave={scheduleHoverClose}
                className="absolute left-0 z-30 flex w-9 justify-end transition-[top] duration-100"
              >
              {gutterState.mode === 'plus' ? (
                <button
                  type="button"
                  data-testid="line-plus-trigger"
                  title="插入"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setBubblePos(null);
                    setPlusMenuOpen(true);
                    setPlusSubPanel(null);
                  }}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                    plusMenuOpen
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-xs'
                      : 'border-[var(--border)]/80 bg-[var(--bg-card)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] shadow-2xs'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  draggable
                  data-testid="line-block-handle"
                  title="段落"
                  onDragStart={handleBlockHandleDragStart}
                  onDragEnd={handleBlockHandleDragEnd}
                  onMouseDown={(e) => {
                    if (e.button === 0) {
                      setBubblePos(null);
                      setPlusMenuOpen(true);
                    }
                  }}
                  className={`inline-flex h-6 w-9 items-center justify-between rounded-md border px-1.5 transition-colors cursor-grab active:cursor-grabbing ${
                    plusMenuOpen
                      ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--accent)] shadow-xs'
                      : 'border-[var(--border)]/80 bg-[var(--bg-card)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] shadow-2xs'
                  }`}
                >
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                    {renderGutterBlockIcon(gutterState.badge)}
                  </span>
                  <GripVertical className="h-3 w-3 shrink-0 opacity-60" />
                </button>
              )}

              {/* Context-Sensitive Feishu Popover (Auto-flips upward when near bottom!) */}
              {plusMenuOpen && !bubblePos && (
                <div
                  data-testid="line-plus-menu"
                  onMouseEnter={clearHoverCloseTimer}
                  onMouseDown={(e) => {
                    // Only preventDefault on non-input controls so inputs remain typeable
                    const t = e.target as HTMLElement;
                    if (!['INPUT', 'TEXTAREA'].includes(t.tagName)) {
                      e.preventDefault();
                    }
                  }}
                  className={`glass-modal absolute left-0 z-50 w-64 rounded-lg border border-[var(--border)] p-2.5 shadow-xl ${
                    gutterState.openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
                  }`}
                >
                  {gutterState.isEmptyLine ? (
                    /* CASE A: Empty Line -> Rich Feishu Insert Menu (基础 + 常用) */
                    <div className="space-y-2.5">
                      <div className="px-1 text-[11px] font-semibold text-[var(--ink-subtle)]">
                        基础
                      </div>

                      <div className="grid grid-cols-6 gap-1">
                        <button
                          type="button"
                          title="正文"
                          onClick={() => applyBlockTag('P', true)}
                          className={`${iconBtnCls} font-serif text-xs font-bold`}
                        >
                          T
                        </button>
                        <button
                          type="button"
                          title="一级标题"
                          onClick={() => applyBlockTag('H1', true)}
                          className={iconBtnCls}
                        >
                          <Heading1 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="二级标题"
                          onClick={() => applyBlockTag('H2', true)}
                          className={iconBtnCls}
                        >
                          <Heading2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="三级标题"
                          onClick={() => applyBlockTag('H3', true)}
                          className={iconBtnCls}
                        >
                          <Heading3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="有序列表"
                          onClick={() => handleInsertList('OL', true)}
                          className={iconBtnCls}
                        >
                          <ListOrdered className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="无序列表"
                          onClick={() => handleInsertList('UL', true)}
                          className={iconBtnCls}
                        >
                          <List className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="代码块"
                          onClick={handleInsertCodeBlock}
                          className={iconBtnCls}
                        >
                          <Code2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="引用段落"
                          onClick={() => applyBlockTag('BLOCKQUOTE', true)}
                          className={iconBtnCls}
                        >
                          <Quote className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="高亮块"
                          onClick={handleInsertCallout}
                          className={iconBtnCls}
                        >
                          <Lightbulb className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="超链接"
                          onClick={() =>
                            setPlusSubPanel((p) => (p === 'link' ? null : 'link'))
                          }
                          className={iconBtnCls}
                        >
                          <Link2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="左对齐"
                          onClick={() => execCmd('justifyLeft', undefined, true)}
                          className={iconBtnCls}
                        >
                          <AlignLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="两端对齐"
                          onClick={() => execCmd('justifyFull', undefined, true)}
                          className={iconBtnCls}
                        >
                          <AlignJustify className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="border-t border-[var(--border)] pt-2 space-y-0.5">
                        <label className="flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)]">
                          <ImageIcon className="h-4 w-4 text-amber-500 shrink-0" />
                          <span>{uploadingMedia ? '上传中...' : '图片'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            className="sr-only"
                            onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                              const inputEl = e.currentTarget;
                              const files = Array.from(inputEl.files || []);
                              if (files.length === 0) return;
                              setUploadingMedia(true);
                              try {
                                const nodes: HTMLElement[] = [];
                                for (const f of files.slice(0, 12)) {
                                  const url = await uploadMediaAsset(f, onRefreshMedia);
                                  nodes.push(buildMediaElement('image', url, ''));
                                }
                                insertMediaBlocksIntoCanvas(nodes);
                                setPlusMenuOpen(false);
                                setPlusSubPanel(null);
                                onToast(nodes.length > 1 ? `已插入 ${nodes.length} 张图片` : '图片已插入');
                              } catch (err) {
                                onError((err as Error).message);
                              } finally {
                                setUploadingMedia(false);
                                inputEl.value = '';
                                inputEl.blur();
                              }
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            setPlusSubPanel((p) => (p === 'video' ? null : 'video'))
                          }
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <Video className="h-4 w-4 text-sky-500 shrink-0" />
                          <span>视频</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleInsertCallout}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <Lightbulb className="h-4 w-4 text-[var(--accent)] shrink-0" />
                          <span>高亮块</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleInsertCodeBlock}
                          className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <Code2 className="h-4 w-4 text-emerald-500 shrink-0" />
                          <span>代码块</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* CASE B: Existing Text/Block Line -> Feishu Block Handle Menu */
                    <div className="space-y-2">
                      {/* Row 1: Block conversion icons */}
                      <div className="grid grid-cols-6 gap-1 rounded-md bg-[var(--bg-subtle)]/70 p-1">
                        <button
                          type="button"
                          title="正文"
                          onClick={() => applyBlockTag('P', true)}
                          className={`${iconBtnCls} font-serif text-xs font-bold ${
                            activeBlockTag === 'P'
                              ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                              : ''
                          }`}
                        >
                          T
                        </button>
                        <button
                          type="button"
                          title="H1 标题"
                          onClick={() => applyBlockTag('H1', true)}
                          className={`${iconBtnCls} ${
                            activeBlockTag === 'H1'
                              ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                              : ''
                          }`}
                        >
                          <Heading1 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="H2 标题"
                          onClick={() => applyBlockTag('H2', true)}
                          className={`${iconBtnCls} ${
                            activeBlockTag === 'H2'
                              ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                              : ''
                          }`}
                        >
                          <Heading2 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="H3 标题"
                          onClick={() => applyBlockTag('H3', true)}
                          className={`${iconBtnCls} ${
                            activeBlockTag === 'H3'
                              ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                              : ''
                          }`}
                        >
                          <Heading3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="有序列表"
                          onClick={() => handleInsertList('OL', true)}
                          className={`${iconBtnCls} ${
                            activeBlockTag === 'OL'
                              ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                              : ''
                          }`}
                        >
                          <ListOrdered className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="无序列表"
                          onClick={() => handleInsertList('UL', true)}
                          className={`${iconBtnCls} ${
                            activeBlockTag === 'UL'
                              ? 'bg-[var(--bg-active)] text-[var(--accent)]'
                              : ''
                          }`}
                        >
                          <List className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Row 2: Text formatting + Slider Size + Color + Link */}
                      <div className="grid grid-cols-6 gap-1">
                        <button
                          type="button"
                          title="加粗"
                          onClick={() => execCmd('bold', undefined, true)}
                          className={iconBtnCls}
                        >
                          <Bold className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="斜体"
                          onClick={() => execCmd('italic', undefined, true)}
                          className={iconBtnCls}
                        >
                          <Italic className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="下划线"
                          onClick={() => execCmd('underline', undefined, true)}
                          className={iconBtnCls}
                        >
                          <Underline className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="拖动字号"
                          onClick={() =>
                            setPlusSubPanel((p) => (p === 'size' ? null : 'size'))
                          }
                          className={iconBtnCls}
                        >
                          <Type className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title="颜色与高亮"
                          onClick={() =>
                            setPlusSubPanel((p) => (p === 'color' ? null : 'color'))
                          }
                          className={iconBtnCls}
                        >
                          <Palette className="h-3.5 w-3.5 text-[var(--accent)]" />
                        </button>
                        <button
                          type="button"
                          title="超链接"
                          onClick={() =>
                            setPlusSubPanel((p) => (p === 'link' ? null : 'link'))
                          }
                          className={iconBtnCls}
                        >
                          <Link2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                        </button>
                      </div>

                      {/* Row 3: Alignment (Left / Center / Right / Justify) */}
                      <div className="flex items-center justify-between border-t border-[var(--border)] pt-1.5">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            title="左对齐"
                            onClick={() => execCmd('justifyLeft', undefined, true)}
                            className={iconBtnCls}
                          >
                            <AlignLeft className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="居中对齐"
                            onClick={() => execCmd('justifyCenter', undefined, true)}
                            className={iconBtnCls}
                          >
                            <AlignCenter className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="右对齐"
                            onClick={() => execCmd('justifyRight', undefined, true)}
                            className={iconBtnCls}
                          >
                            <AlignRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="两端对齐"
                            onClick={() => execCmd('justifyFull', undefined, true)}
                            className={iconBtnCls}
                          >
                            <AlignJustify className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            title="复制整段"
                            onClick={handleDuplicateCurrentBlock}
                            className={iconBtnCls}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="删除整段"
                            onClick={handleDeleteCurrentBlock}
                            className={`${iconBtnCls} hover:text-red-500`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Shared Sub-Panels inside Gutter Menu */}
                  {plusSubPanel === 'size' && (
                    <div className="mt-2 border-t border-[var(--border)] pt-1">
                      {renderFontSizeSlider()}
                    </div>
                  )}

                  {plusSubPanel === 'color' && (
                    <div className="mt-2 space-y-2 border-t border-[var(--border)] pt-2">
                      <div className="grid grid-cols-4 gap-1.5">
                        {TEXT_COLORS.map((c) => (
                          <button
                            key={c.value}
                            type="button"
                            title={c.label}
                            onClick={() => {
                              execCmd('foreColor', c.value);
                              setPlusSubPanel(null);
                            }}
                            className="flex h-6 items-center justify-center rounded-md border border-[var(--border)] hover:scale-105 cursor-pointer"
                          >
                            <span
                              className="h-3.5 w-3.5 rounded-full"
                              style={{ backgroundColor: c.value }}
                            />
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {BG_HIGHLIGHTS.map((bg) => (
                          <button
                            key={bg.label}
                            type="button"
                            onClick={() => {
                              execCmd('hiliteColor', bg.value);
                              setPlusSubPanel(null);
                            }}
                            className="h-6 rounded-md border border-[var(--border)] text-[10px] font-medium text-[#171615] cursor-pointer"
                            style={{
                              backgroundColor:
                                bg.value === 'transparent'
                                  ? 'var(--bg-subtle)'
                                  : bg.value,
                            }}
                          >
                            {bg.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {plusSubPanel === 'link' && (
                    <div className="mt-2 space-y-1.5 border-t border-[var(--border)] pt-2">
                      <input
                        type="text"
                        value={linkText}
                        onChange={(e) => setLinkText(e.target.value)}
                        placeholder="链接文字"
                        className="h-7 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 text-xs text-[var(--ink)] focus:outline-none"
                      />
                      <div className="flex gap-1">
                        <input
                          type="url"
                          value={linkUrl}
                          onChange={(e) => setLinkUrl(e.target.value)}
                          placeholder="https://..."
                          className="h-7 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 font-mono text-xs text-[var(--ink)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleInsertLink}
                          className="h-7 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          确定
                        </button>
                      </div>
                    </div>
                  )}

                  {plusSubPanel === 'video' && (
                    <div className="mt-2 space-y-1.5 border-t border-[var(--border)] pt-2">
                      <label className="flex h-7 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] text-xs font-semibold text-white hover:bg-[var(--accent-hover)]">
                        <Video className="h-3.5 w-3.5" />
                        <span>{uploadingMedia ? '上传中...' : '上传本地视频'}</span>
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/ogg"
                          className="sr-only"
                          onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                            const inputEl = e.currentTarget;
                            const f = inputEl.files?.[0];
                            if (!f) return;
                            setUploadingMedia(true);
                            try {
                              const url = await uploadMediaAsset(f, onRefreshMedia);
                              handleInsertVideoUrl(url, '');
                              onToast('视频已插入');
                            } catch (err) {
                              onError((err as Error).message);
                            } finally {
                              setUploadingMedia(false);
                              inputEl.value = '';
                              inputEl.blur();
                            }
                          }}
                        />
                      </label>
                      <div className="flex gap-1">
                        <input
                          type="url"
                          value={mediaUrlInput}
                          onChange={(e) => setMediaUrlInput(e.target.value)}
                          placeholder="视频链接..."
                          className="h-7 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 font-mono text-xs text-[var(--ink)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleInsertVideoUrl(mediaUrlInput)}
                          className="h-7 rounded-lg bg-[var(--bg-subtle)] px-2 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          插入
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
              </div>
            )}

            {/* Active Hyperlink Preview & Jump Bar (Works alongside Ctrl+Left/Right-Click) */}
            {activeLink && (
              <div
                data-link-preview="true"
                style={{ top: `${activeLink.top}px`, left: '48px' }}
                onMouseDown={(e) => e.preventDefault()}
                className="absolute z-40 flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1 text-xs shadow-lg"
              >
                <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                <span className="max-w-[240px] truncate font-mono text-[11px] text-[var(--ink-muted)]">
                  {activeLink.href}
                </span>
                <button
                  type="button"
                  onClick={() => openHrefFromEditor(activeLink.href)}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-active)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:opacity-85 cursor-pointer"
                >
                  <span>打开</span>
                  <ExternalLink className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="取消超链接"
                  onClick={() => {
                    commitHistoryNow();
                    const textNode = document.createTextNode(
                      activeLink.el.textContent || ''
                    );
                    activeLink.el.replaceWith(textNode);
                    setActiveLink(null);
                    syncHtmlToParent();
                    commitHistoryNow();
                  }}
                  className="rounded p-0.5 text-[var(--ink-subtle)] hover:text-red-500 cursor-pointer"
                >
                  <Unlink className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Feishu-Style Fixed Header + Aligned Per-Line Numbers (No Vertical Line) + Controls */}
            {codeBlockLayouts.map((cb, cbIdx) => {
              const isDropdownOpen = langDropdownTargetEl === cb.el;
              const isCopied = copiedCodeEl === cb.el;
              const headerH = 34;
              const bodyViewportH = Math.max(0, cb.height - headerH - 2);
              return (
                <div key={`cb-overlay-${cbIdx}`}>
                  {/* Fixed Top Header Bar pinned over scrollable <pre> */}
                  <div
                    data-testid="codeblock-toolbar"
                    data-code-popover="true"
                    style={{
                      top: `${cb.top + 1}px`,
                      left: `${cb.left + 1}px`,
                      width: `${Math.max(0, cb.width - 2)}px`,
                      height: `${headerH}px`,
                    }}
                    onMouseDown={(e) => {
                      const t = e.target as HTMLElement;
                      if (!['INPUT', 'TEXTAREA'].includes(t.tagName)) {
                        e.preventDefault();
                      }
                    }}
                    className={`absolute z-30 flex items-center justify-between gap-2 bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--ink-muted)] ${
                      cb.collapsed
                        ? 'rounded-[5px]'
                        : 'rounded-t-[5px] border-b border-[var(--border)]/70'
                    }`}
                  >
                    {/* Top-Left Clickable Collapse / Expand Triangle + Title */}
                    <button
                      type="button"
                      data-testid="editor-codeblock-collapse-btn"
                      onClick={() => {
                        commitHistoryNow();
                        const nextCollapsed = !cb.collapsed;
                        cb.el.setAttribute('data-collapsed', nextCollapsed ? 'true' : 'false');
                        syncEditorCodeBlocks();
                        syncHtmlToParent();
                        commitHistoryNow();
                      }}
                      className="inline-flex h-6 items-center gap-1.5 rounded-[4px] px-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
                    >
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform duration-150 ${
                          cb.collapsed ? '-rotate-90' : ''
                        }`}
                      />
                      <span>代码块</span>
                      {cb.collapsed && (
                        <span className="rounded-[4px] bg-[var(--bg-card)]/85 px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-subtle)]">
                          {cb.lang} · {cb.lineCount} 行
                        </span>
                      )}
                    </button>

                    {/* Top-Right Controls Bar: [Lang ▾] | [取消自动换行/自动换行] | [复制] | [删除] */}
                    <div className="flex items-center gap-1 text-xs text-[var(--ink-muted)]">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCodeBlockEl(cb.el);
                            setLangDropdownTargetEl((curr) => (curr === cb.el ? null : cb.el));
                          }}
                          className="inline-flex h-6 items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-card)]/85 hover:text-[var(--ink)] cursor-pointer"
                        >
                          <span>{cb.lang}</span>
                          <ChevronDown className="h-3 w-3" />
                        </button>

                        {isDropdownOpen && (
                          <div className="glass-modal absolute right-0 top-full z-50 mt-1 w-48 rounded-md border border-[var(--border)] p-1.5 shadow-xl">
                            <div className="relative mb-1">
                              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--ink-subtle)]" />
                              <input
                                type="text"
                                value={langSearchQuery}
                                onChange={(e) => setLangSearchQuery(e.target.value)}
                                placeholder="搜索语言..."
                                className="h-7 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] pl-6 pr-2 text-xs text-[var(--ink)] focus:outline-none"
                                autoFocus
                              />
                            </div>
                            <div className="max-h-44 overflow-y-auto space-y-0.5">
                              {filteredCodeLangs.map((lang) => {
                                const selected = cb.lang === lang;
                                return (
                                  <button
                                    key={lang}
                                    type="button"
                                    onClick={() => {
                                      commitHistoryNow();
                                      cb.el.setAttribute('data-lang', lang);
                                      setLangDropdownTargetEl(null);
                                      setLangSearchQuery('');
                                      syncEditorCodeBlocks();
                                      syncHtmlToParent();
                                      commitHistoryNow();
                                    }}
                                    className={`flex w-full items-center justify-between rounded-[4px] px-2.5 py-1.5 text-left text-xs cursor-pointer ${
                                      selected
                                        ? 'bg-[var(--bg-active)] font-semibold text-[var(--accent)]'
                                        : 'text-[var(--ink)] hover:bg-[var(--bg-subtle)]'
                                    }`}
                                  >
                                    <span>{lang}</span>
                                    {selected && <Check className="h-3.5 w-3.5" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <span className="h-3 w-[1px] bg-[var(--border)]" />

                      <button
                        type="button"
                        data-testid="editor-codeblock-wrap-btn"
                        onClick={() => {
                          commitHistoryNow();
                          const nextWrap = !cb.wrap;
                          cb.el.setAttribute('data-wrap', nextWrap ? 'true' : 'false');
                          syncEditorCodeBlocks();
                          syncHtmlToParent();
                          commitHistoryNow();
                        }}
                        className="inline-flex h-6 items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-card)]/85 hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
                      >
                        <WrapText className="h-3 w-3" />
                        <span>{cb.wrap ? '取消自动换行' : '自动换行'}</span>
                      </button>

                      <span className="h-3 w-[1px] bg-[var(--border)]" />

                      <button
                        type="button"
                        onClick={() => {
                          const codeText = normalizePastedCodeText(
                            cb.el.querySelector('code')?.textContent ?? cb.el.textContent ?? ''
                          );
                          navigator.clipboard?.writeText(codeText);
                          setCopiedCodeEl(cb.el);
                          window.setTimeout(() => {
                            setCopiedCodeEl((curr) => (curr === cb.el ? null : curr));
                          }, 1600);
                          onToast('代码已复制');
                        }}
                        className="inline-flex h-6 items-center gap-1 rounded-[4px] px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-card)]/85 hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
                      >
                        {isCopied ? (
                          <Check className="h-3 w-3 text-emerald-500" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{isCopied ? '已复制' : '复制'}</span>
                      </button>

                      <button
                        type="button"
                        title="删除代码块"
                        onClick={() => {
                          commitHistoryNow();
                          cb.el.remove();
                          if (activeCodeBlockEl === cb.el) {
                            setActiveCodeBlockEl(null);
                          }
                          syncEditorCodeBlocks();
                          syncHtmlToParent();
                          commitHistoryNow();
                        }}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-[var(--ink-subtle)] hover:bg-[var(--bg-card)]/85 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {/* Zero-Lag Direct-Ref Scroll-Synced Per-Line Numbers Viewport (NO vertical divider line) */}
                  {!cb.collapsed && bodyViewportH > 0 && (
                    <div
                      aria-hidden="true"
                      data-testid="editor-codeblock-gutter"
                      style={{
                        top: `${cb.top + headerH + 1}px`,
                        left: `${cb.left + 1}px`,
                        width: '38px',
                        height: `${bodyViewportH}px`,
                      }}
                      className="pointer-events-none absolute z-10 overflow-hidden bg-[var(--bg-subtle)] select-none"
                    >
                      <div
                        ref={(node) => {
                          if (node) {
                            gutterTrackMapRef.current.set(cb.el, node);
                            node.style.transform = `translate3d(0, ${-cb.el.scrollTop}px, 0)`;
                          } else {
                            gutterTrackMapRef.current.delete(cb.el);
                          }
                        }}
                        data-testid="editor-codeblock-gutter-track"
                        className="relative w-full will-change-transform"
                        style={{ transform: `translate3d(0, ${-cb.el.scrollTop}px, 0)` }}
                      >
                        {cb.lineTops.map((lineTop, lineIdx) => (
                          <div
                            key={lineIdx}
                            data-editor-line={lineIdx + 1}
                            style={{
                              top: `${lineTop - headerH - 1}px`,
                              height: `${cb.lineHeight}px`,
                            }}
                            className="absolute inset-x-0 flex items-center justify-end pr-2 font-mono text-[12px] text-[var(--ink-subtle)]"
                          >
                            {lineIdx + 1}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bottom-Center Drag-to-Resize Pill Handle */}
                  {!cb.collapsed && (
                    <div
                      role="separator"
                      aria-orientation="horizontal"
                      data-testid="editor-codeblock-resize-handle"
                      data-code-popover="true"
                      style={{
                        top: `${cb.top + cb.height - 8}px`,
                        left: `${cb.left + cb.width / 2}px`,
                      }}
                      title="上下拖动调整代码块高度"
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.preventDefault();
                        commitHistoryNow();
                        const startY = e.clientY;
                        const startH = cb.el.getBoundingClientRect().height;
                        const onMove = (ev: PointerEvent) => {
                          const nextH = Math.max(
                            88,
                            Math.min(860, Math.round(startH + (ev.clientY - startY)))
                          );
                          cb.el.setAttribute('data-height', String(nextH));
                          cb.el.style.maxHeight = `${nextH}px`;
                          scheduleSyncEditorCodeBlocks();
                        };
                        const onUp = () => {
                          window.removeEventListener('pointermove', onMove);
                          window.removeEventListener('pointerup', onUp);
                          window.removeEventListener('pointercancel', onUp);
                          syncEditorCodeBlocks();
                          syncHtmlToParent();
                          commitHistoryNow();
                        };
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', onUp);
                        window.addEventListener('pointercancel', onUp);
                      }}
                      className="group/resize absolute z-30 flex h-3.5 w-20 -translate-x-1/2 cursor-ns-resize items-center justify-center select-none"
                    >
                      <span className="h-1 w-12 rounded-full bg-[var(--ink-subtle)]/40 shadow-2xs transition-colors group-hover/resize:bg-[var(--accent)]" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Live WYSIWYG Document Body */}
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              onInput={handleEditorInput}
              onKeyDown={handleEditorKeyDown}
              onMouseDown={handleEditorMouseDown}
              onDragStart={handleEditorMediaDragStart}
              onDragEnd={handleBlockHandleDragEnd}
              onBlur={() => {
                if (typingHistoryTimerRef.current !== null) {
                  commitHistoryNow();
                }
              }}
              onKeyUp={() => {
                if (suppressNextKeyUpBubbleRef.current) {
                  suppressNextKeyUpBubbleRef.current = false;
                  return;
                }
                updateSelectionAndGutter();
              }}
              onMouseUp={updateSelectionAndGutter}
              onClick={handleEditorClick}
              onContextMenu={handleEditorContextMenu}
              onPaste={handleCanvasPaste}
              aria-label="正文编辑器"
              className="feishu-wysiwyg-doc min-h-[460px] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Feishu Lightbox Preview Modal */}
      {lightboxMedia && (
        <div
          data-media-lightbox="true"
          data-testid="media-lightbox"
          onClick={() => setLightboxMedia(null)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 sm:p-8 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-[92vw] space-y-2.5 text-center"
          >
            <button
              type="button"
              title="关闭预览 (Esc)"
              onClick={() => setLightboxMedia(null)}
              className="absolute -right-2 -top-10 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxMedia.src}
              alt={lightboxMedia.caption || '预览大图'}
              className="max-h-[82vh] max-w-full rounded-md object-contain shadow-2xl"
            />
            {lightboxMedia.caption && (
              <p className="text-xs text-white/85">{lightboxMedia.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 1. 写文章 (Articles Studio — Clean Seamless Paper Header + Single Category Menu)
// ============================================================================
export function FeishuBlockEditor({
  items,
  categories,
  articleViews,
  onRefresh,
  onNavigate,
}: {
  items: ArticleItem[];
  categories?: string[];
  articleViews?: Record<string, number>;
  media?: MediaItem[];
  onRefresh: () => void | Promise<void>;
  onNavigate?: (path: string) => void;
}) {
  const activeArticles = useMemo(() => items.filter(article => article.status !== 'trash'), [items]);
  const trashedArticles = useMemo(
    () => items.filter(article => article.status === 'trash').sort((a, b) =>
      (b.trashedAt || b.updatedAt).localeCompare(a.trashedAt || a.updatedAt)),
    [items],
  );
  const [selectedId, setSelectedId] = useState<string | 'new'>(() =>
    activeArticles[0]?.id || 'new'
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [sidebarCat, setSidebarCat] = useState<string | null>(null);
  const [sortByViews, setSortByViews] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortTriggerRef = useRef<HTMLButtonElement>(null);

  const [sidebarCatMenuOpen, setSidebarCatMenuOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [renamingCat, setRenamingCat] = useState<string | null>(null);
  const [renameCatVal, setRenameCatVal] = useState('');
  const [categoryPending, setCategoryPending] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [trashOpen, setTrashOpen] = useState(false);
  const [movingToTrash, setMovingToTrash] = useState(false);

  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [error, setError] = useState('');

  // Dismiss sidebar popovers when clicking outside their controls.
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (!target.closest('[data-sidebar-cat-popover]')) {
        setSidebarCatMenuOpen(false);
      }
      if (!target.closest('[data-article-sort]')) {
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const createBlankArticle = (): Partial<ArticleItem> => ({
    title: '',
    slug: '',
    summary: '',
    content: '<!--WYSIWYG--><p><br/></p>',
    coverUrl: '/covers/editorial-architecture.svg',
    category: sidebarCat ?? '',
    tags: [],
    status: 'published',
    featured: false,
    displayOrder: 10,
  });

  const [editing, setEditing] = useState<Partial<ArticleItem>>(() => {
    const first = activeArticles[0];
    return first ? structuredClone(first) : createBlankArticle();
  });

  useEffect(() => {
    if (selectedId === 'new' || saving) return;
    const found = activeArticles.find((x) => x.id === selectedId);
    if (found) {
      setEditing((prev) => (prev.id === found.id ? prev : structuredClone(found)));
    } else if (activeArticles[0]) {
      setSelectedId(activeArticles[0].id);
      setEditing(structuredClone(activeArticles[0]));
    } else {
      setSelectedId('new');
      setEditing(createBlankArticle());
    }
  }, [activeArticles, saving, selectedId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? '' : curr));
    }, 2400);
  };

  const categoriesList = useMemo(() => {
    const set = new Set(categories ?? []);
    for (const art of activeArticles) {
      if (art.category?.trim()) set.add(art.category.trim());
    }
    if (editing.category?.trim()) set.add(editing.category.trim());
    return Array.from(set);
  }, [categories, activeArticles, editing.category]);

  const filteredArticles = useMemo(() => {
    const articles = activeArticles.filter((art) => {
      if (sidebarCat !== null && (art.category?.trim() || '') !== sidebarCat) return false;
      if (!sidebarSearch.trim()) return true;
      const q = sidebarSearch.trim().toLowerCase();
      return (
        art.title.toLowerCase().includes(q) || art.summary.toLowerCase().includes(q)
      );
    });
    if (sortByViews && articleViews) {
      const views = (article: ArticleItem) => article.status === 'published' ? articleViews[article.id] ?? 0 : -1;
      articles.sort((a, b) => views(b) - views(a));
    }
    return articles;
  }, [activeArticles, sidebarCat, sidebarSearch, sortByViews, articleViews]);

  const changeCategory = async (action: 'add' | 'rename' | 'delete', current = '') => {
    if (categoryPending || saving || movingToTrash) return;
    const next = (action === 'add' ? newCatName : renameCatVal).trim();
    setCategoryError('');
    if (action !== 'delete' && !next) {
      setCategoryError('请输入分类名称');
      return;
    }
    if (action === 'rename' && next === current) {
      setRenamingCat(null);
      return;
    }
    if (action === 'delete' && !window.confirm(`删除「${current}」？该分类下的文章会移到「未分类」，文章内容会保留。`)) return;

    setCategoryPending(true);
    try {
      if (action === 'add') {
        await api.createArticleCategory(next);
        setEditing(previous => ({ ...previous, category: next }));
        setNewCatName('');
        showToast(`已添加分类「${next}」`);
      } else {
        const replacement = action === 'rename' ? next : '';
        const result = action === 'rename'
          ? await api.renameArticleCategory(current, next)
          : await api.deleteArticleCategory(current);
        setEditing(previous => previous.category?.trim() === current ? { ...previous, category: replacement } : previous);
        setSidebarCat(previous => previous === current ? replacement || null : previous);
        setRenamingCat(null);
        showToast(action === 'rename'
          ? `分类已改名为「${next}」`
          : `已删除「${current}」，${result.updatedCount} 篇文章移至未分类`);
      }
      await onRefresh();
    } catch (err) {
      setCategoryError((err as Error).message);
    } finally {
      setCategoryPending(false);
    }
  };

  const onCategoryEnter = (event: ReactKeyboardEvent<HTMLInputElement>, submit: () => void) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    submit();
  };

  const handleDeleteCurrentOrTarget = async (targetArt?: ArticleItem) => {
    if (movingToTrash || saving || categoryPending) return;
    if (!targetArt && (selectedId === 'new' || !editing.id)) {
      if (activeArticles[0]) {
        setSelectedId(activeArticles[0].id);
        setEditing(structuredClone(activeArticles[0]));
      } else {
        setEditing(createBlankArticle());
      }
      showToast('已移除新建草稿');
      return;
    }

    const idToDelete = targetArt ? targetArt.id : editing.id;
    if (!idToDelete) return;

    setError('');
    setMovingToTrash(true);
    try {
      await api.deleteArticle(idToDelete);
      const remaining = activeArticles.filter((x) => x.id !== idToDelete);
      if (selectedId === idToDelete) {
        if (remaining[0]) {
          setSelectedId(remaining[0].id);
          setEditing(structuredClone(remaining[0]));
        } else {
          setSelectedId('new');
          setEditing(createBlankArticle());
        }
      }
      await onRefresh();
      showToast('文章已移入回收站');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setMovingToTrash(false);
    }
  };

  const handleSave = async (e?: FormEvent, overrideStatus?: ContentStatus) => {
    if (e) e.preventDefault();
    if (categoryPending || saving || movingToTrash) return;
    const title = (editing.title || '').trim();
    if (!title) {
      setError('请输入文章标题');
      return;
    }

    const plainText = (editing.content || '')
      .replace(/<!--WYSIWYG-->/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const finalSummary =
      (editing.summary || '').trim() ||
      plainText.slice(0, 88) ||
      `${title} — 北风文章记录`;

    setError('');
    setSaving(true);
    try {
      const targetStatus = overrideStatus ?? editing.status ?? 'published';
      const payload: Partial<ArticleItem> = {
        ...editing,
        title,
        summary: finalSummary,
        tags: [],
        status: targetStatus,
      };
      if (editing.id) {
        const res = await api.updateArticle(editing.id, payload);
        setEditing(structuredClone(res.item));
        setSelectedId(res.item.id);
        showToast(targetStatus === 'published' ? '已发布' : '已存草稿');
      } else {
        const res = await api.createArticle(payload);
        setEditing(structuredClone(res.item));
        setSelectedId(res.item.id);
        showToast(targetStatus === 'published' ? '已发布' : '已存草稿');
      }
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const resolvedCover = editing.coverUrl
    ? resolveCoverUrl(editing.slug || '', editing.coverUrl)
    : '';

  return (
    <div className="glass-panel flex min-h-[720px] flex-col overflow-x-clip rounded-lg border border-[var(--border)] bg-[var(--bg-card)] shadow-xs lg:flex-row">
      {/* Left Sidebar */}
      {sidebarOpen && (
        <aside className="flex w-full shrink-0 flex-col rounded-t-lg border-b border-[var(--border)] bg-[var(--bg-subtle)]/45 lg:w-[272px] lg:rounded-tr-none lg:rounded-l-2xl lg:border-b-0 lg:border-r">
          <div className="flex h-11 items-center justify-between gap-2 border-b border-[var(--border)] px-3">
            <span className="truncate text-xs font-bold text-[var(--ink)]">
              文章 ({activeArticles.length})
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="打开文章回收站"
                aria-haspopup="dialog"
                title="文章回收站"
                onClick={() => {
                  setSidebarCatMenuOpen(false);
                  setTrashOpen(true);
                }}
                className="relative grid size-7 shrink-0 place-items-center rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                {trashedArticles.length > 0 && <span className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />}
              </button>
              {/* Sidebar Category Filter & Manager Dropdown */}
              <div className="relative" data-sidebar-cat-popover="true">
                <button
                  type="button"
                  data-testid="sidebar-category-dropdown"
                  aria-expanded={sidebarCatMenuOpen}
                  onClick={() => setSidebarCatMenuOpen((v) => !v)}
                  title="筛选与管理分类"
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  <Folder className="h-3 w-3 shrink-0 text-[var(--accent)]" />
                  <span className="max-w-[68px] truncate">
                    {sidebarCat === null ? '全部分类' : sidebarCat || '未分类'}
                  </span>
                  <ChevronDown className="h-3 w-3 shrink-0 text-[var(--ink-subtle)]" />
                </button>

                {sidebarCatMenuOpen && (
                  <div className="absolute right-0 lg:right-[-32px] top-full z-50 mt-1.5 w-[226px] rounded-lg border border-[var(--border-strong)] bg-[var(--bg-card)]/95 p-2 shadow-2xl backdrop-blur-xl space-y-1.5">
                    <div className="px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink-subtle)]">
                      分类筛选与管理
                    </div>

                    <div className="max-h-64 overflow-y-auto no-scrollbar space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSidebarCat(null);
                          setSidebarCatMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs cursor-pointer ${
                          sidebarCat === null
                            ? 'bg-[var(--bg-active)] font-semibold text-[var(--accent)]'
                            : 'text-[var(--ink)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        <span>全部文章 ({activeArticles.length})</span>
                        {sidebarCat === null && <Check className="h-3.5 w-3.5" />}
                      </button>
                      {activeArticles.some(article => !article.category?.trim()) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSidebarCat('');
                            setSidebarCatMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-xs ${sidebarCat === '' ? 'bg-[var(--bg-active)] text-[var(--accent)]' : 'text-[var(--ink)] hover:bg-[var(--bg-subtle)]'}`}
                        >
                          未分类
                          {sidebarCat === '' && <Check className="h-3.5 w-3.5" />}
                        </button>
                      )}

                      {categoriesList.map((c) => {
                        const active = sidebarCat === c;
                        const isCurrentDocCat = editing.category === c;
                        return (
                          <div
                            key={c}
                            className={`group flex items-center justify-between gap-1 rounded-md px-2.5 py-1.5 text-xs ${
                              active
                                ? 'bg-[var(--bg-active)] font-semibold text-[var(--accent)]'
                                : 'text-[var(--ink)] hover:bg-[var(--bg-subtle)]'
                            }`}
                          >
                            {renamingCat === c ? (
                              <div className="flex flex-1 items-center gap-1">
                                <input
                                  type="text"
                                  aria-label="新分类名称"
                                  value={renameCatVal}
                                  onChange={(e) => setRenameCatVal(e.target.value)}
                                  onKeyDown={(event) => {
                                    onCategoryEnter(event, () => void changeCategory('rename', c));
                                    if (event.key === 'Escape' && !event.nativeEvent.isComposing) setRenamingCat(null);
                                  }}
                                  disabled={categoryPending}
                                  className="h-7 min-w-0 flex-1 rounded-md border border-[var(--accent)] bg-[var(--bg-card)] px-1.5 text-xs"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  aria-label="保存分类名称"
                                  disabled={categoryPending || saving}
                                  onClick={() => void changeCategory('rename', c)}
                                  className="grid size-7 shrink-0 place-items-center rounded-md bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-50"
                                >
                                  <Check className="size-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="取消改名"
                                  disabled={categoryPending}
                                  onClick={() => setRenamingCat(null)}
                                  className="grid size-7 shrink-0 place-items-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)]"
                                >
                                  <X className="size-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSidebarCat(c);
                                    setSidebarCatMenuOpen(false);
                                  }}
                                  className="flex-1 truncate text-left cursor-pointer"
                                >
                                  {c}
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    title="将当前文章归入此分类"
                                    disabled={categoryPending}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditing({ ...editing, category: c });
                                      showToast(`当前文章已归类至「${c}」`);
                                    }}
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                                      isCurrentDocCat
                                        ? 'bg-[var(--accent)] text-white'
                                        : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--accent)]'
                                    }`}
                                  >
                                    {isCurrentDocCat ? '当前' : '归类'}
                                  </button>
                                  <button
                                    type="button"
                                    title="重命名分类"
                                    aria-label={`重命名分类 ${c}`}
                                    disabled={categoryPending || saving}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setCategoryError('');
                                      setRenamingCat(c);
                                      setRenameCatVal(c);
                                    }}
                                    className="grid size-6 place-items-center rounded text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] disabled:opacity-50"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title="删除分类"
                                    aria-label={`删除分类 ${c}`}
                                    disabled={categoryPending || saving}
                                    onClick={() => void changeCategory('delete', c)}
                                    className="grid size-6 place-items-center rounded text-[var(--ink-muted)] hover:bg-red-500/10 hover:text-red-600 disabled:opacity-50 dark:hover:text-red-300"
                                  >
                                    <Trash2 className="size-3" aria-hidden="true" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1 border-t border-[var(--border)] pt-2">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        onKeyDown={(event) => onCategoryEnter(event, () => void changeCategory('add'))}
                        disabled={categoryPending}
                        aria-label="新增分类名称"
                        placeholder="新增分类..."
                        className="h-7 min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 text-xs text-[var(--ink)] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={categoryPending || saving}
                        onClick={() => void changeCategory('add')}
                        className="inline-flex h-7 shrink-0 whitespace-nowrap items-center justify-center rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                      >
                        添加
                      </button>
                    </div>
                    {categoryError && <p role="alert" className="px-1 py-1 text-xs text-red-700 dark:text-red-300">{categoryError}</p>}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSortMenuOpen(false);
                  setSidebarOpen(false);
                }}
                title="收起列表"
                aria-label="收起文章列表"
                className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
              <div
                className="relative shrink-0"
                data-article-sort=""
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setSortMenuOpen(false);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && sortMenuOpen) {
                    event.preventDefault();
                    setSortMenuOpen(false);
                    sortTriggerRef.current?.focus();
                  }
                }}
              >
                <button
                  ref={sortTriggerRef}
                  type="button"
                  aria-label="文章排序"
                  aria-expanded={sortMenuOpen}
                  aria-controls={sortMenuOpen ? 'article-sort-order' : undefined}
                  title="文章排序"
                  onClick={() => {
                    setSidebarCatMenuOpen(false);
                    setSortMenuOpen((open) => !open);
                  }}
                  className={`grid size-7 place-items-center rounded-lg border transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${sortMenuOpen || sortByViews ? 'border-[var(--accent)]/45 bg-[var(--bg-active)] text-[var(--accent)]' : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)]'}`}
                >
                  <ArrowDownUp className="size-3.5" aria-hidden="true" />
                </button>
                {sortMenuOpen && (
                  <div id="article-sort-order" role="group" aria-label="排序方式" className="absolute right-0 top-full z-50 mt-1.5 w-32 space-y-0.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-overlay)] p-1 shadow-lg backdrop-blur-xl">
                    {[
                      { views: false, label: '默认排序' },
                      { views: true, label: '阅读量优先' },
                    ].map(({ views, label }) => (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={sortByViews === views}
                        disabled={views && !articleViews}
                        onClick={() => {
                          setSortByViews(views);
                          setSortMenuOpen(false);
                          sortTriggerRef.current?.focus();
                        }}
                        className={`flex w-full items-center justify-between gap-1 rounded-md px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-45 ${sortByViews === views ? 'bg-[var(--accent)]/12 font-semibold text-[var(--accent)]' : 'text-[var(--ink)] hover:bg-[var(--bg-hover)]'}`}
                      >
                        {label}
                        {sortByViews === views && <Check className="size-3.5 shrink-0" aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 border-b border-[var(--border)] p-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--ink-subtle)]" />
              <input
                type="search"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="搜索文章..."
                className="h-7 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] pl-6 pr-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button
              type="button"
              disabled={movingToTrash}
              onClick={() => {
                setError('');
                setSelectedId('new');
                setEditing(createBlankArticle());
              }}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新建</span>
            </button>
          </div>

          <div className="max-h-[220px] flex-1 space-y-1 overflow-y-auto p-2 lg:max-h-none">
            {selectedId === 'new' && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--bg-active)] px-2.5 py-2 text-xs font-semibold text-[var(--accent)]">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{editing.title?.trim() || '新建无标题文章'}</span>
                </div>
                <button
                  type="button"
                  title="删除新建文章"
                  aria-label="删除新建文章"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteCurrentOrTarget();
                  }}
                  className="rounded p-1 text-[var(--accent)]/80 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {filteredArticles.map((art) => {
              const active = selectedId === art.id;
              const statusInfo = STATUS_DOT[art.status] || STATUS_DOT.draft;
              return (
                <div
                  key={art.id}
                  onClick={() => {
                    if (movingToTrash) return;
                    setError('');
                    setSelectedId(art.id);
                    setEditing(structuredClone(art));
                  }}
                  className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-md px-2.5 py-2 transition-colors ${
                    active
                      ? 'bg-[var(--bg-card)] text-[var(--ink)] shadow-2xs ring-1 ring-[var(--accent)]/40'
                      : 'text-[var(--ink-muted)] hover:bg-[var(--bg-card)]/70 hover:text-[var(--ink)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[var(--ink)]">
                      {art.title}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--ink-subtle)]">
                      <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dot}`} />
                      <span className="truncate">{art.category || '未分类'}</span>
                      {art.status === 'published' && articleViews && (
                        <span className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
                          {(articleViews[art.id] ?? 0).toLocaleString('zh-CN')} 次阅读
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await handleDeleteCurrentOrTarget(art);
                    }}
                    aria-label={`删除 ${art.title}`}
                    title="移入回收站"
                    disabled={movingToTrash || saving || categoryPending}
                    className={`rounded p-1 transition-opacity cursor-pointer ${
                      active
                        ? 'opacity-80 hover:opacity-100 text-[var(--ink-subtle)] hover:text-red-500'
                        : 'opacity-0 group-hover:opacity-100 text-[var(--ink-subtle)] hover:text-red-500'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {trashOpen && (
        <ArticleTrashDialog articles={trashedArticles} onClose={() => setTrashOpen(false)} onRefresh={onRefresh} />
      )}

      {/* Right Main Document Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <div className="mx-6 mt-3 rounded-md border border-red-400/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-500">
            {error}
          </div>
        )}

        <WysiwygPaperCanvas
          docKey={String(selectedId)}
          initialContent={editing.content || ''}
          onChangeHtml={(html) => setEditing((prev) => ({ ...prev, content: html }))}
          onRefreshMedia={onRefresh}
          onToast={showToast}
          onError={setError}
          onNavigate={onNavigate}
          sidebarCollapsed={!sidebarOpen}
          topLeftSlot={
            <>
              {!sidebarOpen && (
                <button
                  type="button"
                  title="展开文章列表"
                  aria-label="展开文章列表"
                  onClick={() => setSidebarOpen(true)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--bg-active)] transition-colors cursor-pointer"
                >
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                </button>
              )}

              {toastMsg && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3 w-3" />
                  <span>{toastMsg}</span>
                </span>
              )}
            </>
          }
          topRightSlot={
            <>
              <button
                type="button"
                title={editing.id ? '移入回收站' : '丢弃未保存的草稿'}
                disabled={movingToTrash || saving || categoryPending}
                onClick={() => handleDeleteCurrentOrTarget()}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink-muted)] hover:border-red-400/50 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>删除</span>
              </button>
              <button
                type="button"
                disabled={saving || movingToTrash || categoryPending}
                onClick={() => handleSave(undefined, 'draft')}
                className="h-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                草稿
              </button>
              <button
                type="button"
                disabled={saving || movingToTrash || categoryPending}
                onClick={() => handleSave(undefined, 'published')}
                className="btn-3d-accent inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Check className="h-3 w-3" />
                <span>{saving ? '...' : '发布'}</span>
              </button>
            </>
          }
          docHeaderSlot={
            /* Left-Right Document Header: 16:9 Full-Visible Cover on Left + Framed Title & Summary on Right */
            <div className="border-b border-[var(--border)]/60 pb-3">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-stretch">
                {/* Left: 16:9 Cover (Full image visible via object-contain) */}
                <div className="group relative aspect-video w-full shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] sm:w-[248px]">
                  {resolvedCover ? (
                    <img
                      src={resolvedCover}
                      alt="文章封面"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-[var(--ink-subtle)]">
                      暂无文章封面
                    </div>
                  )}
                  <label className="absolute bottom-2 right-2 inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)]/92 px-2 py-1 text-[11px] font-medium text-[var(--ink)] shadow-sm backdrop-blur-sm hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors">
                    <ImagePlus className="h-3 w-3 text-[var(--accent)]" />
                    <span>{uploadingCover ? '...' : '更换封面'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setUploadingCover(true);
                        try {
                          const url = await uploadMediaAsset(f, onRefresh);
                          setEditing((prev) => ({ ...prev, coverUrl: url }));
                          showToast('封面已更新');
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setUploadingCover(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>

                {/* Right: Framed Title + Multi-line Summary Textboxes */}
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-3 py-2 focus-within:border-[var(--accent)] focus-within:bg-[var(--bg-card)] transition-colors">
                    <span className="shrink-0 rounded-md bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-subtle)] ring-1 ring-[var(--border)]">
                      标题
                    </span>
                    <input
                      type="text"
                      data-testid="doc-title-input"
                      value={editing.title || ''}
                      onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                      placeholder="请输入文章标题..."
                      className="w-full border-0 bg-transparent text-lg font-bold tracking-tight text-[var(--ink)] placeholder:text-[var(--ink-subtle)]/50 focus:outline-none sm:text-xl"
                    />
                  </div>

                  <div className="flex flex-1 items-start gap-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/30 px-3 py-2 focus-within:border-[var(--accent)] focus-within:bg-[var(--bg-card)] transition-colors">
                    <span className="mt-0.5 shrink-0 rounded-md bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-subtle)] ring-1 ring-[var(--border)]">
                      简介
                    </span>
                    <textarea
                      rows={2}
                      data-testid="doc-summary-input"
                      value={editing.summary || ''}
                      onChange={(e) =>
                        setEditing({ ...editing, summary: e.target.value })
                      }
                      placeholder="请输入文章简介摘要（留空将自动提取正文首段）..."
                      className="w-full resize-none border-0 bg-transparent text-sm leading-relaxed text-[var(--ink-muted)] placeholder:text-[var(--ink-subtle)]/55 focus:text-[var(--ink)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}

// ============================================================================
// 2. 项目管理 (Projects Studio — Clean List without Categories + Inline Cover + Framed Inputs)
// ============================================================================
export function FeishuProjectStudio({
  items,
  onRefresh,
  onNavigate,
}: {
  items: ProjectItem[];
  media?: MediaItem[];
  onRefresh: () => void;
  onNavigate?: (path: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | 'new'>(() =>
    items[0]?.id ? items[0].id : 'new'
  );
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarSearch, setSidebarSearch] = useState('');

  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [error, setError] = useState('');

  const createBlankProject = (): Partial<ProjectItem> => ({
    name: '',
    slug: '',
    summary: '',
    content: '<!--WYSIWYG--><p><br/></p>',
    coverUrl: '/covers/project-24zhen.svg',
    projectStatus: '开源维护中',
    officialUrl: 'https://',
    buttonLabel: '立即访问',
    isShowcaseOnly: false,
    relatedArticles: { visible: false, title: '', description: '', linkLabel: '', url: '' },
    category: '',
    status: 'published',
    featured: false,
    displayOrder: 10,
  });

  const [editing, setEditing] = useState<Partial<ProjectItem>>(() => {
    const first = items[0];
    return first ? structuredClone(first) : createBlankProject();
  });
  const related = editing.relatedArticles ?? DEFAULT_PROJECT_RELATED_ARTICLES;
  const updateRelated = (patch: Partial<ProjectRelatedArticles>) => {
    setEditing((prev) => ({
      ...prev,
      relatedArticles: { ...(prev.relatedArticles ?? DEFAULT_PROJECT_RELATED_ARTICLES), ...patch },
    }));
  };
  const projectFieldClass = 'w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-3 py-2 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none';

  useEffect(() => {
    if (selectedId === 'new') return;
    const found = items.find((x) => x.id === selectedId);
    if (found) {
      setEditing((prev) => (prev.id === found.id ? prev : structuredClone(found)));
    } else if (items[0]) {
      setSelectedId(items[0].id);
      setEditing(structuredClone(items[0]));
    }
  }, [items, selectedId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? '' : curr));
    }, 2400);
  };

  const filteredProjects = useMemo(() => {
    return items.filter((p) => {
      if (!sidebarSearch.trim()) return true;
      const q = sidebarSearch.trim().toLowerCase();
      return (
        p.name.toLowerCase().includes(q) || p.summary.toLowerCase().includes(q)
      );
    });
  }, [items, sidebarSearch]);

  const handleDeleteCurrentOrTarget = async (targetPrj?: ProjectItem) => {
    if (!targetPrj && (selectedId === 'new' || !editing.id)) {
      if (items[0]) {
        setSelectedId(items[0].id);
        setEditing(structuredClone(items[0]));
      } else {
        setEditing(createBlankProject());
      }
      showToast('已移除新建项目草稿');
      return;
    }

    const idToDelete = targetPrj ? targetPrj.id : editing.id;
    const statusToDelete = targetPrj ? targetPrj.status : editing.status;
    if (!idToDelete) return;

    try {
      await api.deleteProject(idToDelete, statusToDelete === 'trash');
      const remaining = items.filter((x) => x.id !== idToDelete);
      if (selectedId === idToDelete) {
        if (remaining[0]) {
          setSelectedId(remaining[0].id);
          setEditing(structuredClone(remaining[0]));
        } else {
          setSelectedId('new');
          setEditing(createBlankProject());
        }
      }
      onRefresh();
      showToast('项目已删除');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSave = async (e?: FormEvent, overrideStatus?: ContentStatus) => {
    if (e) e.preventDefault();
    const name = (editing.name || '').trim();
    if (!name) {
      setError('请输入项目名称');
      return;
    }

    const urlCheck = validateExternalUrl(editing.officialUrl || '');
    if (!urlCheck.valid) {
      setError(urlCheck.error || '请填写有效的跳转链接（http:// 或 https://）');
      return;
    }

    const plainText = (editing.content || '')
      .replace(/<!--WYSIWYG-->/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const finalSummary =
      (editing.summary || '').trim() ||
      plainText.slice(0, 88) ||
      `${name} — 独立项目与工具`;

    setError('');
    setSaving(true);
    try {
      const targetStatus = overrideStatus ?? editing.status ?? 'published';
      const payload: Partial<ProjectItem> = {
        ...editing,
        name,
        summary: finalSummary,
        officialUrl: urlCheck.normalized,
        status: targetStatus,
      };
      if (editing.id) {
        const res = await api.updateProject(editing.id, payload);
        setEditing(structuredClone(res.item));
        setSelectedId(res.item.id);
        showToast(targetStatus === 'published' ? '已发布' : '已存草稿');
      } else {
        const res = await api.createProject(payload);
        setEditing(structuredClone(res.item));
        setSelectedId(res.item.id);
        showToast('已发布');
      }
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const resolvedCover = editing.coverUrl
    ? resolveCoverUrl(editing.slug || '', editing.coverUrl)
    : '';

  const PROJECT_STATUS_OPTIONS: ProjectStatus[] = [
    '开源维护中',
    '持续更新',
    '已归档',
  ];

  return (
    <div className="glass-panel flex min-h-[720px] flex-col overflow-x-clip rounded-lg border border-[var(--border)] bg-[var(--bg-card)] shadow-xs lg:flex-row">
      {/* Left Project List (No Category Filter) */}
      {sidebarOpen && (
        <aside className="flex w-full shrink-0 flex-col rounded-t-lg border-b border-[var(--border)] bg-[var(--bg-subtle)]/45 lg:w-[244px] lg:rounded-tr-none lg:rounded-l-lg lg:border-b-0 lg:border-r">
          <div className="flex h-11 items-center justify-between gap-2 border-b border-[var(--border)] px-3">
            <span className="truncate text-xs font-bold text-[var(--ink)]">
              项目 ({items.length})
            </span>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              title="收起列表"
              aria-label="收起项目列表"
              className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 border-b border-[var(--border)] p-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--ink-subtle)]" />
              <input
                type="search"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                placeholder="搜索项目..."
                className="h-7 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] pl-6 pr-2 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setError('');
                setSelectedId('new');
                setEditing(createBlankProject());
              }}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>新建</span>
            </button>
          </div>

          <div className="max-h-[220px] flex-1 space-y-1 overflow-y-auto p-2 lg:max-h-none">
            {selectedId === 'new' && (
              <div className="flex items-center justify-between gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--bg-active)] px-2.5 py-2 text-xs font-semibold text-[var(--accent)]">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <FolderGit2 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{editing.name?.trim() || '新建项目'}</span>
                </div>
                <button
                  type="button"
                  title="删除新建项目"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteCurrentOrTarget();
                  }}
                  className="rounded p-1 text-[var(--accent)]/80 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {filteredProjects.map((prj) => {
              const active = selectedId === prj.id;
              const statusInfo = STATUS_DOT[prj.status] || STATUS_DOT.draft;
              return (
                <div
                  key={prj.id}
                  onClick={() => {
                    setError('');
                    setSelectedId(prj.id);
                    setEditing(structuredClone(prj));
                  }}
                  className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-md px-2.5 py-2 transition-colors ${
                    active
                      ? 'bg-[var(--bg-card)] text-[var(--ink)] shadow-2xs ring-1 ring-[var(--accent)]/40'
                      : 'text-[var(--ink-muted)] hover:bg-[var(--bg-card)]/70 hover:text-[var(--ink)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-[var(--ink)]">
                      {prj.name}
                    </p>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--ink-subtle)]">
                      <span className={`h-1.5 w-1.5 rounded-full ${statusInfo.dot}`} />
                      <span className="truncate">
                        {statusInfo.label} · {prj.projectStatus || '开源维护中'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await handleDeleteCurrentOrTarget(prj);
                    }}
                    aria-label={`删除 ${prj.name}`}
                    className={`rounded p-1 transition-opacity cursor-pointer ${
                      active
                        ? 'opacity-80 hover:opacity-100 text-[var(--ink-subtle)] hover:text-red-500'
                        : 'opacity-0 group-hover:opacity-100 text-[var(--ink-subtle)] hover:text-red-500'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Right Main Project Editor */}
      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <div className="mx-6 mt-3 rounded-md border border-red-400/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-500">
            {error}
          </div>
        )}

        <WysiwygPaperCanvas
          docKey={`prj-${String(selectedId)}`}
          initialContent={editing.content || ''}
          onChangeHtml={(html) => setEditing((prev) => ({ ...prev, content: html }))}
          onRefreshMedia={onRefresh}
          onToast={showToast}
          onError={setError}
          onNavigate={onNavigate}
          sidebarCollapsed={!sidebarOpen}
          topLeftSlot={
            <>
              {!sidebarOpen && (
                <button
                  type="button"
                  title="展开项目列表"
                  aria-label="展开项目列表"
                  onClick={() => setSidebarOpen(true)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--bg-active)] transition-colors cursor-pointer"
                >
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                </button>
              )}

              {toastMsg && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3 w-3" />
                  <span>{toastMsg}</span>
                </span>
              )}
            </>
          }
          topRightSlot={
            <>
              <button
                type="button"
                title="删除当前项目"
                onClick={() => handleDeleteCurrentOrTarget()}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink-muted)] hover:border-red-400/50 hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                <span>删除</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(undefined, 'draft')}
                className="h-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                草稿
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(undefined, 'published')}
                className="btn-3d-accent inline-flex h-7 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Check className="h-3 w-3" />
                <span>{saving ? '...' : '发布'}</span>
              </button>
            </>
          }
          docHeaderSlot={
            /* Left-Right Project Header: 16:9 Full-Visible Cover on Left + Framed Title & Summary on Right */
            <div className="space-y-2.5 border-b border-[var(--border)]/70 pb-3">
              <div className="flex flex-col gap-3.5 sm:flex-row sm:items-stretch">
                {/* Left: 16:9 Cover (Full image visible via object-contain) */}
                <div className="group relative aspect-video w-full shrink-0 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] sm:w-[248px]">
                  {resolvedCover ? (
                    <img
                      src={resolvedCover}
                      alt="项目封面"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-[var(--ink-subtle)]">
                      暂无项目封面
                    </div>
                  )}
                  <label className="absolute bottom-2 right-2 inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)]/92 px-2 py-1 text-[11px] font-medium text-[var(--ink)] shadow-sm backdrop-blur-sm hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors">
                    <ImagePlus className="h-3 w-3 text-[var(--accent)]" />
                    <span>{uploadingCover ? '...' : '更换封面'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e: ChangeEvent<HTMLInputElement>) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        setUploadingCover(true);
                        try {
                          const url = await uploadMediaAsset(f, onRefresh);
                          setEditing((prev) => ({ ...prev, coverUrl: url }));
                          showToast('封面已更新');
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setUploadingCover(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>

                {/* Right: Framed Project Name + Multi-line Summary */}
                <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/40 px-3 py-2 focus-within:border-[var(--accent)] focus-within:bg-[var(--bg-card)] transition-colors">
                    <span className="shrink-0 rounded-md bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-subtle)] ring-1 ring-[var(--border)]">
                      标题
                    </span>
                    <input
                      type="text"
                      value={editing.name || ''}
                      onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                      placeholder="请输入项目名称..."
                      className="w-full border-0 bg-transparent text-lg font-bold tracking-tight text-[var(--ink)] placeholder:text-[var(--ink-subtle)]/50 focus:outline-none sm:text-xl"
                    />
                  </div>

                  <div className="flex flex-1 items-start gap-2.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/30 px-3 py-2 focus-within:border-[var(--accent)] focus-within:bg-[var(--bg-card)] transition-colors">
                    <span className="mt-0.5 shrink-0 rounded-md bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-subtle)] ring-1 ring-[var(--border)]">
                      简介
                    </span>
                    <textarea
                      rows={2}
                      value={editing.summary || ''}
                      onChange={(e) =>
                        setEditing({ ...editing, summary: e.target.value })
                      }
                      placeholder="请输入项目一句话简介..."
                      className="w-full resize-none border-0 bg-transparent text-sm leading-relaxed text-[var(--ink-muted)] placeholder:text-[var(--ink-subtle)]/55 focus:text-[var(--ink)] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Jump URL + Button Label + Project Status */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/30 px-3 py-1.5 focus-within:border-[var(--accent)] focus-within:bg-[var(--bg-card)]">
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                  <input
                    type="url"
                    value={editing.officialUrl || ''}
                    onChange={(e) =>
                      setEditing({ ...editing, officialUrl: e.target.value })
                    }
                    placeholder="https://项目跳转地址..."
                    className="w-full border-0 bg-transparent font-mono text-xs text-[var(--ink)] focus:outline-none"
                  />
                </div>
                <input
                  type="text"
                  value={editing.buttonLabel || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, buttonLabel: e.target.value })
                  }
                  placeholder="按钮文字（如：立即访问）"
                  className="w-28 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/30 px-2.5 py-1.5 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                />
                <div className="flex items-center rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-0.5">
                  {PROJECT_STATUS_OPTIONS.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditing({ ...editing, projectStatus: st })}
                      className={`rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                        editing.projectStatus === st
                          ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-2xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
              <details className="group rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/30">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-semibold text-[var(--ink)] [&::-webkit-details-marker]:hidden">
                  项目详情配置
                  <ChevronDown aria-hidden="true" className="h-4 w-4 text-[var(--ink-muted)] transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-4 border-t border-[var(--border)] p-3">
                  <div className="space-y-2">
                    <label className="flex w-fit items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                      <input type="checkbox" checked={Boolean(editing.isShowcaseOnly)}
                        onChange={(e) => setEditing({ ...editing, isShowcaseOnly: e.target.checked })}
                        className="accent-[var(--accent)]" />
                      显示项目说明
                    </label>
                    {editing.isShowcaseOnly && (
                      <textarea aria-label="项目说明文字" rows={2}
                        value={editing.showcaseNote ?? DEFAULT_PROJECT_SHOWCASE_NOTE}
                        onChange={(e) => setEditing({ ...editing, showcaseNote: e.target.value })}
                        className={`${projectFieldClass} resize-y`} />
                    )}
                  </div>
                  <div className="space-y-2 border-t border-[var(--border)] pt-3">
                    <label className="flex w-fit items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                      <input type="checkbox" checked={related.visible}
                        onChange={(e) => updateRelated({ visible: e.target.checked })}
                        className="accent-[var(--accent)]" />
                      显示相关文章与教程
                    </label>
                    {related.visible && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="space-y-1 text-xs text-[var(--ink-muted)] sm:col-span-2">
                          栏目标题
                          <input value={related.title} onChange={(e) => updateRelated({ title: e.target.value })}
                            placeholder="相关文章与教程" className={projectFieldClass} />
                        </label>
                        <label className="space-y-1 text-xs text-[var(--ink-muted)] sm:col-span-2">
                          栏目说明
                          <textarea rows={2} value={related.description} onChange={(e) => updateRelated({ description: e.target.value })}
                            className={`${projectFieldClass} resize-y`} />
                        </label>
                        <label className="space-y-1 text-xs text-[var(--ink-muted)]">
                          链接文字
                          <input value={related.linkLabel} onChange={(e) => updateRelated({ linkLabel: e.target.value })}
                            placeholder="阅读相关文章" className={projectFieldClass} />
                        </label>
                        <label className="space-y-1 text-xs text-[var(--ink-muted)]">
                          跳转链接
                          <input value={related.url} onChange={(e) => updateRelated({ url: e.target.value })}
                            placeholder="/articles/文章别名 或 https://…" className={projectFieldClass} />
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              </details>
            </div>
          }
        />
      </div>
    </div>
  );
}
