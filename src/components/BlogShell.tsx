import { useState, type ReactNode } from 'react';
import { LayoutGroup, motion, AnimatePresence } from 'motion/react';
import { Menu, X } from 'lucide-react';
import { BeifengLogo } from './BeifengLogo';
import {
  FloatingEditorialDock,
  ScrollProgressRibbon,
} from './MagazineEffects';
import { UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';
import type { SiteSettings } from '../lib/types';

interface BlogShellProps {
  pathname: string;
  settings: SiteSettings;
  onNavigate: (path: string) => void;
  onOpenContact: () => void;
  children: ReactNode;
}

export function BlogShell({
  pathname,
  settings,
  onNavigate,
  onOpenContact,
  children,
}: BlogShellProps) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const beian = settings.footer.beian?.trim();

  const displaySiteName =
    lang === 'en' ? settings.basic.siteEnName || t.siteName : settings.basic.siteName || t.siteName;

  const navItems = [
    {
      id: 'home',
      label: t.homeNav,
      href: '/',
      active: pathname === '/',
    },
    {
      id: 'articles',
      label: t.articlesNav,
      href: '/articles',
      active: pathname.startsWith('/articles'),
    },
    {
      id: 'projects',
      label: t.projectsNav,
      href: '/projects',
      active: (pathname.startsWith('/projects') || pathname.startsWith('/tools')),
    },
    {
      id: 'friends',
      label: t.friendsNav,
      href: '/friends',
      active: pathname === '/friends',
    },
  ];

  const handleNavClick = (href: string) => {
    setMobileMenuOpen(false);
    onNavigate(href);
  };

  return (
    <div className="anime-backdrop relative z-10 flex min-h-screen flex-col text-[var(--ink)]">
      <FloatingEditorialDock />

      {/* Fixed header with navigation and scroll progress */}
      <header className="site-chrome fixed inset-x-0 top-0 z-40 border-b border-[var(--border)]/50 bg-[var(--bg-chrome)] backdrop-blur-md">
        <div className="mx-auto flex h-[44px] max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6 lg:grid lg:grid-cols-12 lg:gap-6">
          {/* Zone 1: Brand Wordmark (single line) */}
          <motion.a
            href="/"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 24 }}
            onClick={(e) => {
              e.preventDefault();
              handleNavClick('/');
            }}
            className="inline-flex shrink-0 items-center whitespace-nowrap rounded-[5px] py-0.5 focus:outline-none lg:col-span-4 lg:justify-self-start"
          >
            <BeifengLogo siteName={displaySiteName} size="md" />
          </motion.a>

          {/* Zone 2: 4 Fixed Nav Links with liquid-smooth spring sliding underline */}
          <LayoutGroup id="primary-top-nav">
            <nav
              aria-label={lang === 'en' ? 'Primary navigation' : '主导航'}
              className="hidden items-center justify-end gap-6 md:flex lg:col-span-8 lg:gap-7"
            >
              {navItems.map((item) => (
                <motion.a
                  key={item.id}
                  href={item.href}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNavClick(item.href);
                  }}
                  aria-current={item.active ? 'page' : undefined}
                  className={`relative inline-flex h-[44px] items-center text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 ${
                    item.active
                      ? 'font-semibold text-[var(--accent)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.active && (
                    <motion.span
                      layoutId="primary-nav-active-rail"
                      transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.75 }}
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 z-10 h-[2.5px] rounded-full bg-gradient-to-r from-[var(--accent)] via-[#f59e0b] to-[var(--accent)]"
                    />
                  )}
                </motion.a>
              ))}
            </nav>
          </LayoutGroup>

          {/* Mobile controls */}
          <div className="flex shrink-0 items-center gap-2 md:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={lang === 'en' ? 'Toggle navigation menu' : '打开导航菜单'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink)] hover:border-[var(--accent)] md:hidden cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="glass-modal overflow-hidden border-t border-[var(--border)] md:hidden"
            >
              <div className="mx-auto max-w-[1280px] px-4 py-4">
                <nav className="grid grid-cols-2 gap-2" aria-label="Mobile Navigation">
                  {navItems.map((item) => (
                    <a
                      key={item.id}
                      href={item.href}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNavClick(item.href);
                      }}
                      className={`flex h-10 items-center justify-center rounded-[5px] border text-sm font-medium transition-colors ${
                        item.active
                          ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--accent)]'
                          : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink)]'
                      }`}
                    >
                      {item.label}
                    </a>
                  ))}
                </nav>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* Integrated Anime Character Walking Along Bottom Edge of Header */}
        <ScrollProgressRibbon />
      </header>

      {/* Main Content — crisp breathing gap below compact 44px header */}
      <main className="relative z-10 mx-auto w-full max-w-[1280px] flex-1 px-3.5 pt-[52px] pb-8 sm:px-6 sm:pt-[56px] sm:pb-7">
        {children}
      </main>

      {/* Compact Independent Magazine Footer */}
      <footer className="site-chrome relative z-10 border-t border-[var(--border)]/50 bg-[var(--bg-chrome)] pb-16 sm:pb-0">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3 px-4 pt-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3.5 sm:pr-20">
          <div className="flex flex-wrap items-center gap-3">
            <BeifengLogo siteName={displaySiteName} size="sm" />
            <span className="text-xs text-[var(--ink-subtle)]">
              {settings.footer.copyright || '© 北风博客'}
            </span>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[var(--ink-muted)] sm:gap-x-5">
            {beian && (
              <a
                href="https://beian.miit.gov.cn/"
                target="_blank"
                rel="noopener noreferrer"
                className="whitespace-nowrap text-[var(--ink-subtle)] transition-colors hover:text-[var(--accent)] hover:underline"
              >
                {beian}
              </a>
            )}
            {settings.footer.showAboutLink && (
              <a
                href="/about"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/about');
                }}
                className="hover:text-[var(--accent)] transition-colors whitespace-nowrap"
              >
                {t.aboutNav}
              </a>
            )}
            <button
              type="button"
              onClick={onOpenContact}
              className="hover:text-[var(--accent)] transition-colors whitespace-nowrap cursor-pointer"
            >
              {t.contactNav}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
