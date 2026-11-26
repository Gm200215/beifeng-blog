import { useEffect, useRef, useState } from 'react';
import { FileText, RotateCcw, Trash2, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { ArticleItem } from '../../lib/types';

type Confirmation = { kind: 'article'; item: ArticleItem } | { kind: 'empty'; ids: string[] };

const quietButton = 'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors disabled:opacity-50';
const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' });

export function ArticleTrashDialog({
  articles,
  onClose,
  onRefresh,
}: {
  articles: ArticleItem[];
  onClose: () => void;
  onRefresh: () => void | Promise<void>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  const run = async (operation: () => Promise<string>) => {
    if (pending) return;
    setPending(true);
    setError('');
    setNotice('');
    try {
      const message = await operation();
      setConfirmation(null);
      await onRefresh();
      setNotice(message);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setPending(false);
    }
  };

  const restore = (item: ArticleItem) => run(async () => {
    const { item: restored } = await api.restoreArticle(item.id);
    const state = { published: '已发布', pending: '待发布', draft: '草稿', trash: '回收站' }[restored.status];
    return `「${restored.title}」已恢复为${state}。`;
  });

  const permanentlyDelete = (target: Confirmation) => run(async () => {
    if (target.kind === 'article') {
      await api.deleteArticle(target.item.id, true);
      return '文章已彻底删除。';
    }
    const { deletedCount } = await api.emptyArticleTrash(target.ids);
    return `已彻底删除 ${deletedCount} 篇文章。`;
  });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="article-trash-title"
      onCancel={(event) => {
        event.preventDefault();
        if (pending) return;
        if (confirmation) setConfirmation(null);
        else onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) onClose();
      }}
      className="m-auto w-[calc(100%_-_2rem)] max-w-xl overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-card-base)] p-0 text-[var(--ink)] shadow-2xl backdrop:bg-black/45 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex max-h-[85dvh] flex-col bg-[var(--bg-overlay)]">
        <header className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-4 sm:px-5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--bg-active)] text-[var(--accent)]">
            <Trash2 className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="article-trash-title" className="text-sm font-semibold sm:text-base">文章回收站</h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{articles.length} 篇文章</p>
          </div>
          <button
            type="button"
            aria-label="关闭回收站"
            disabled={pending}
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)] disabled:opacity-50"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-5">
          {articles.length === 0 ? (
            <div className="grid justify-items-center gap-2 py-10 text-center">
              <FileText className="size-5 text-[var(--ink-subtle)]" aria-hidden="true" />
              <p className="text-sm font-medium">回收站是空的</p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {articles.map((item) => {
                const date = Date.parse(item.trashedAt || item.updatedAt);
                const original = item.statusBeforeTrash === 'published' ? '已发布' : item.statusBeforeTrash === 'pending' ? '待发布' : '草稿';
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-2 py-3 sm:flex-nowrap">
                    <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                      <p className="break-words text-sm font-medium">{item.title || '无标题文章'}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--ink-muted)]">
                        <span>{item.category || '未分类'}</span>
                        <span>恢复为{original}</span>
                        {Number.isFinite(date) && <span>{dateFormat.format(date)}</span>}
                      </p>
                    </div>
                    <div className="ml-auto flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`恢复 ${item.title}`}
                        disabled={pending || confirmation !== null}
                        onClick={() => void restore(item)}
                        className={quietButton + ' bg-[var(--bg-active)] text-[var(--accent)] hover:bg-[var(--bg-subtle)]'}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" /> 恢复
                      </button>
                      <button
                        type="button"
                        aria-label={`彻底删除 ${item.title}`}
                        disabled={pending || confirmation !== null}
                        onClick={() => {
                          setError('');
                          setNotice('');
                          setConfirmation({ kind: 'article', item });
                        }}
                        className={quietButton + ' text-[var(--ink-muted)] hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-300'}
                      >
                        彻底删除
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="space-y-2 border-t border-[var(--border)] bg-[var(--bg-subtle)] px-4 py-3 sm:px-5">
          {error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</p>}
          {notice && <p role="status" className="text-xs text-[var(--ink-muted)]">{notice}</p>}
          {confirmation ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex-1 basis-48 break-words text-xs leading-relaxed">
                {confirmation.kind === 'article'
                  ? `彻底删除「${confirmation.item.title || '无标题文章'}」？此操作无法撤销。`
                  : `彻底删除这 ${confirmation.ids.length} 篇文章？此操作无法撤销。`}
              </p>
              <div className="ml-auto flex shrink-0 gap-1.5">
                <button type="button" disabled={pending} onClick={() => setConfirmation(null)} className={quietButton + ' border border-[var(--border)] bg-[var(--bg-card)]'}>取消</button>
                <button type="button" disabled={pending} onClick={() => void permanentlyDelete(confirmation)} className={quietButton + ' bg-red-700 text-white hover:bg-red-800'}>
                  {pending ? '正在删除…' : '确认删除'}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={pending || articles.length === 0}
                onClick={() => {
                  setError('');
                  setNotice('');
                  setConfirmation({ kind: 'empty', ids: articles.map(item => item.id) });
                }}
                className={quietButton + ' text-red-700 hover:bg-red-500/10 dark:text-red-300'}
              >
                <Trash2 className="size-3.5" aria-hidden="true" /> 清空回收站
              </button>
            </div>
          )}
        </footer>
      </div>
    </dialog>
  );
}
