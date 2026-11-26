import { ArrowLeft, Bookmark, X } from 'lucide-react';
import { useState } from 'react';
import { useArticleFavorites } from '../lib/articleFavorites';
import { articleLinkTitle, articlePath } from '../lib/articleLinks';
import { useWorkspace } from '../lib/workspaceContext';

export function ArticleFavoritesPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { lang } = useWorkspace();
  const en = lang === 'en';
  const { items, setSaved } = useArticleFavorites();
  const [error, setError] = useState('');

  const follow = (path: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onNavigate(path);
  };

  return (
    <section className="mx-auto max-w-3xl space-y-4 pb-8">
      <a href="/articles" onClick={follow('/articles')} className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--accent)]">
        <ArrowLeft className="size-3.5" aria-hidden="true" /> {en ? 'Back to articles' : '返回文章'}
      </a>
      <header className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--bg-active)] text-[var(--accent)]">
          <Bookmark className="size-4" aria-hidden="true" />
        </span>
        <div>
          <h1 className="font-display text-xl font-bold text-[var(--ink)] sm:text-2xl">{en ? 'Article favorites' : '文章收藏夹'}</h1>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">{en ? 'Favorites are saved in this browser.' : '收藏保存在当前浏览器。'}</p>
        </div>
      </header>

      {error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">{error}</p>}
      {items.length ? (
        <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
          {items.map(item => {
            const path = articlePath(item.slug);
            const label = articleLinkTitle(item.title);
            return (
              <li key={item.slug} className="flex items-center gap-3 px-4 py-2.5">
                <a href={path} onClick={follow(path)} className="min-w-0 flex-1 break-words py-1.5 text-sm font-medium text-[var(--ink)] hover:text-[var(--accent)]">
                  {label}
                </a>
                <button
                  type="button"
                  aria-label={en ? `Remove ${label}` : `取消收藏 ${label}`}
                  onClick={() => {
                    setError('');
                    try {
                      setSaved(item, false);
                    } catch {
                      setError(en ? 'Could not remove the favorite.' : '暂时无法取消收藏。');
                    }
                  }}
                  className="grid size-8 shrink-0 place-items-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)]"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 py-10 text-center text-sm text-[var(--ink-muted)]">
          {en ? 'No articles saved yet.' : '还没有收藏文章。'}
        </p>
      )}
    </section>
  );
}
