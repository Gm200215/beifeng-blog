import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
} from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Heart,
  MessageSquare,
  Search,
  Tv,
  Wind,
} from 'lucide-react';
import { api, type HomeResponse } from '../lib/api';
import {
  getCachedHome,
  setCachedHome,
} from '../lib/publicCache';
import {
  ANIME_CREATOR_AVATAR,
  ANIME_HERO_BANNER,
  resolveAvatarUrl,
  resolveHeroBannerUrl,
} from '../lib/animeAssets';
import { UI_TEXT } from '../lib/i18n';
import { useWorkspace } from '../lib/workspaceContext';
import {
  ArticleCard,
  FriendCard,
  LeadArticleCard,
  ProjectCard,
} from '../components/Cards';
import { SearchDrawer, type SearchAllPayload } from '../components/SearchDrawer';
import { HeroStarlightDrift, TypewriterMotto } from '../components/MagazineEffects';
import type {
  ArticleItem,
  ExplorerCounts,
  ProjectItem,
  SiteSettings,
} from '../lib/types';

interface HomePageProps {
  onNavigate: (path: string) => void;
  onOpenContact: () => void;
  initialSettings: SiteSettings;
  counts: ExplorerCounts;
}

export function HomePage({
  onNavigate,
  onOpenContact,
  initialSettings,
  counts,
}: HomePageProps) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];

  const [data, setData] = useState<HomeResponse | null>(() => getCachedHome());
  const [loading, setLoading] = useState(() => !getCachedHome());
  const [error, setError] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerResults, setDrawerResults] = useState<SearchAllPayload | null>(null);
  const searchBoxRef = useRef<HTMLFormElement | null>(null);

  const [moodIdx, setMoodIdx] = useState(0);
  const [energyCount, setEnergyCount] = useState<number | null>(null);
  const [heartError, setHeartError] = useState('');
  const [uidCopied, setUidCopied] = useState(false);
  const [pops, setPops] = useState<Array<{ id: number; text: string; xOffset: number }>>([]);
  const popSeqRef = useRef(1);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      void api.getHeartCount().then(({ count }) => {
        if (active) setEnergyCount(previous => Math.max(previous ?? 0, count));
      }).catch(() => {});
    };
    refresh();
    const timer = window.setInterval(refresh, 10000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  // Interactive 3D tilt + prism border halo & glass gloss for Left Creator Card
  const profileCardRef = useRef<HTMLDivElement | null>(null);
  const profileRawRX = useMotionValue(0);
  const profileRawRY = useMotionValue(0);
  const profileRX = useSpring(profileRawRX, { stiffness: 260, damping: 24, mass: 0.65 });
  const profileRY = useSpring(profileRawRY, { stiffness: 260, damping: 24, mass: 0.65 });

  // Interactive subtle cursor parallax depth for Hero Banner
  const heroRef = useRef<HTMLElement | null>(null);
  const heroRawX = useMotionValue(0);
  const heroRawY = useMotionValue(0);
  const heroImgX = useSpring(heroRawX, { stiffness: 140, damping: 22, mass: 0.7 });
  const heroImgY = useSpring(heroRawY, { stiffness: 140, damping: 22, mass: 0.7 });

  useEffect(() => {
    let active = true;
    const cachedHome = getCachedHome();
    if (cachedHome) {
      setData(cachedHome);
      setLoading(false);
    } else {
      api.getHome().then((homeRes) => {
        if (!active) return;
        setCachedHome(homeRes);
        setData(homeRes);
        setError('');
      }).catch((err: Error) => {
        if (active) setError(err.message);
      }).finally(() => {
        if (active) setLoading(false);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Debounced live fuzzy search for right-side SearchDrawer (leaves Left Creator Card completely intact)
  useEffect(() => {
    const q = searchInput.trim();
    if (!q) {
      setDrawerOpen(false);
      setDrawerResults(null);
      setDrawerLoading(false);
      return;
    }

    let active = true;
    setDrawerOpen(true);
    setDrawerLoading(true);
    const timer = window.setTimeout(() => {
      api
        .searchAll(q)
        .then((res) => {
          if (active) setDrawerResults(res);
        })
        .catch(() => {
          if (active) setDrawerResults(null);
        })
        .finally(() => {
          if (active) setDrawerLoading(false);
        });
    }, 150);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchInput]);

  // Prefer the freshest settings passed from parent or loaded from home response
  const settings = initialSettings || data?.settings;
  const liveCounts = data?.counts || counts;
  const bilibiliUrl =
    settings.basic.bilibiliSpaceUrl?.trim() || 'https://www.bilibili.com/';

  const avatarSrc = resolveAvatarUrl(settings.basic.creatorAvatarUrl);

  const rawHandle = (settings.basic.creatorHandle || '').replace(/\s*·\s*UID\s*\d+/i, '').trim();
  const displayCreatorName =
    lang === 'en' ? t.creatorName : rawHandle || '博客作者';

  const displayCreatorUid = settings.basic.creatorUid?.trim() || 'UID 公开示例';

  const displayBilibiliTitle =
    lang === 'en'
      ? 'Bilibili Channel'
      : settings.basic.bilibiliTitle?.trim() || 'B站小窝';
  const displayBilibiliSub =
    lang === 'en'
      ? 'Watch clips ✦'
      : settings.basic.bilibiliSubtitle?.trim() || '看点好玩视频 ✦';

  const displayQqTitle =
    lang === 'en'
      ? t.contactNav
      : settings.basic.qqCardTitle?.trim() || t.contactNav;
  const displayQqSub =
    lang === 'en'
      ? 'Say hi ✨'
      : settings.basic.qqCardSubtitle?.trim() || '来群里摸鱼 ✨';

  const heroBannerSrc = resolveHeroBannerUrl(settings.basic.heroBannerUrl);

  const articlesModule = data?.modules.find((m) => m.id === 'articles');
  const projectsModule = data?.modules.find((m) => m.id === 'projects');

  const articles = (articlesModule?.items || []) as ArticleItem[];
  const projects = (projectsModule?.items || []) as ProjectItem[];
  const friendsList = data?.friends ?? [];

  const isLegacyHeroTitle =
    !settings.basic.heroTitle ||
    settings.basic.heroTitle === '北风的个人文件工作台' ||
    settings.basic.heroTitle === '博客作者的内容空间与工具工作台';
  const heroTitle =
    lang === 'en'
      ? t.heroTitleFallback
      : isLegacyHeroTitle
        ? t.heroTitleFallback
        : settings.basic.heroTitle;

  const rawBio = settings.basic.creatorBio?.replace(/[,，、\s]*Gribo\s*的开发者之一[。.]?/g, '').trim();
  const displayBio =
    lang === 'en' ? t.creatorBioFallback : rawBio || t.creatorBioFallback;

  const customIntro = settings.basic.heroIntro?.trim();
  const mottoLines = useMemo(() => {
    if (lang === 'en') {
      return ['Tiny essays & cozy starry tools ✨', 'Crafted with warm ink & curiosity ✦'];
    }
    if (
      customIntro &&
      customIntro !== '写字、画画、做点小玩意儿。' &&
      customIntro !== '写点可爱的字，做点好玩的小东西 ✨'
    ) {
      return [customIntro, '把日常灵感装订成册 ✦'];
    }
    return ['写点可爱的字，做点好玩的小东西 ✨', '把日常灵感装订成册 ✦'];
  }, [lang, customIntro]);

  const customMood = settings.basic.creatorMood?.trim();
  const moods = useMemo(() => {
    if (lang === 'en') {
      return ['Watching anime ✨', 'Writing notes ✎', 'Starlight mode ✦', 'Brainstorming ⚡'];
    }
    const base = ['摸鱼看番中 🍡', '煮酒写字中 ✒️', '灵感满格中 ⚡', '星夜发呆中 🌙'];
    if (customMood && !base.includes(customMood)) {
      return [customMood, ...base];
    }
    return base;
  }, [lang, customMood]);

  const reactions = useMemo(
    () =>
      lang === 'en'
        ? ['+1 Energy ★', 'Headpat ♡', '(≧▽≦)/', 'Inspo +1 ✨']
        : ['元气 +1 ★', '摸摸头 ♡', '(≧▽≦)/', '灵感 +1 ✦'],
    [lang]
  );

  const triggerPoke = async () => {
    setHeartError('');
    try {
      const { count } = await api.addHeart();
      setEnergyCount(previous => Math.max(previous ?? 0, count));
    } catch {
      setHeartError(lang === 'en' ? 'Could not save your heart. Please try again.' : '点赞保存失败，请再试一次。');
      return;
    }
    setMoodIdx((i) => (i + 1) % moods.length);
    const id = popSeqRef.current++;
    const text = reactions[id % reactions.length];
    const xOffset = ((id % 3) - 1) * 18;
    setPops((prev) => [...prev.slice(-4), { id, text, xOffset }]);
    window.setTimeout(() => {
      setPops((prev) => prev.filter((p) => p.id !== id));
    }, 900);
  };

  const [leadArticle, ...secondaryArticles] = articles;

  return (
    <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12 lg:items-start">
      {/* LEFT COLUMN: Creator Profile Card (clean surface without backlight, lively inner widget animations) */}
      <aside className="spatial-tilt-stage lg:sticky lg:top-[56px] lg:col-span-4">
        <motion.div
          ref={profileCardRef}
          onPointerMove={(e) => {
            const el = profileCardRef.current;
            if (!el) return;
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const px = (e.clientX - rect.left) / rect.width;
            const py = (e.clientY - rect.top) / rect.height;
            profileRawRY.set((px - 0.5) * 5);
            profileRawRX.set((0.5 - py) * 5);
          }}
          onPointerLeave={() => {
            profileRawRX.set(0);
            profileRawRY.set(0);
          }}
          style={{ rotateX: profileRX, rotateY: profileRY, transformStyle: 'preserve-3d' }}
          className="glass-panel card-clean group relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] will-change-transform"
        >

          {/* Top Status Strip: Brand Status + Bouncy Heart Energy Pill */}
          <div className="relative z-10 flex items-center justify-between bg-[var(--bg-subtle)]/85 px-4 py-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]">
              <span className="relative flex h-2 w-2" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent)] opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent)]" />
              </span>
              <Wind className="beifeng-wind-line h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Beifeng Studio · Open' : '北风小站 · 营业中'}</span>
            </span>

            <motion.button
              type="button"
              whileHover={{ scale: 1.08, y: -1 }}
              whileTap={{ scale: 0.86 }}
              transition={{ type: 'spring', stiffness: 460, damping: 20 }}
              onClick={triggerPoke}
              title={lang === 'en' ? 'Tap to give a headpat!' : '戳一下投喂元气！'}
              className="group/heart inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[var(--border)]/80 bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] shadow-2xs transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
            >
              <motion.span
                key={energyCount}
                initial={{ scale: 1.5, rotate: -14 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 16 }}
                className="inline-flex"
              >
                <Heart
                  className="h-3 w-3 text-[var(--accent)] transition-transform duration-200 group-hover/heart:scale-115 group-hover/heart:fill-[var(--accent)]/25"
                  aria-hidden="true"
                />
              </motion.span>
              <motion.span
                key={`cnt-${energyCount}`}
                initial={{ y: -4, opacity: 0.6 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.2 }}
                className="font-mono tabular-nums"
              >
                {energyCount ?? '—'}
              </motion.span>
            </motion.button>
          </div>
          {heartError && <p role="status" className="px-4 pt-2 text-xs text-[var(--ink-muted)]">{heartError}</p>}

          <div className="relative z-10 p-4 sm:p-5">
            {/* Avatar + Name + Animated Mood Chip + Interactive Copyable UID Pill */}
            <div className="relative flex items-center gap-3.5">
              <div className="relative shrink-0">
                <motion.button
                  type="button"
                  whileHover={{ rotate: 6, scale: 1.08, y: -2 }}
                  whileTap={{ scale: 0.88, rotate: -8 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 16 }}
                  onClick={triggerPoke}
                  aria-label={lang === 'en' ? 'Pat Beifeng avatar' : '戳一下北风头像'}
                  className="relative block overflow-hidden rounded-md border border-[var(--border)] shadow-sm transition-shadow hover:border-[var(--accent)] hover:shadow-[0_8px_20px_-6px_rgba(232,90,52,0.42)] cursor-pointer"
                >
                  <img
                    src={avatarSrc}
                    alt={displayCreatorName}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-md object-cover transition-transform duration-300 hover:scale-105"
                  />
                </motion.button>

                {/* Floating +1 anime reactions */}
                <div className="pointer-events-none absolute -top-2 left-1/2 z-30 -translate-x-1/2">
                  <AnimatePresence>
                    {pops.map((p) => (
                      <motion.span
                        key={p.id}
                        initial={{ opacity: 0, y: 4, x: p.xOffset, scale: 0.65 }}
                        animate={{ opacity: 1, y: -34, x: p.xOffset, scale: 1.08 }}
                        exit={{ opacity: 0, y: -52, scale: 0.8 }}
                        transition={{ duration: 0.78, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute whitespace-nowrap rounded-[5px] border border-[var(--accent)]/35 bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent)] shadow-md"
                      >
                        {p.text}
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="truncate text-base font-bold tracking-tight text-[var(--ink)]">
                    {displayCreatorName}
                  </h2>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.06, y: -1 }}
                    whileTap={{ scale: 0.92 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                    onClick={() => setMoodIdx((i) => (i + 1) % moods.length)}
                    className="inline-flex items-center overflow-hidden rounded-[5px] border border-transparent bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-muted)] transition-colors hover:border-[var(--accent)]/40 hover:bg-[var(--bg-active)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={moodIdx % moods.length}
                        initial={{ y: 7, opacity: 0, scale: 0.92 }}
                        animate={{ y: 0, opacity: 1, scale: 1 }}
                        exit={{ y: -7, opacity: 0, scale: 0.92 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="inline-block"
                      >
                        {moods[moodIdx % moods.length]}
                      </motion.span>
                    </AnimatePresence>
                  </motion.button>
                </div>

                {displayCreatorUid && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04, y: -1 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 22 }}
                    onClick={() => {
                      const rawDigits = displayCreatorUid.replace(/^UID\s*/i, '').trim() || displayCreatorUid;
                      navigator.clipboard?.writeText(rawDigits).catch(() => {});
                      setUidCopied(true);
                      window.setTimeout(() => setUidCopied(false), 1400);
                    }}
                    title={lang === 'en' ? 'Click to copy UID' : '点击复制 UID'}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-[5px] bg-[var(--accent)]/12 px-2 py-0.5 font-mono text-[11px] font-semibold tracking-tight text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/20 cursor-pointer"
                  >
                    {uidCopied ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>{lang === 'en' ? 'Copied' : '已复制 UID'}</span>
                      </>
                    ) : (
                      <span>{displayCreatorUid}</span>
                    )}
                  </motion.button>
                )}
              </div>
            </div>

            <p className="mt-3.5 text-xs leading-relaxed text-[var(--ink-muted)]">{displayBio}</p>

            {/* Subtle Dashed Divider */}
            <div className="my-3.5 border-t border-dashed border-[var(--border)]/75" aria-hidden="true" />

            {/* Tactile 2-Column Metric Tiles with Spring Lift & Index Pop (no shimmer flash) */}
            <div className="grid grid-cols-2 gap-2.5">
              <motion.a
                href="/articles"
                whileHover={{ y: -3, scale: 1.025 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/articles');
                }}
                className="group/stat relative overflow-hidden rounded-md bg-[var(--bg-subtle)]/80 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1px_2px_rgba(23,22,21,0.04)] ring-1 ring-[var(--border)]/65 transition-colors hover:bg-[var(--bg-card)] hover:ring-[var(--accent)]"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ink-subtle)] transition-colors group-hover/stat:text-[var(--ink)]">
                    {t.articlesNav}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[var(--accent)]/75 transition-transform duration-200 group-hover/stat:scale-110 group-hover/stat:text-[var(--accent)]">
                    01
                  </span>
                </div>
                <span className="mt-1 inline-block font-mono text-xl font-bold text-[var(--ink)] tabular-nums transition-all duration-200 group-hover/stat:translate-x-0.5 group-hover/stat:text-[var(--accent)]">
                  {liveCounts.articles}
                </span>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-[2px] origin-left scale-x-0 rounded-full bg-gradient-to-r from-[var(--accent)] to-[#f59e0b] transition-transform duration-300 group-hover/stat:scale-x-100"
                />
              </motion.a>

              <motion.a
                href="/projects"
                whileHover={{ y: -3, scale: 1.025 }}
                whileTap={{ scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/projects');
                }}
                className="group/stat relative overflow-hidden rounded-md bg-[var(--bg-subtle)]/80 px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_1px_2px_rgba(23,22,21,0.04)] ring-1 ring-[var(--border)]/65 transition-colors hover:bg-[var(--bg-card)] hover:ring-[var(--accent)]"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ink-subtle)] transition-colors group-hover/stat:text-[var(--ink)]">
                    {t.projectsNav}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[var(--accent)]/75 transition-transform duration-200 group-hover/stat:scale-110 group-hover/stat:text-[var(--accent)]">
                    02
                  </span>
                </div>
                <span className="mt-1 inline-block font-mono text-xl font-bold text-[var(--ink)] tabular-nums transition-all duration-200 group-hover/stat:translate-x-0.5 group-hover/stat:text-[var(--accent)]">
                  {liveCounts.projects}
                </span>
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-[2px] origin-left scale-x-0 rounded-full bg-gradient-to-r from-[var(--accent)] to-[#fb7299] transition-transform duration-300 group-hover/stat:scale-x-100"
                />
              </motion.a>
            </div>

            {/* Tactile Bilibili & QQ Action Cards with Spring Lift & Playful Icon Motion (no shimmer flash) */}
            <div className="mt-2.5 space-y-2">
              <motion.a
                href={bilibiliUrl}
                target="_blank"
                rel="noopener noreferrer"
                whileHover={{ y: -2, x: 2, scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                className="group/bili flex items-center justify-between rounded-md bg-[#fb7299]/[0.08] px-3 py-2.5 shadow-2xs ring-1 ring-[#fb7299]/28 transition-colors hover:bg-[#fb7299]/[0.15] hover:ring-[#fb7299]/70"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-[5px] bg-[#fb7299] text-white shadow-xs transition-transform duration-300 group-hover/bili:-rotate-6 group-hover/bili:scale-110">
                    <Tv className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[var(--ink)] transition-colors group-hover/bili:text-[#e54d79] dark:group-hover/bili:text-[#ff8fb1]">
                      {displayBilibiliTitle}
                    </p>
                    <p className="text-[11px] text-[var(--ink-subtle)]">{displayBilibiliSub}</p>
                  </div>
                </div>
                <ArrowUpRight
                  className="h-3.5 w-3.5 text-[#fb7299] transition-transform duration-200 group-hover/bili:translate-x-1 group-hover/bili:-translate-y-1"
                  aria-hidden="true"
                />
              </motion.a>

              <motion.button
                type="button"
                whileHover={{ y: -2, x: 2, scale: 1.01 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                onClick={onOpenContact}
                className="group/qq flex w-full items-center justify-between rounded-md bg-[var(--bg-subtle)]/80 px-3 py-2.5 text-left shadow-2xs ring-1 ring-[var(--border)]/70 transition-colors hover:bg-[var(--bg-active)]/65 hover:ring-[var(--accent)] cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-[5px] border border-[var(--border)]/75 bg-[var(--bg-card)] text-[var(--accent)] shadow-2xs transition-transform duration-300 group-hover/qq:rotate-6 group-hover/qq:scale-110 group-hover/qq:border-[var(--accent)]/50">
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-[var(--ink)] transition-colors group-hover/qq:text-[var(--accent)]">
                      {displayQqTitle}
                    </p>
                    <p className="text-[11px] text-[var(--ink-subtle)]">{displayQqSub}</p>
                  </div>
                </div>
                <ArrowRight
                  className="h-3.5 w-3.5 text-[var(--ink-subtle)] transition-transform duration-200 group-hover/qq:translate-x-1 group-hover/qq:text-[var(--accent)]"
                  aria-hidden="true"
                />
              </motion.button>
            </div>
          </div>
        </motion.div>
      </aside>

      {/* RIGHT COLUMN: Single-Surface Search Bar + Clean Hero + Articles + Projects + Friends */}
      <div className="space-y-5 sm:space-y-6 lg:col-span-8">
        {/* Single-Surface Frosted Search Bar (clean, zero placeholder clutter) */}
        <form
          ref={searchBoxRef}
          onSubmit={(e) => {
            e.preventDefault();
            const q = searchInput.trim();
            if (!q) return;
            setDrawerOpen(false);
            onNavigate(`/search?s=${encodeURIComponent(q)}`);
          }}
          className="glass-panel card-3d relative z-30 flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 py-1.5 sm:px-3.5 sm:py-2 focus-within:border-[var(--accent)]"
        >
          <Search className="ml-1 h-4 w-4 shrink-0 text-[var(--ink-subtle)]" aria-hidden="true" />
          <label htmlFor="right-top-search" className="sr-only">
            {t.searchPlaceholder}
          </label>
          <input
            id="right-top-search"
            type="search"
            value={searchInput}
            onFocus={() => {
              if (searchInput.trim()) setDrawerOpen(true);
            }}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label={t.searchPlaceholder}
            className="h-8 min-w-0 flex-1 bg-transparent px-1.5 text-sm sm:text-xs text-[var(--ink)] focus:outline-none"
          />
          <button
            type="submit"
            aria-label={t.searchSubmit}
            className="btn-3d-accent inline-flex h-8 items-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-3.5 sm:px-4 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t.searchSubmit}</span>
          </button>
        </form>

        <SearchDrawer
          open={drawerOpen}
          query={searchInput}
          loading={drawerLoading}
          results={drawerResults}
          onQueryChange={setSearchInput}
          onClose={() => setDrawerOpen(false)}
          onNavigate={onNavigate}
          onSubmitFullSearch={(q) => onNavigate(`/search?s=${encodeURIComponent(q)}`)}
          anchorRef={searchBoxRef}
        />

        <section
          ref={heroRef}
          aria-label={heroTitle}
          onPointerMove={(e) => {
            const rect = heroRef.current?.getBoundingClientRect();
            if (!rect || !rect.width || !rect.height) return;
            const nx = (e.clientX - rect.left) / rect.width - 0.5;
            const ny = (e.clientY - rect.top) / rect.height - 0.5;
            heroRawX.set(-nx * 14);
            heroRawY.set(-ny * 10);
          }}
          onPointerLeave={() => {
            heroRawX.set(0);
            heroRawY.set(0);
          }}
          className="group/hero relative flex min-h-[144px] items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[#171615] shadow-[0_18px_40px_-16px_rgba(23,22,21,0.48)] sm:min-h-[186px]"
        >
          <motion.img
            src={heroBannerSrc}
            alt={heroTitle}
            decoding="async"
            fetchPriority="high"
            referrerPolicy="no-referrer"
            style={{ x: heroImgX, y: heroImgY, scale: 1.07 }}
            className="absolute inset-0 h-full w-full object-cover object-center will-change-transform"
          />
          <HeroStarlightDrift />

          <div className="relative z-10 p-5 text-[#faf6ee] sm:p-7">
            <h1 className="text-xl font-bold leading-snug tracking-tight text-white sm:text-3xl">
              {heroTitle}
            </h1>
            <p className="mt-1.5 min-h-[1.5em] font-mono text-xs text-[#f58665] sm:mt-2 sm:text-sm">
              <TypewriterMotto lines={mottoLines} />
            </p>
          </div>
        </section>

        {loading && !data && (
          <div className="py-10 text-center text-xs text-[var(--ink-subtle)]">{t.loading}</div>
        )}

        {error && !data && (
          <div className="rounded-lg border border-red-400/30 bg-red-500/10 p-5 text-xs text-red-500">
            {error}
          </div>
        )}

        {(data || !loading) && !error && (
          <div className="space-y-8">
            {/* 1. Articles Section — Unboxed Floating Header */}
            <section hidden={!leadArticle} className="space-y-4" aria-labelledby="home-articles-heading">
              <div className="flex items-center justify-between">
                <h2
                  id="home-articles-heading"
                  className="canvas-heading text-lg font-bold tracking-tight text-[var(--ink)]"
                >
                  {t.recentFilesHeading}
                </h2>
                <a
                  href="/articles"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/articles');
                  }}
                  className="canvas-heading-action inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  <span>{t.viewAllFolder}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {leadArticle && (
                  <LeadArticleCard article={leadArticle} onNavigate={onNavigate} />
                )}
                {secondaryArticles.map((item) => (
                  <ArticleCard key={item.id} article={item} onNavigate={onNavigate} />
                ))}
              </div>
            </section>

            {/* 2. Projects Section — Unboxed Floating Header */}
            <section hidden={!projects.length} className="space-y-4" aria-labelledby="home-projects-heading">
              <div className="flex items-center justify-between">
                <h2
                  id="home-projects-heading"
                  className="canvas-heading text-lg font-bold tracking-tight text-[var(--ink)]"
                >
                  {t.projectsShortcut}
                </h2>
                <a
                  href="/projects"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/projects');
                  }}
                  className="canvas-heading-action inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  <span>{t.viewAllFolder}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {projects.map((prj) => (
                  <ProjectCard key={prj.id} project={prj} onNavigate={onNavigate} />
                ))}
              </div>
            </section>

            {/* 3. Friends Section — Unboxed Floating Header */}
            {friendsList.length > 0 && (
              <section className="space-y-4" aria-labelledby="home-friends-heading">
                <div className="flex items-center justify-between">
                  <h2
                    id="home-friends-heading"
                    className="canvas-heading text-lg font-bold tracking-tight text-[var(--ink)]"
                  >
                    {t.friendsTitle}
                  </h2>
                  <a
                    href="/friends"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/friends');
                    }}
                    className="canvas-heading-action inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                  >
                    <span>{t.viewAllFolder}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {friendsList.map((friend) => (
                    <FriendCard key={friend.id} friend={friend} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
