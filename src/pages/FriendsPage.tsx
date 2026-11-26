import { useEffect, useState } from 'react';
import { Check, Copy, MessageSquare } from 'lucide-react';
import { api } from '../lib/api';
import { getCachedFriends, setCachedFriends } from '../lib/publicCache';
import { UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';
import { FriendCard } from '../components/Cards';
import type { FriendLinkItem, SiteSettings } from '../lib/types';

export function FriendsPage({
  settings,
  onOpenContact,
}: {
  settings: SiteSettings;
  onOpenContact: () => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const initialCached = getCachedFriends();
  const [friends, setFriends] = useState<FriendLinkItem[]>(() => initialCached?.items || []);
  const [loading, setLoading] = useState(() => !initialCached);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    const cached = getCachedFriends();
    if (!cached) setLoading(true);
    api
      .getFriends()
      .then((res) => {
        if (!active) return;
        setCachedFriends(res);
        setFriends(res.items || []);
        setError('');
      })
      .catch((err: Error) => {
        if (active && !cached) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://example.com';
  const siteInfoText = `${lang === 'en' ? 'Name' : '名称'}：${
    lang === 'en' ? settings.basic.siteEnName || 'Beifeng Blog' : settings.basic.siteName || '北风博客'
  }\n${lang === 'en' ? 'URL' : '地址'}：${siteOrigin}\n${
    lang === 'en' ? 'Bio' : '简介'
  }：${settings.basic.creatorBio || t.creatorBioFallback}`;

  const handleCopyInfo = async () => {
    try {
      await navigator.clipboard.writeText(siteInfoText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-7">
      <header>
        <h1 className="canvas-heading font-display text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
          {lang === 'zh' && settings.basic.friendsTitle
            ? settings.basic.friendsTitle
            : t.friendsTitle}
        </h1>
        <p className="canvas-subtext mt-2 max-w-2xl text-sm text-[var(--ink-muted)]">
          {lang === 'zh' && settings.basic.friendsSubtitle
            ? settings.basic.friendsSubtitle
            : t.friendsSubtitle}
        </p>
      </header>

      {loading && friends.length === 0 && (
        <div className="py-12 text-center text-xs text-[var(--ink-subtle)]">{t.loading}</div>
      )}
      {error && friends.length === 0 && (
        <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-4 text-xs text-red-500">
          {error}
        </div>
      )}

      {!loading && !error && friends.length === 0 && (
        <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-6 py-12 text-center text-sm text-[var(--ink-muted)]">
          {t.emptyFolder}
        </div>
      )}

      {!error && friends.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {friends.map((friend) => (
            <FriendCard key={friend.id} friend={friend} />
          ))}
        </div>
      )}

      {/* Exchange Friend Links Card */}
      <section className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              {t.applyFriendTitle}
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-[var(--ink-muted)]">
              {lang === 'zh' && settings.basic.friendsApplyNote
                ? settings.basic.friendsApplyNote
                : t.applyFriendDesc}
            </p>
            <pre className="mt-3 overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 font-mono text-xs text-[var(--ink)]">
              <code>{siteInfoText}</code>
            </pre>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyInfo}
              className="btn-3d-accent inline-flex h-10 items-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? t.copiedBtn : t.copyMySite}</span>
            </button>
            <button
              type="button"
              onClick={onOpenContact}
              className="btn-3d-surface inline-flex h-10 items-center gap-1.5 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer whitespace-nowrap"
            >
              <MessageSquare className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>{t.contactNav}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
