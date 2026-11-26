import { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Share2, X } from 'lucide-react';
import { useArticleFavorites } from '../lib/articleFavorites';
import { articleLinkTitle, articleSharePath } from '../lib/articleLinks';
import { useWorkspace } from '../lib/workspaceContext';

interface ArticleActionsProps {
  articleId: string;
  slug: string;
  title: string;
}

const buttonClass = 'group inline-flex h-8 w-[76px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[5px] border px-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';
const iconClass = 'size-3.5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:-translate-y-px motion-safe:group-active:scale-90';
const neutral = 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]';
const failure = 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300';

export function ArticleActions({ articleId, slug, title }: ArticleActionsProps) {
  const { lang } = useWorkspace();
  const en = lang === 'en';
  const { items, setSaved } = useArticleFavorites();
  const saved = items.some(item => item.slug === slug);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [favoriteFailed, setFavoriteFailed] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);
  const copyRequest = useRef(0);

  useEffect(() => () => {
    copyRequest.current++;
    window.clearTimeout(copyTimer.current);
  }, []);

  const share = async () => {
    const request = ++copyRequest.current;
    window.clearTimeout(copyTimer.current);
    const url = new URL(articleSharePath(articleId), window.location.origin);
    let status: 'copied' | 'failed';
    try {
      await navigator.clipboard.writeText(articleLinkTitle(title) + '\n' + url.href);
      status = 'copied';
    } catch {
      status = 'failed';
    }
    if (request !== copyRequest.current) return;
    setCopyStatus(status);
    copyTimer.current = window.setTimeout(() => setCopyStatus('idle'), 2200);
  };

  const toggleFavorite = () => {
    try {
      setSaved({ slug, title }, !saved);
      setFavoriteFailed(false);
    } catch {
      setFavoriteFailed(true);
    }
  };

  const shareLabel = copyStatus === 'copied' ? (en ? 'Copied' : '已复制')
    : copyStatus === 'failed' ? (en ? 'Failed' : '未复制') : (en ? 'Share' : '分享');
  const favoriteLabel = favoriteFailed ? (en ? 'Failed' : '失败')
    : saved ? (en ? 'Saved' : '已收藏') : (en ? 'Save' : '收藏');
  const shareStyle = copyStatus === 'copied'
    ? 'border-emerald-600/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
    : copyStatus === 'failed' ? failure : neutral;
  const favoriteStyle = favoriteFailed ? failure
    : saved ? 'border-[var(--accent)]/45 bg-[var(--bg-active)] text-[var(--accent)]' : neutral;
  const ShareIcon = copyStatus === 'copied' ? Check : copyStatus === 'failed' ? X : Share2;

  return (
    <div className="ml-auto flex shrink-0 items-center gap-1.5">
      <button type="button" onClick={() => void share()} className={buttonClass + ' ' + shareStyle}>
        <ShareIcon className={iconClass} aria-hidden="true" />
        <span aria-live="polite">{shareLabel}</span>
      </button>
      <button
        type="button"
        aria-label={en ? 'Save to site favorites' : '加入站内收藏夹'}
        aria-pressed={saved}
        onClick={toggleFavorite}
        className={buttonClass + ' ' + favoriteStyle}
      >
        <Bookmark className={iconClass + (saved ? ' fill-current' : '')} aria-hidden="true" />
        <span aria-live="polite">{favoriteLabel}</span>
      </button>
    </div>
  );
}
