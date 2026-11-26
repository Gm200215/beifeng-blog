import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, WrapText } from 'lucide-react';
import {
  CODE_LANGUAGES,
  normalizeCodeLanguage,
  normalizeCodeLineCount,
  tokenizeCodeLines,
  type CodeTokenType,
} from '../lib/codeUtils';

const TOKEN_CLASS_MAP: Record<CodeTokenType, string> = {
  plain: 'text-[var(--ink)]',
  comment: 'text-slate-500 dark:text-slate-400 italic',
  string: 'text-emerald-600 dark:text-emerald-400',
  keyword: 'text-violet-600 dark:text-violet-400 font-medium',
  number: 'text-amber-600 dark:text-amber-300',
  key: 'text-sky-600 dark:text-sky-400',
  tag: 'text-rose-600 dark:text-rose-400',
  operator: 'text-slate-500 dark:text-slate-400',
  function: 'text-blue-600 dark:text-blue-400',
};

export interface InteractiveCodeBlockProps {
  code: string;
  initialLang?: string;
  initialWrap?: boolean;
  initialCollapsed?: boolean;
  initialHeightPx?: number;
}

export function InteractiveCodeBlock({
  code,
  initialLang = 'Plain Text',
  initialWrap = true,
  initialCollapsed = false,
  initialHeightPx,
}: InteractiveCodeBlockProps) {
  const [lang, setLang] = useState(() => normalizeCodeLanguage(initialLang));
  const [wrap, setWrap] = useState(initialWrap);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [heightPx, setHeightPx] = useState<number | undefined>(initialHeightPx);
  const [copied, setCopied] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ startY: number; startH: number } | null>(null);

  const cleanLines = useMemo(() => normalizeCodeLineCount(code), [code]);
  const tokenLines = useMemo(() => tokenizeCodeLines(code, lang), [code, lang]);

  const handleCopy = async () => {
    const raw = cleanLines.join('\n');
    try {
      await navigator.clipboard?.writeText(raw);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy for restricted environments
      const ta = document.createElement('textarea');
      ta.value = raw;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      } finally {
        ta.remove();
      }
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || collapsed) return;
    e.preventDefault();
    const el = bodyScrollRef.current;
    if (!el) return;
    const currentH = heightPx ?? el.getBoundingClientRect().height;
    dragStateRef.current = { startY: e.clientY, startH: currentH };

    const onMove = (ev: PointerEvent) => {
      if (!dragStateRef.current) return;
      const dy = ev.clientY - dragStateRef.current.startY;
      const nextH = Math.max(84, Math.min(920, Math.round(dragStateRef.current.startH + dy)));
      setHeightPx(nextH);
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div
      data-testid="published-code-block"
      data-lang={lang}
      data-wrap={wrap ? 'true' : 'false'}
      data-collapsed={collapsed ? 'true' : 'false'}
      className="interactive-code-block my-4 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/90 shadow-2xs transition-colors"
    >
      {/* Feishu-style Fixed Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)]/75 bg-[var(--bg-card)]/65 px-3 py-1.5 text-xs text-[var(--ink-muted)]">
        <button
          type="button"
          data-testid="codeblock-collapse-btn"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition-colors cursor-pointer"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              collapsed ? '-rotate-90' : ''
            }`}
            aria-hidden="true"
          />
          <span>代码块</span>
          {collapsed && (
            <span className="ml-1 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-subtle)]">
              {lang} · {cleanLines.length} 行
            </span>
          )}
        </button>

        <div className="flex items-center gap-1.5">
          {/* Language Switcher */}
          <div className="relative">
            <button
              type="button"
              data-testid="codeblock-lang-btn"
              onClick={() => setLangOpen((v) => !v)}
              className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-hover)]/70 hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <span>{lang}</span>
              <ChevronDown className="h-3 w-3 opacity-75" aria-hidden="true" />
            </button>

            {langOpen && (
              <div className="glass-modal absolute right-0 top-full z-30 mt-1 max-h-56 w-40 overflow-y-auto rounded-md border border-[var(--border)] p-1 shadow-xl">
                {CODE_LANGUAGES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setLang(item);
                      setLangOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-[4px] px-2.5 py-1 text-left text-xs cursor-pointer ${
                      lang === item
                        ? 'bg-[var(--bg-active)] font-semibold text-[var(--accent)]'
                        : 'text-[var(--ink)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <span>{item}</span>
                    {lang === item && <Check className="h-3 w-3" aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="h-3.5 w-px bg-[var(--border)]" aria-hidden="true" />

          {/* Line Wrap Toggle */}
          <button
            type="button"
            data-testid="codeblock-wrap-btn"
            onClick={() => setWrap((w) => !w)}
            className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-hover)]/70 hover:text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <WrapText className="h-3 w-3" aria-hidden="true" />
            <span>{wrap ? '取消自动换行' : '自动换行'}</span>
          </button>

          <span className="h-3.5 w-px bg-[var(--border)]" aria-hidden="true" />

          {/* Copy Button */}
          <button
            type="button"
            data-testid="codeblock-copy-btn"
            onClick={handleCopy}
            className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[var(--ink-muted)] hover:bg-[var(--bg-hover)]/70 hover:text-[var(--ink)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                <span className="text-emerald-600 dark:text-emerald-400">已复制</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>复制</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Collapsible & Resizable Code Viewport with Scrollbars + Dynamic Line Numbers */}
      {!collapsed && (
        <>
          <div
            ref={bodyScrollRef}
            data-testid="codeblock-scroll-body"
            style={heightPx ? { maxHeight: `${heightPx}px` } : undefined}
            className="codeblock-scroller max-h-[520px] overflow-auto bg-[var(--bg-subtle)]/75 font-mono text-[13px] leading-[22px]"
          >
            <div
              className={`grid grid-cols-[auto_1fr] py-2.5 ${
                wrap ? 'w-full' : 'w-max min-w-full'
              }`}
            >
              {tokenLines.map((tokens, lineIdx) => (
                <div key={lineIdx} data-code-line={lineIdx + 1} className="contents">
                  <div
                    aria-hidden="true"
                    className="sticky left-0 z-10 min-w-[2.4rem] select-none bg-[var(--bg-subtle)] pl-2 pr-2.5 text-right font-mono text-[12px] leading-[22px] text-[var(--ink-subtle)]"
                  >
                    {lineIdx + 1}
                  </div>
                  <pre
                    className={`!m-0 !min-h-0 !rounded-none !border-0 !bg-transparent !pl-1.5 !pr-3 !py-0 !font-mono !text-[13px] !leading-[22px] ${
                      wrap ? 'whitespace-pre-wrap break-words min-w-0' : 'whitespace-pre'
                    }`}
                  >
                    <code className="block font-mono">
                      {tokens.length === 0 ? (
                        '\u200B'
                      ) : (
                        tokens.map((tok, tokIdx) => (
                          <span key={tokIdx} className={TOKEN_CLASS_MAP[tok.type]}>
                            {tok.text}
                          </span>
                        ))
                      )}
                    </code>
                  </pre>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom-Center Drag-to-Resize Pill Handle */}
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="拖动调整代码块高度"
            data-testid="codeblock-resize-handle"
            onPointerDown={handleResizePointerDown}
            title="上下拖动调整代码块高度"
            className="group/resize flex h-3.5 cursor-ns-resize items-center justify-center border-t border-[var(--border)]/45 bg-[var(--bg-card)]/35 hover:bg-[var(--bg-hover)]/50 transition-colors select-none"
          >
            <span className="h-1 w-12 rounded-full bg-[var(--ink-subtle)]/35 transition-colors group-hover/resize:bg-[var(--accent)]" />
          </div>
        </>
      )}
    </div>
  );
}
