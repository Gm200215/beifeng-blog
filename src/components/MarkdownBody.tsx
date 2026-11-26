import type { MouseEvent, ReactNode } from 'react';
import { ArrowUpRight, CheckSquare, Lightbulb, Play, Square } from 'lucide-react';
import { splitRichHtmlByCodeBlocks } from '../lib/codeUtils';
import {
  isRichHtmlContent,
  parseStructuredMarkdown,
  sanitizeMarkdownHref,
  sanitizeRichHtml,
} from '../lib/contentUtils';
import { followSitePage, getSitePagePath } from '../lib/router';
import { useWorkspace } from '../lib/workspaceContext';
import { InteractiveCodeBlock } from './InteractiveCodeBlock';

function navigateInternalHref(href: string, onNavigate?: (path: string) => void) {
  if (onNavigate) {
    onNavigate(href);
    return;
  }
  window.history.pushState({}, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function followInSitePage(event: MouseEvent, href: string, onNavigate?: (path: string) => void) {
  followSitePage(event, getSitePagePath(href), (path) => navigateInternalHref(path, onNavigate));
}

function renderInlineTokens(
  text: string,
  onNavigate?: (path: string) => void
): ReactNode[] {
  const tokenRegex =
    /(\[[^\]]+\]\([^)\s]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/[^\s<>()]+)/g;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];

    if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (linkMatch) {
        const label = linkMatch[1];
        const safeHref = sanitizeMarkdownHref(linkMatch[2]);
        if (safeHref) {
          const isInternal = Boolean(getSitePagePath(safeHref)) || safeHref.startsWith('#');
          nodes.push(
            <a
              key={`lnk-${keyIdx++}`}
              href={safeHref}
              target={isInternal ? undefined : '_blank'}
              rel={isInternal ? undefined : 'noopener noreferrer'}
              onClick={isInternal ? (e) => followInSitePage(e, safeHref, onNavigate) : undefined}
              className="inline-flex items-baseline gap-0.5 font-medium text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-4 transition-colors hover:decoration-[var(--accent)]"
            >
              <span>{label}</span>
              {!isInternal && (
                <ArrowUpRight className="inline h-3 w-3 shrink-0 self-center" aria-hidden="true" />
              )}
            </a>
          );
        } else {
          nodes.push(label);
        }
      } else {
        nodes.push(token);
      }
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`code-${keyIdx++}`}
          className="rounded border border-[var(--border)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--ink)]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`em-${keyIdx++}`} className="italic text-[var(--ink)]">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      const cleaned = token.replace(/[，。！？、；：,.;:!?]+$/, '');
      const trailing = token.slice(cleaned.length);
      const safeHref = sanitizeMarkdownHref(cleaned);
      if (safeHref) {
        const isInternal = Boolean(getSitePagePath(safeHref));
        nodes.push(
          <a
            key={`url-${keyIdx++}`}
            href={safeHref}
            target={isInternal ? undefined : '_blank'}
            rel={isInternal ? undefined : 'noopener noreferrer'}
            onClick={isInternal ? (e) => followInSitePage(e, safeHref, onNavigate) : undefined}
            className="inline-flex items-baseline gap-0.5 break-all font-medium text-[var(--accent)] underline decoration-[var(--accent)]/40 underline-offset-4 transition-colors hover:decoration-[var(--accent)]"
          >
            <span>{cleaned}</span>
            <ArrowUpRight className="inline h-3 w-3 shrink-0 self-center" aria-hidden="true" />
          </a>
        );
        if (trailing) nodes.push(trailing);
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export function MarkdownBody({
  content,
  onNavigate,
}: {
  content: string;
  onNavigate?: (path: string) => void;
}) {
  const { lang } = useWorkspace();

  if (isRichHtmlContent(content)) {
    const cleanHtml = sanitizeRichHtml(content);
    const segments = splitRichHtmlByCodeBlocks(cleanHtml);
    const handleRichClick = (e: MouseEvent<HTMLDivElement>) => {
      const target = (e.target as HTMLElement)?.closest('a');
      if (!target) return;
      followInSitePage(e, sanitizeMarkdownHref(target.getAttribute('href') || ''), onNavigate);
    };
    return (
      <div onClick={handleRichClick} className="feishu-wysiwyg-doc editorial-prose">
        {segments.map((seg, idx) =>
          seg.kind === 'code' ? (
            <InteractiveCodeBlock
              key={`code-${idx}`}
              code={seg.code}
              initialLang={seg.lang}
              initialWrap={seg.wrap}
              initialCollapsed={seg.collapsed}
              initialHeightPx={seg.heightPx}
            />
          ) : (
            <div key={`html-${idx}`} dangerouslySetInnerHTML={{ __html: seg.html }} />
          )
        )}
      </div>
    );
  }

  const blocks = parseStructuredMarkdown(content);

  if (blocks.length === 0) {
    return (
      <p className="text-sm text-[var(--ink-subtle)]">
        {lang === 'en' ? 'No body content yet.' : '暂无正文内容。'}
      </p>
    );
  }

  return (
    <div className="feishu-wysiwyg-doc editorial-prose">
      {blocks.map((block, index) => {
        if (block.type === 'hr') {
          return <hr key={index} className="my-6 border-t border-[var(--border)]" />;
        }
        if (block.type === 'img' && block.src) {
          return (
            <figure
              key={index}
              className="my-6 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)]"
            >
              <img
                src={block.src}
                alt={block.alt || ''}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="max-h-[480px] w-full object-cover"
              />
              {block.alt && (
                <figcaption className="border-t border-[var(--border)] bg-[var(--bg-card)] px-4 py-2 text-center text-xs text-[var(--ink-subtle)]">
                  {block.alt}
                </figcaption>
              )}
            </figure>
          );
        }
        if (block.type === 'video' && block.src) {
          const isDirectVideo =
            /\.(mp4|webm|ogg)(\?|$)/i.test(block.src) || block.src.startsWith('/uploads/');
          return (
            <div
              key={index}
              className="my-6 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3"
            >
              {isDirectVideo ? (
                <video
                  src={block.src}
                  controls
                  preload="metadata"
                  className="max-h-[440px] w-full rounded-md bg-black"
                />
              ) : (
                <a
                  href={block.src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-4 py-3 text-sm font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Play className="h-4 w-4 text-[var(--accent)]" />
                    <span>{block.label || '观看视频'}</span>
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--accent)]" />
                </a>
              )}
              {block.label && isDirectVideo && (
                <p className="mt-2 text-center text-xs text-[var(--ink-subtle)]">{block.label}</p>
              )}
            </div>
          );
        }
        if (block.type === 'button' && block.href) {
          const isInternal = Boolean(getSitePagePath(block.href)) || block.href.startsWith('#');
          return (
            <div key={index} className="my-4">
              <a
                href={block.href}
                target={isInternal ? undefined : '_blank'}
                rel={isInternal ? undefined : 'noopener noreferrer'}
                onClick={isInternal ? (e) => followInSitePage(e, block.href!, onNavigate) : undefined}
                className="btn-3d-accent inline-flex h-10 items-center gap-2 rounded-[5px] bg-[var(--accent)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] whitespace-nowrap"
              >
                <span>{block.label || block.href}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          );
        }
        if (block.type === 'h1') {
          return (
            <h1
              key={index}
              className="font-serif tracking-tight text-[var(--ink)]"
            >
              {renderInlineTokens(block.text || '', onNavigate)}
            </h1>
          );
        }
        if (block.type === 'h2') {
          return (
            <h2
              key={index}
              className="font-serif tracking-tight text-[var(--ink)]"
            >
              {renderInlineTokens(block.text || '', onNavigate)}
            </h2>
          );
        }
        if (block.type === 'h3') {
          return (
            <h3
              key={index}
              className="font-semibold tracking-tight text-[var(--ink)]"
            >
              {renderInlineTokens(block.text || '', onNavigate)}
            </h3>
          );
        }
        if (block.type === 'task' && block.tasks) {
          return (
            <div
              key={index}
              className="my-4 space-y-2 rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-4"
            >
              {block.tasks.map((task, idx) => (
                <div key={idx} className="flex items-start gap-2.5 text-[15px]">
                  {task.checked ? (
                    <CheckSquare
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--accent)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Square
                      className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-subtle)]"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={
                      task.checked
                        ? 'text-[var(--ink-subtle)] line-through'
                        : 'text-[var(--ink)]'
                    }
                  >
                    {renderInlineTokens(task.text, onNavigate)}
                  </span>
                </div>
              ))}
            </div>
          );
        }
        if (block.type === 'callout') {
          return (
            <div
              key={index}
              className="feishu-callout flex items-start gap-3"
            >
              <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] bg-[var(--accent)] text-white">
                <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                {renderInlineTokens(block.text || '', onNavigate)}
              </div>
            </div>
          );
        }
        if (block.type === 'columns') {
          return (
            <div
              key={index}
              className="my-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              <div className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-4 text-sm leading-relaxed text-[var(--ink)]">
                {renderInlineTokens(block.leftCol || '', onNavigate)}
              </div>
              <div className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-4 text-sm leading-relaxed text-[var(--ink)]">
                {renderInlineTokens(block.rightCol || '', onNavigate)}
              </div>
            </div>
          );
        }
        if (block.type === 'table' && block.headers) {
          return (
            <div
              key={index}
              className="my-5 overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--bg-card)]"
            >
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink)]">
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx} className="px-4 py-2.5">
                        {renderInlineTokens(h, onNavigate)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(block.rows || []).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[var(--bg-subtle)]/50">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-4 py-2.5 text-xs text-[var(--ink-muted)]">
                          {renderInlineTokens(cell, onNavigate)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === 'ul') {
          return (
            <ul key={index} className="text-[var(--ink-muted)]">
              {(block.items || []).map((li, idx) => (
                <li key={idx}>
                  {renderInlineTokens(li, onNavigate)}
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'ol') {
          return (
            <ol key={index} className="text-[var(--ink-muted)]">
              {(block.items || []).map((li, idx) => (
                <li key={idx}>
                  {renderInlineTokens(li, onNavigate)}
                </li>
              ))}
            </ol>
          );
        }
        if (block.type === 'quote') {
          return (
            <blockquote
              key={index}
              className="font-serif italic text-[var(--ink)]"
            >
              {renderInlineTokens(block.text || '', onNavigate)}
            </blockquote>
          );
        }
        if (block.type === 'code') {
          return (
            <InteractiveCodeBlock
              key={index}
              code={block.text || ''}
              initialLang={block.lang || 'Plain Text'}
            />
          );
        }
        return (
          <p key={index} className="text-[var(--ink-muted)]">
            {renderInlineTokens(block.text || '', onNavigate)}
          </p>
        );
      })}
    </div>
  );
}
