import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Search, X } from 'lucide-react';
import { CoverImage } from './CoverImage';
import { UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';
import type { SiteSettings } from '../lib/types';

export function ContactModal({
  open,
  onClose,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  settings: SiteSettings;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(settings.contact.qqGroup);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="contact-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 dark:bg-black/55 backdrop-blur-[3px] p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="glass-modal w-full max-w-md rounded-lg border border-[var(--border-strong)]/70 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="contact-modal-title" className="text-lg font-semibold text-[var(--ink)]">
                  {lang === 'en'
                    ? t.contactTitle
                    : settings.contact.qqModalTitle?.trim() || t.contactTitle}
                </h2>
                <p className="mt-1 text-xs text-[var(--ink-subtle)]">
                  {settings.contact.contactNote}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={lang === 'en' ? 'Close modal' : '关闭联系弹窗'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {settings.contact.qrImageUrl && (
                <div className="mx-auto w-44 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-2">
                  <CoverImage
                    src={settings.contact.qrImageUrl}
                    alt={lang === 'en' ? 'Contact QR' : '联系二维码'}
                    aspect="1/1"
                  />
                </div>
              )}

              <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-[var(--ink-subtle)]">{t.qqLabel}</p>
                    <p className="mt-0.5 font-mono text-base font-semibold text-[var(--ink)] tabular-nums">
                      {settings.contact.qqGroup}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                        <span>{t.copiedBtn}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{t.copyBtn}</span>
                      </>
                    )}
                  </button>
                </div>
                {settings.contact.qqGroupNote && (
                  <p className="mt-2 text-xs text-[var(--ink-muted)]">
                    {settings.contact.qqGroupNote}
                  </p>
                )}
              </div>

              {settings.contact.email && (
                <div className="text-xs text-[var(--ink-muted)]">
                  {t.emailLabel}：
                  <a
                    href={`mailto:${settings.contact.email}`}
                    className="font-mono text-[var(--accent)] hover:underline"
                  >
                    {settings.contact.email}
                  </a>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SearchModal({
  open,
  onClose,
  onSearch,
}: {
  open: boolean;
  onClose: () => void;
  onSearch: (query: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="search-modal-title"
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 dark:bg-black/55 backdrop-blur-[3px] p-4 pt-20"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -10 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="glass-modal w-full max-w-lg rounded-lg border border-[var(--border-strong)]/70 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3">
              <h2 id="search-modal-title" className="text-sm font-semibold text-[var(--ink)]">
                {t.searchModalTitle}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={lang === 'en' ? 'Close search' : '关闭搜索框'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] text-[var(--ink-muted)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!query.trim()) return;
                onSearch(query.trim());
                onClose();
              }}
              className="flex items-center gap-2"
            >
              <label htmlFor="global-search-input" className="sr-only">
                {t.searchShort}
              </label>
              <input
                id="global-search-input"
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={t.searchShort}
                className="h-10 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.searchSubmit}</span>
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
