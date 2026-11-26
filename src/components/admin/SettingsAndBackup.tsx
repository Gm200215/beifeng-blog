import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  FileText,
  FolderGit2,
  Heart,
  ImagePlus,
  Info,
  LayoutTemplate,
  Link2,
  Mail,
  MessageSquare,
  Palette,
  RotateCcw,
  Sparkles,
  Tv,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import {
  ANIME_ARTICLE_DESK,
  ANIME_CREATOR_AVATAR,
  ANIME_HERO_BANNER,
  ANIME_STORYBOARD_ART,
  ANIME_TOOLS_STUDIO,
  resolveAvatarUrl,
  resolveHeroBannerUrl,
} from '../../lib/animeAssets';
import {
  DEFAULT_SITE_APPEARANCE,
  normalizeAppearanceSettings,
  resolvePanelSurfaceAlpha,
  type SiteAppearanceConfig,
} from '../../lib/contentUtils';
import { HomeDisplayEditor, type HomeDisplayChoices } from './HomeDisplayEditor';
import { BeifengLogo } from '../BeifengLogo';
import { MarkdownBody } from '../MarkdownBody';
import { useWorkspace } from '../../lib/workspaceContext';
import type { DatabaseState, MediaItem, SiteSettings } from '../../lib/types';

const inputCls =
  'h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none transition-colors';

function FieldRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[88px_1fr] sm:gap-3">
      <label className="text-xs font-medium text-[var(--ink-muted)]">{label}</label>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ImageAssetField({
  label,
  value,
  fallbackPreview,
  placeholder,
  onChange,
  onUploaded,
  aspect = 'square',
}: {
  label: string;
  value: string;
  fallbackPreview?: string;
  placeholder?: string;
  media?: MediaItem[];
  onChange: (url: string) => void;
  onUploaded?: (item?: MediaItem) => void;
  aspect?: 'square' | 'wide';
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr('');
    setUploading(true);
    try {
      const res = await api.uploadMediaFile(file);
      onChange(res.item.url);
      onUploaded?.(res.item);
    } catch (err) {
      setUploadErr((err as Error).message || '上传失败');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const previewUrl =
    value?.trim() && value.trim() !== '/covers/anime-hero-night.jpg'
      ? value.trim()
      : fallbackPreview || '';

  return (
    <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[88px_1fr] sm:gap-3">
      <span className="text-xs font-medium text-[var(--ink-muted)]">{label}</span>
      <div className="flex flex-wrap items-center gap-2.5">
        {previewUrl && (
          <div
            className={`shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] ${
              aspect === 'wide' ? 'h-9 w-16' : 'h-9 w-9'
            }`}
          >
            <img src={previewUrl} alt={label} className="h-full w-full object-cover" />
          </div>
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder || '图片地址或直接上传'}
          className="h-9 min-w-[140px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
        />
        <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] shrink-0">
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{uploading ? '上传中' : '上传图片'}</span>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
          >
            默认
          </button>
        )}
        {uploadErr && <span className="w-full text-[11px] text-red-500">{uploadErr}</span>}
      </div>
    </div>
  );
}

type UiSubTab = 'home' | 'appearance' | 'articles' | 'projects' | 'friends' | 'about' | 'chrome';

const UI_SUB_TABS: Array<{
  id: UiSubTab;
  label: string;
  icon: typeof UserRound;
}> = [
  { id: 'home', label: '首页', icon: UserRound },
  { id: 'appearance', label: '自定义背景', icon: Palette },
  { id: 'articles', label: '文章', icon: FileText },
  { id: 'projects', label: '项目', icon: FolderGit2 },
  { id: 'friends', label: '友链', icon: Link2 },
  { id: 'about', label: '关于', icon: Info },
  { id: 'chrome', label: '页眉页脚', icon: LayoutTemplate },
];

const BACKGROUND_PRESETS = [
  { label: '星空工作室', url: ANIME_HERO_BANNER },
  { label: '夜灯创作桌', url: ANIME_ARTICLE_DESK },
  { label: '分镜手稿页', url: ANIME_STORYBOARD_ART },
  { label: '工具制作台', url: ANIME_TOOLS_STUDIO },
];

export function SettingsManager({
  settings,
  homeChoices,
  media = [],
  isAdmin,
  onRefreshMedia,
  onMediaUploaded,
  onAppearancePreviewChange,
  onSaved,
}: {
  settings: SiteSettings;
  homeChoices: HomeDisplayChoices;
  media?: MediaItem[];
  isAdmin: boolean;
  onRefreshMedia?: () => void;
  onMediaUploaded?: (item: MediaItem) => void;
  onAppearancePreviewChange?: (next: SiteAppearanceConfig | null) => void;
  onSaved: (next: SiteSettings) => void;
}) {
  const { theme } = useWorkspace();
  const [draft, setDraft] = useState<SiteSettings>(() => structuredClone(settings));
  const lastSettingsSigRef = useRef<string>(JSON.stringify(settings));
  const onPreviewRef = useRef(onAppearancePreviewChange);
  onPreviewRef.current = onAppearancePreviewChange;
  const [activeSubTab, setActiveSubTab] = useState<UiSubTab>('home');
  const [saving, setSaving] = useState(false);
  const [bgUploading, setBgUploading] = useState(false);
  const [bgUploadPct, setBgUploadPct] = useState(0);
  const [bgLocalPreviewUrl, setBgLocalPreviewUrl] = useState('');
  const [bgUploadErr, setBgUploadErr] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const nextSig = JSON.stringify(settings);
    if (nextSig !== lastSettingsSigRef.current) {
      lastSettingsSigRef.current = nextSig;
      setDraft(structuredClone(settings));
    }
  }, [settings]);

  useEffect(() => {
    return () => {
      onPreviewRef.current?.(null);
      if (bgLocalPreviewUrl) {
        URL.revokeObjectURL(bgLocalPreviewUrl);
      }
    };
  }, [bgLocalPreviewUrl]);

  if (!isAdmin) {
    return (
      <div className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-6 text-sm text-[var(--ink-muted)]">
        仅管理员可修改 UI 配置。
      </div>
    );
  }

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const payload: SiteSettings = {
        ...draft,
        appearance: normalizeAppearanceSettings(draft.appearance),
      };
      const res = await api.updateSettings(payload);
      lastSettingsSigRef.current = JSON.stringify(res.settings);
      setDraft(structuredClone(res.settings));
      onAppearancePreviewChange?.(null);
      onSaved(res.settings);
      setMessage('已保存');
      setTimeout(() => setMessage(''), 2500);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const currentAppearance = normalizeAppearanceSettings(draft.appearance);
  const updateAppearance = (patch: Partial<SiteAppearanceConfig>) => {
    setDraft((prev) => {
      const nextAppearance = normalizeAppearanceSettings({
        ...normalizeAppearanceSettings(prev.appearance),
        ...patch,
      });
      queueMicrotask(() => onPreviewRef.current?.(nextAppearance));
      return {
        ...prev,
        appearance: nextAppearance,
      };
    });
  };

  const handleBackgroundFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBgUploadErr('');
    setBgUploading(true);
    setBgUploadPct(0);

    const previewBlobUrl = URL.createObjectURL(file);
    setBgLocalPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return previewBlobUrl;
    });

    try {
      const res = await api.uploadMediaFile(file, {
        onProgress: (pct) => setBgUploadPct(pct),
      });
      updateAppearance({ backgroundUrl: res.item.url });
      if (onMediaUploaded) {
        onMediaUploaded(res.item);
      } else {
        onRefreshMedia?.();
      }
      // Keep local blob preview visible until remote URL finishes decoding to prevent flash
      const preload = new Image();
      preload.onload = preload.onerror = () => {
        setBgLocalPreviewUrl((prev) => {
          if (prev === previewBlobUrl) {
            URL.revokeObjectURL(prev);
            return '';
          }
          return prev;
        });
      };
      preload.src = res.item.url;
    } catch (err) {
      setBgLocalPreviewUrl((prev) => {
        if (prev === previewBlobUrl) {
          URL.revokeObjectURL(prev);
          return '';
        }
        return prev;
      });
      setBgUploadErr((err as Error).message || '上传失败');
    } finally {
      setBgUploading(false);
      setBgUploadPct(0);
      e.target.value = '';
    }
  };

  const previewAvatar = resolveAvatarUrl(draft.basic.creatorAvatarUrl);
  const previewBanner = resolveHeroBannerUrl(draft.basic.heroBannerUrl);
  const previewQr = draft.contact.qrImageUrl?.trim() || '/covers/contact-qr.svg';
  const stageBackdropUrl = bgLocalPreviewUrl || currentAppearance.backgroundUrl || ANIME_HERO_BANNER;
  const stageBackdropOpacity = bgLocalPreviewUrl || currentAppearance.backgroundUrl
    ? currentAppearance.backgroundOpacity / 100
    : (currentAppearance.backgroundOpacity / 100) * 0.55;
  const studioGlassAlpha = resolvePanelSurfaceAlpha(currentAppearance.panelOpacity, true);
  const isLightTheme = theme === 'light';
  const useLightInkOnStudio = isLightTheme && studioGlassAlpha >= 0.42;
  const blurPct = Math.round((currentAppearance.panelBlurPx / 24) * 100);
  const sliderTrack = (pct: number) =>
    useLightInkOnStudio
      ? `linear-gradient(to right, rgba(232,90,52,0.88) 0%, rgba(232,90,52,0.88) ${pct}%, rgba(23,22,21,0.16) ${pct}%, rgba(23,22,21,0.16) 100%)`
      : `linear-gradient(to right, rgba(244,238,230,0.92) 0%, rgba(244,238,230,0.92) ${pct}%, rgba(15,23,42,0.52) ${pct}%, rgba(15,23,42,0.52) 100%)`;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {/* Top Sub-Navigation Bar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1">
          {UI_SUB_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeSubTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSubTab(item.id)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          {message && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              <span>{message}</span>
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="btn-3d-accent inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{saving ? '保存中...' : '保存配置'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-500">
          {error}
        </div>
      )}

      {/* 1.5 自定义背景 (Full-Site Custom Background + Frosted Glass & Motion Studio) */}
      {activeSubTab === 'appearance' && (
        <div className="space-y-4">
          {/* Live Frosted Glass Studio Stage */}
          <div
            className={`relative overflow-hidden rounded-lg border border-[var(--border)] p-4 sm:p-6 transition-colors duration-200 ${
              isLightTheme
                ? 'bg-[#efe7d8] shadow-[0_20px_48px_-24px_rgba(23,22,21,0.18)]'
                : 'bg-[#141210] shadow-[0_20px_48px_-22px_rgba(0,0,0,0.45)]'
            }`}
          >
            <img
              src={stageBackdropUrl}
              alt="全站背景预览"
              style={{
                opacity: stageBackdropOpacity,
                filter: isLightTheme
                  ? 'brightness(1.03) contrast(1.01) saturate(1.04)'
                  : 'brightness(0.76) contrast(1.06) saturate(0.94)',
              }}
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-[opacity,filter] duration-200"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 transition-colors duration-200"
              style={{
                background: isLightTheme
                  ? 'radial-gradient(circle at 50% 20%, rgba(250,246,238,0.12), rgba(250,246,238,0.42))'
                  : 'radial-gradient(circle at 50% 20%, rgba(19,17,15,0.22), rgba(14,12,10,0.56))',
              }}
            />

            <div className="relative z-10 space-y-4">
              {/* Primary Frosted Studio Control Panel */}
              <div
                data-testid="custom-bg-studio-card"
                style={
                  {
                    backgroundColor: isLightTheme
                      ? `rgba(255, 253, 249, ${studioGlassAlpha})`
                      : `rgba(24, 21, 19, ${studioGlassAlpha})`,
                    backdropFilter: `blur(${currentAppearance.panelBlurPx}px)`,
                    WebkitBackdropFilter: `blur(${currentAppearance.panelBlurPx}px)`,
                    borderColor: isLightTheme
                      ? 'rgba(23, 22, 21, 0.14)'
                      : 'rgba(255, 255, 255, 0.16)',
                  } as CSSProperties
                }
                className="rounded-lg border p-5 sm:p-6 shadow-[0_20px_50px_-18px_rgba(0,0,0,0.32)] transition-colors duration-150"
              >
                {/* Header Row */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h3
                        className={`text-base sm:text-[17px] font-bold tracking-tight ${
                          useLightInkOnStudio
                            ? 'text-[#171615]'
                            : 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                        }`}
                      >
                        自定义背景
                      </h3>
                      {!currentAppearance.backgroundUrl && (
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            useLightInkOnStudio
                              ? 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[#58514b]'
                              : 'border-white/20 bg-black/35 text-slate-200'
                          }`}
                        >
                          示例预览 · 未开启全站背景
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-xs ${
                        useLightInkOnStudio
                          ? 'text-[#58514b]'
                          : 'text-slate-200/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                      }`}
                    >
                      支持 JPG / PNG / WebP / GIF / AVIF · 不限大小与像素
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label
                      className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        useLightInkOnStudio
                          ? 'border-[var(--border-strong)] bg-white/85 text-[#171615] hover:bg-white'
                          : 'border-white/15 bg-black/55 text-white hover:bg-black/75'
                      }`}
                    >
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {bgUploading
                          ? bgUploadPct > 0
                            ? `上传中 ${bgUploadPct}%`
                            : '上传中...'
                          : '更换图片'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleBackgroundFileUpload}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (bgLocalPreviewUrl) {
                          URL.revokeObjectURL(bgLocalPreviewUrl);
                          setBgLocalPreviewUrl('');
                        }
                        updateAppearance({ backgroundUrl: '' });
                      }}
                      aria-label="清除自定义背景"
                      title="清除自定义背景"
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-md border transition-colors cursor-pointer shrink-0 ${
                        useLightInkOnStudio
                          ? 'border-[var(--border-strong)] bg-white/85 text-[#58514b] hover:border-red-400/60 hover:bg-red-500 hover:text-white'
                          : 'border-white/15 bg-black/55 text-white hover:border-red-400/60 hover:bg-red-500/80'
                      }`}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {bgUploadErr && (
                  <p className="mt-2 text-xs font-medium text-red-400">{bgUploadErr}</p>
                )}

                {/* 3 Independent Sliders */}
                <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
                  {/* 背景显现 */}
                  <div className="space-y-2.5">
                    <div
                      className={`flex items-center justify-between text-xs font-medium ${
                        useLightInkOnStudio
                          ? 'text-[#171615]'
                          : 'text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                      }`}
                    >
                      <label htmlFor="slider-bg-opacity">背景显现</label>
                      <span
                        className={`font-mono tabular-nums ${
                          useLightInkOnStudio ? 'text-[#58514b]' : 'text-slate-100'
                        }`}
                      >
                        {currentAppearance.backgroundOpacity}%
                      </span>
                    </div>
                    <input
                      id="slider-bg-opacity"
                      aria-label="背景显现"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={currentAppearance.backgroundOpacity}
                      onChange={(e) =>
                        updateAppearance({ backgroundOpacity: Number(e.target.value) })
                      }
                      style={{ background: sliderTrack(currentAppearance.backgroundOpacity) }}
                      className="bg-studio-slider w-full"
                    />
                  </div>

                  {/* 面板透明 */}
                  <div className="space-y-2.5">
                    <div
                      className={`flex items-center justify-between text-xs font-medium ${
                        useLightInkOnStudio
                          ? 'text-[#171615]'
                          : 'text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                      }`}
                    >
                      <label htmlFor="slider-panel-opacity">面板透明</label>
                      <span
                        className={`font-mono tabular-nums ${
                          useLightInkOnStudio ? 'text-[#58514b]' : 'text-slate-100'
                        }`}
                      >
                        {currentAppearance.panelOpacity}%
                      </span>
                    </div>
                    <input
                      id="slider-panel-opacity"
                      aria-label="面板透明"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={currentAppearance.panelOpacity}
                      onChange={(e) =>
                        updateAppearance({ panelOpacity: Number(e.target.value) })
                      }
                      style={{ background: sliderTrack(currentAppearance.panelOpacity) }}
                      className="bg-studio-slider w-full"
                    />
                  </div>

                  {/* 毛玻璃 */}
                  <div className="space-y-2.5">
                    <div
                      className={`flex items-center justify-between text-xs font-medium ${
                        useLightInkOnStudio
                          ? 'text-[#171615]'
                          : 'text-white/95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                      }`}
                    >
                      <label htmlFor="slider-panel-blur">毛玻璃</label>
                      <span
                        className={`font-mono tabular-nums ${
                          useLightInkOnStudio ? 'text-[#58514b]' : 'text-slate-100'
                        }`}
                      >
                        {currentAppearance.panelBlurPx}px
                      </span>
                    </div>
                    <input
                      id="slider-panel-blur"
                      aria-label="毛玻璃"
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={currentAppearance.panelBlurPx}
                      onChange={(e) =>
                        updateAppearance({ panelBlurPx: Number(e.target.value) })
                      }
                      style={{ background: sliderTrack(blurPct) }}
                      className="bg-studio-slider w-full"
                    />
                  </div>
                </div>

                {/* Bottom Helper & Reset Row */}
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <p
                    className={`text-xs ${
                      useLightInkOnStudio
                        ? 'text-[#58514b]'
                        : 'text-slate-100/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)]'
                    }`}
                  >
                    100% 无面板底色，毛玻璃单独调节；切换右上角「深色 / 浅色」可实时切换背景明暗氛围。
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      updateAppearance({
                        backgroundOpacity: DEFAULT_SITE_APPEARANCE.backgroundOpacity,
                        panelOpacity: DEFAULT_SITE_APPEARANCE.panelOpacity,
                        panelBlurPx: DEFAULT_SITE_APPEARANCE.panelBlurPx,
                        motionEnhanced: DEFAULT_SITE_APPEARANCE.motionEnhanced,
                        clickParticlesEnabled: DEFAULT_SITE_APPEARANCE.clickParticlesEnabled,
                      })
                    }
                    className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-3.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      useLightInkOnStudio
                        ? 'border-[var(--border-strong)] bg-white/85 text-[#171615] hover:bg-white'
                        : 'border-white/25 bg-black/35 text-white hover:bg-black/55'
                    }`}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>恢复默认参数</span>
                  </button>
                </div>
              </div>

              {/* Live Blog Surface Preview Card over Current Background */}
              <div
                style={
                  {
                    backgroundColor: isLightTheme
                      ? `rgba(255, 253, 249, ${Math.max(studioGlassAlpha, 0.14)})`
                      : `rgba(31, 27, 24, ${Math.max(studioGlassAlpha, 0.24)})`,
                    backdropFilter: `blur(${currentAppearance.panelBlurPx}px)`,
                    WebkitBackdropFilter: `blur(${currentAppearance.panelBlurPx}px)`,
                    borderColor: isLightTheme
                      ? 'rgba(23, 22, 21, 0.14)'
                      : 'rgba(255, 255, 255, 0.18)',
                  } as CSSProperties
                }
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border px-5 py-3.5 shadow-sm"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div
                    className={`flex items-center gap-2 text-[11px] font-semibold ${
                      isLightTheme && studioGlassAlpha >= 0.45 ? 'text-[#cf4824]' : 'text-[#ffa488]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>全站文章 / 项目卡片 / 二级弹窗透明质感实时预览</span>
                  </div>
                  <p
                    className={`truncate text-xs font-medium ${
                      isLightTheme && studioGlassAlpha >= 0.45
                        ? 'text-[#171615]'
                        : 'text-white drop-shadow-xs'
                    }`}
                  >
                    保存后将全局应用至前台博客、后台工作台与所有二级弹窗/抽屉。
                  </p>
                </div>
                <span
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] whitespace-nowrap ${
                    isLightTheme && studioGlassAlpha >= 0.45
                      ? 'border-black/10 bg-black/5 text-[#58514b]'
                      : 'border-white/20 bg-black/35 text-slate-100'
                  }`}
                >
                  {isLightTheme ? '浅色' : '深色'} · 底色 {Math.round(studioGlassAlpha * 100)}% · 模糊{' '}
                  {currentAppearance.panelBlurPx}px
                </span>
              </div>
            </div>
          </div>

          {/* URL Input, Quick Anime Presets & Motion Toggle */}
          <div className="glass-panel rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-4">
            <label className="grid grid-cols-1 items-center gap-1.5 sm:grid-cols-[88px_1fr] sm:gap-3">
              <span className="text-xs font-medium text-[var(--ink-muted)]">站点默认主题</span>
              <select
                className={`${inputCls} max-w-44`}
                value={currentAppearance.defaultTheme}
                onChange={(e) => updateAppearance({ defaultTheme: e.target.value === 'dark' ? 'dark' : 'light' })}
              >
                <option value="light">浅色</option>
                <option value="dark">深色</option>
              </select>
            </label>
            <FieldRow label="图片地址 URL">
              <input
                type="text"
                value={currentAppearance.backgroundUrl}
                onChange={(e) => updateAppearance({ backgroundUrl: e.target.value })}
                placeholder="输入 https:// 图片链接、本地路径，或点击上方「更换图片」上传"
                className={`${inputCls} font-mono`}
              />
            </FieldRow>

            <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[88px_1fr] sm:gap-3">
              <span className="pt-1 text-xs font-medium text-[var(--ink-muted)]">快捷壁纸</span>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {BACKGROUND_PRESETS.map((preset) => {
                  const selected = currentAppearance.backgroundUrl === preset.url;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => updateAppearance({ backgroundUrl: preset.url })}
                      className={`group relative overflow-hidden rounded-md border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/25'
                          : 'border-[var(--border)] hover:border-[var(--accent)]/60'
                      }`}
                    >
                      <div className="aspect-[16/9] w-full overflow-hidden bg-[var(--bg-subtle)]">
                        <img
                          src={preset.url}
                          alt={preset.label}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink)]">
                        <span className="truncate">{preset.label}</span>
                        {selected && (
                          <Check className="h-3 w-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <FieldRow label="动态与立体">
              <label className="inline-flex items-center gap-2.5 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={currentAppearance.motionEnhanced}
                  onChange={(e) => updateAppearance({ motionEnhanced: e.target.checked })}
                  className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
                />
                <span>
                  启用全站 3D 卡片空间倾斜、斜向微光划过与多层次背景视差动态效果（含顶部二次元人物行走阅读进度条）
                </span>
              </label>
            </FieldRow>

            <FieldRow label="点击粒子">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs text-[var(--ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={currentAppearance.clickParticlesEnabled}
                    onChange={(e) =>
                      updateAppearance({ clickParticlesEnabled: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)]"
                  />
                  <span>
                    开启鼠标点击烟花粒子特效（点击页面时绽放克制零星微光火花，可实时预览并随时关闭）
                  </span>
                </label>
                <span
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
                    currentAppearance.clickParticlesEnabled
                      ? 'border-[var(--accent)]/30 bg-[var(--bg-active)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-subtle)]'
                  }`}
                >
                  {currentAppearance.clickParticlesEnabled ? '已开启' : '已关闭'}
                </span>
              </div>
            </FieldRow>
          </div>
        </div>
      )}

      {/* 1. 首页 (Home Card + Bilibili + QQ Modal + Hero Banner) */}
      {activeSubTab === 'home' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <HomeDisplayEditor
            choices={homeChoices}
            selection={draft.homeSelection}
            onChange={(section, ids) => setDraft(previous => ({
              ...previous,
              homeSelection: { ...previous.homeSelection, [section]: ids },
            }))}
          />
          {/* Left: Concise Aligned Form */}
          <div className="lg:col-span-7 space-y-4">
            {/* 个人卡片 */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
              <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
                个人卡片
              </div>
              <ImageAssetField
                label="卡片头像"
                value={draft.basic.creatorAvatarUrl || ''}
                fallbackPreview={ANIME_CREATOR_AVATAR}
                media={media}
                onUploaded={onRefreshMedia}
                onChange={(url) =>
                  setDraft({ ...draft, basic: { ...draft.basic, creatorAvatarUrl: url } })
                }
              />
              <FieldRow label="卡片昵称">
                <input
                  type="text"
                  value={draft.basic.creatorHandle || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, basic: { ...draft.basic, creatorHandle: e.target.value } })
                  }
                  placeholder="博客作者"
                  className={inputCls}
                />
              </FieldRow>
              <FieldRow label="UID 徽章">
                <input
                  type="text"
                  value={draft.basic.creatorUid || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, basic: { ...draft.basic, creatorUid: e.target.value } })
                  }
                  placeholder="UID 公开示例"
                  className={`${inputCls} font-mono`}
                />
              </FieldRow>
              <FieldRow label="营业状态">
                <input
                  type="text"
                  value={draft.basic.cardStatusText || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, basic: { ...draft.basic, cardStatusText: e.target.value } })
                  }
                  placeholder="北风小站 · 营业中"
                  className={inputCls}
                />
              </FieldRow>
              <FieldRow label="默认心情">
                <input
                  type="text"
                  value={draft.basic.creatorMood || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, basic: { ...draft.basic, creatorMood: e.target.value } })
                  }
                  placeholder="摸鱼看番中 🍡"
                  className={inputCls}
                />
              </FieldRow>
              <FieldRow label="个人签名">
                <input
                  type="text"
                  value={draft.basic.creatorBio || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, basic: { ...draft.basic, creatorBio: e.target.value } })
                  }
                  placeholder="恰似用星空煮酒，醉了满河星辰 ✨"
                  className={inputCls}
                />
              </FieldRow>
            </div>

            {/* B站小窝与QQ群入口 */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
              <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
                B站小窝 & QQ群弹窗
              </div>
              <FieldRow label="B站标题">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={draft.basic.bilibiliTitle || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, basic: { ...draft.basic, bilibiliTitle: e.target.value } })
                    }
                    placeholder="B站小窝"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={draft.basic.bilibiliSubtitle || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        basic: { ...draft.basic, bilibiliSubtitle: e.target.value },
                      })
                    }
                    placeholder="看点好玩视频 ✦"
                    className={inputCls}
                  />
                </div>
              </FieldRow>
              <FieldRow label="B站链接">
                <input
                  type="url"
                  value={draft.basic.bilibiliSpaceUrl || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      basic: { ...draft.basic, bilibiliSpaceUrl: e.target.value },
                    })
                  }
                  placeholder="https://www.bilibili.com/"
                  className={`${inputCls} font-mono`}
                />
              </FieldRow>
              <FieldRow label="QQ群按钮">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={draft.basic.qqCardTitle || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, basic: { ...draft.basic, qqCardTitle: e.target.value } })
                    }
                    placeholder="QQ群"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={draft.basic.qqCardSubtitle || ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        basic: { ...draft.basic, qqCardSubtitle: e.target.value },
                      })
                    }
                    placeholder="来群里摸鱼 ✨"
                    className={inputCls}
                  />
                </div>
              </FieldRow>
              <ImageAssetField
                label="群二维码"
                value={draft.contact.qrImageUrl || ''}
                fallbackPreview="/covers/contact-qr.svg"
                media={media}
                onUploaded={onRefreshMedia}
                onChange={(url) =>
                  setDraft({ ...draft, contact: { ...draft.contact, qrImageUrl: url } })
                }
              />
              <FieldRow label="弹窗标题">
                <input
                  type="text"
                  value={draft.contact.qqModalTitle || ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      contact: { ...draft.contact, qqModalTitle: e.target.value },
                    })
                  }
                  placeholder="交流与联系"
                  className={inputCls}
                />
              </FieldRow>
              <FieldRow label="QQ 群号">
                <input
                  type="text"
                  value={draft.contact.qqGroup}
                  onChange={(e) =>
                    setDraft({ ...draft, contact: { ...draft.contact, qqGroup: e.target.value } })
                  }
                  placeholder=""
                  className={`${inputCls} font-mono`}
                />
              </FieldRow>
              <FieldRow label="联系邮箱">
                <input
                  type="email"
                  value={draft.contact.email}
                  onChange={(e) =>
                    setDraft({ ...draft, contact: { ...draft.contact, email: e.target.value } })
                  }
                  placeholder="contact@example.com"
                  className={`${inputCls} font-mono`}
                />
              </FieldRow>
              <FieldRow label="加群备注">
                <input
                  type="text"
                  value={draft.contact.qqGroupNote}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      contact: { ...draft.contact, qqGroupNote: e.target.value },
                    })
                  }
                  placeholder="加群请备注来源与关注方向。"
                  className={inputCls}
                />
              </FieldRow>
            </div>

            {/* 首页横幅 */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 sm:p-5 space-y-3">
              <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
                首页横幅
              </div>
              <ImageAssetField
                label="横幅图片"
                value={draft.basic.heroBannerUrl || ''}
                fallbackPreview={ANIME_HERO_BANNER}
                aspect="wide"
                media={media}
                onUploaded={onRefreshMedia}
                onChange={(url) =>
                  setDraft({ ...draft, basic: { ...draft.basic, heroBannerUrl: url } })
                }
              />
              <FieldRow label="横幅标题">
                <input
                  type="text"
                  value={draft.basic.heroTitle || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, basic: { ...draft.basic, heroTitle: e.target.value } })
                  }
                  placeholder="恰似用星空煮酒，醉了满河星辰"
                  className={inputCls}
                />
              </FieldRow>
              <FieldRow label="横幅短句">
                <input
                  type="text"
                  value={draft.basic.heroIntro || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, basic: { ...draft.basic, heroIntro: e.target.value } })
                  }
                  placeholder="写点可爱的字，做点好玩的小东西 ✨"
                  className={inputCls}
                />
              </FieldRow>
            </div>
          </div>

          {/* Right: Live Preview */}
          <div className="lg:col-span-5 lg:sticky lg:top-4 space-y-4">
            <div className="flex items-center justify-between px-1 text-xs font-medium text-[var(--ink-subtle)]">
              <span>实时预览</span>
              <span className="font-mono text-[10px] text-[var(--accent)]">PREVIEW</span>
            </div>

            {/* Card Preview */}
            <div className="card-3d overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--bg-subtle)]/75 px-4 py-2">
                <span className="text-[11px] font-semibold text-[var(--accent)]">
                  {draft.basic.cardStatusText || '北风小站 · 营业中'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  <Heart className="h-3 w-3 text-[var(--accent)]" />
                  <span>24</span>
                </span>
              </div>
              <div className="p-4 space-y-3.5">
                <div className="flex items-center gap-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)]">
                    <img
                      src={previewAvatar}
                      alt={draft.basic.creatorHandle || '博客作者'}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-base font-bold text-[var(--ink)]">
                        {draft.basic.creatorHandle || '博客作者'}
                      </h3>
                      <span className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-muted)]">
                        {draft.basic.creatorMood || '摸鱼看番中 🍡'}
                      </span>
                    </div>
                    <p className="mt-1 inline-block rounded-md bg-[var(--bg-active)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent)]">
                      {draft.basic.creatorUid || 'UID 公开示例'}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-[var(--ink-muted)]">
                  {draft.basic.creatorBio || '恰似用星空煮酒，醉了满河星辰 ✨'}
                </p>
                <div className="grid grid-cols-2 gap-2 border-t border-dashed border-[var(--border)] pt-3">
                  <div className="flex items-center justify-between rounded-md border border-[#fb7299]/35 bg-[#fb7299]/[0.08] px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#fb7299] text-white">
                        <Tv className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--ink)]">
                          {draft.basic.bilibiliTitle || 'B站小窝'}
                        </p>
                        <p className="truncate text-[10px] text-[var(--ink-muted)]">
                          {draft.basic.bilibiliSubtitle || '看点好玩视频 ✦'}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[#e54d79]" />
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/90 px-3 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--accent)]">
                        <MessageSquare className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--ink)]">
                          {draft.basic.qqCardTitle || 'QQ群'}
                        </p>
                        <p className="truncate text-[10px] text-[var(--ink-subtle)]">
                          {draft.basic.qqCardSubtitle || '来群里摸鱼 ✨'}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                  </div>
                </div>
              </div>
            </div>

            {/* Banner Preview */}
            <div className="relative h-36 overflow-hidden rounded-lg border border-[var(--border)] bg-[#141210]">
              <img
                src={previewBanner}
                alt="横幅预览"
                className="h-full w-full object-cover opacity-80"
              />
              <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/35 to-transparent p-4">
                <h3 className="font-serif text-base font-bold text-white">
                  {draft.basic.heroTitle || '恰似用星空煮酒，醉了满河星辰'}
                </h3>
                <p className="mt-0.5 text-xs text-[#f3a68e]">
                  {draft.basic.heroIntro || '写点可爱的字，做点好玩的小东西 ✨'}
                </p>
              </div>
            </div>

            {/* QQ Modal Mini Preview */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 flex items-center gap-3.5">
              <img
                src={previewQr}
                alt="二维码预览"
                className="h-16 w-16 shrink-0 rounded-lg border border-[var(--border)] bg-white object-contain p-1"
              />
              <div className="min-w-0 flex-1 space-y-1 text-xs">
                <div className="font-bold text-[var(--ink)]">
                  {draft.contact.qqModalTitle || '交流与联系'}
                </div>
                <div className="flex items-center gap-2 font-mono text-[var(--accent)]">
                  <span>群号：{draft.contact.qqGroup || ''}</span>
                  <Copy className="h-3 w-3" />
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)] truncate">
                  <Mail className="h-3 w-3 text-[var(--accent)] shrink-0" />
                  <span className="font-mono truncate">{draft.contact.email}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. 文章 (Articles Page Header Config + Preview) */}
      {activeSubTab === 'articles' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3.5">
            <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
              文章页文案
            </div>
            <FieldRow label="页面标题">
              <input
                type="text"
                value={draft.basic.articlesTitle || ''}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, articlesTitle: e.target.value } })
                }
                placeholder="文章"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="副标题">
              <input
                type="text"
                value={draft.basic.articlesSubtitle || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basic: { ...draft.basic, articlesSubtitle: e.target.value },
                  })
                }
                placeholder="日常随笔、教程与工作流记录。"
                className={inputCls}
              />
            </FieldRow>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between px-1 text-xs font-medium text-[var(--ink-subtle)]">
              <span>实时预览</span>
              <span className="font-mono text-[10px] text-[var(--accent)]">PREVIEW</span>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3">
              <div className="flex items-end justify-between border-b border-[var(--border)] pb-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                    {draft.basic.articlesTitle || '文章'}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    {draft.basic.articlesSubtitle || '日常随笔、教程与工作流记录。'}
                  </p>
                </div>
                <span className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent)]">
                  共 4 篇
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['全部', '教程', 'AI工作流', '项目记录'].map((c, i) => (
                  <span
                    key={c}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      i === 0
                        ? 'bg-[var(--accent)] text-white'
                        : 'border border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                    }`}
                  >
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. 项目 (Projects Page Header and Preview) */}
      {activeSubTab === 'projects' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3.5">
            <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
              项目页配置
            </div>
            <FieldRow label="页面标题">
              <input
                type="text"
                value={draft.basic.projectsTitle || ''}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, projectsTitle: e.target.value } })
                }
                placeholder="项目与工具"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="副标题">
              <input
                type="text"
                value={draft.basic.projectsSubtitle || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basic: { ...draft.basic, projectsSubtitle: e.target.value },
                  })
                }
                placeholder="独立开发的小工具、开源项目与实验作品。"
                className={inputCls}
              />
            </FieldRow>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between px-1 text-xs font-medium text-[var(--ink-subtle)]">
              <span>实时预览</span>
              <span className="font-mono text-[10px] text-[var(--accent)]">PREVIEW</span>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-4">
              <div className="border-b border-[var(--border)] pb-3">
                <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                  {draft.basic.projectsTitle || '项目与工具'}
                </h3>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  {draft.basic.projectsSubtitle || '独立开发的小工具、开源项目与实验作品。'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. 友链 (Friends Page Header & Exchange Info + Preview) */}
      {activeSubTab === 'friends' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3.5">
            <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
              友链页文案
            </div>
            <FieldRow label="页面标题">
              <input
                type="text"
                value={draft.basic.friendsTitle || ''}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, friendsTitle: e.target.value } })
                }
                placeholder="友情链接"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="副标题">
              <input
                type="text"
                value={draft.basic.friendsSubtitle || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basic: { ...draft.basic, friendsSubtitle: e.target.value },
                  })
                }
                placeholder="一起在互联网角落发光发热的小伙伴们。"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="互换说明">
              <input
                type="text"
                value={draft.basic.friendsApplyNote || ''}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    basic: { ...draft.basic, friendsApplyNote: e.target.value },
                  })
                }
                placeholder="欢迎互换友链，复制下方本站信息后通过 QQ 群或邮件联系。"
                className={inputCls}
              />
            </FieldRow>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between px-1 text-xs font-medium text-[var(--ink-subtle)]">
              <span>实时预览</span>
              <span className="font-mono text-[10px] text-[var(--accent)]">PREVIEW</span>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-4">
              <div className="border-b border-[var(--border)] pb-3">
                <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                  {draft.basic.friendsTitle || '友情链接'}
                </h3>
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  {draft.basic.friendsSubtitle || '一起在互联网角落发光发热的小伙伴们。'}
                </p>
              </div>
              <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/60 p-3.5 space-y-1.5">
                <div className="text-xs font-bold text-[var(--ink)]">申请友链</div>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  {draft.basic.friendsApplyNote ||
                    '欢迎互换友链，复制下方本站信息后通过 QQ 群或邮件联系。'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. 关于 (About Page Title & Content + Live Preview) */}
      {activeSubTab === 'about' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3.5">
            <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
              关于页面
            </div>
            <FieldRow label="关于标题">
              <input
                type="text"
                value={draft.basic.aboutTitle || ''}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, aboutTitle: e.target.value } })
                }
                placeholder={`关于 · ${draft.basic.siteName || '北风博客'}`}
                className={inputCls}
              />
            </FieldRow>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--ink-muted)]">关于正文</label>
              <textarea
                rows={8}
                value={draft.basic.aboutContent}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, aboutContent: e.target.value } })
                }
                placeholder="输入关于页介绍内容..."
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-xs leading-relaxed text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between px-1 text-xs font-medium text-[var(--ink-subtle)]">
              <span>实时预览</span>
              <span className="font-mono text-[10px] text-[var(--accent)]">PREVIEW</span>
            </div>
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3">
              <h3 className="text-lg font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2.5">
                {draft.basic.aboutTitle || `关于 · ${draft.basic.siteName || '北风博客'}`}
              </h3>
              <div className="max-h-72 overflow-y-auto">
                <MarkdownBody content={draft.basic.aboutContent || '暂无介绍'} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. 页眉页脚 (Header & Footer Config + Live Preview) */}
      {activeSubTab === 'chrome' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <div className="lg:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3.5">
            <div className="text-xs font-bold text-[var(--ink)] border-b border-[var(--border)] pb-2">
              页眉与页脚
            </div>
            <FieldRow label="网站名称">
              <input
                type="text"
                value={draft.basic.siteName}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, siteName: e.target.value } })
                }
                placeholder="北风博客"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="英文名称">
              <input
                type="text"
                value={draft.basic.siteEnName || ''}
                onChange={(e) =>
                  setDraft({ ...draft, basic: { ...draft.basic, siteEnName: e.target.value } })
                }
                placeholder="BEIFENG BLOG"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="页脚版权">
              <input
                type="text"
                value={draft.footer.copyright || ''}
                onChange={(e) =>
                  setDraft({ ...draft, footer: { ...draft.footer, copyright: e.target.value } })
                }
                placeholder="© 北风博客"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="ICP备案号">
              <input
                type="text"
                aria-label="ICP备案号"
                value={draft.footer.beian || ''}
                onChange={(event) => setDraft({ ...draft, footer: { ...draft.footer, beian: event.target.value } })}
                placeholder="填写实际备案号，留空则隐藏"
                className={inputCls}
              />
            </FieldRow>
            <FieldRow label="页脚链接">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.footer.showAboutLink}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      footer: { ...draft.footer, showAboutLink: e.target.checked },
                    })
                  }
                />
                <span>显示「关于」入口</span>
              </label>
            </FieldRow>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between px-1 text-xs font-medium text-[var(--ink-subtle)]">
              <span>实时预览</span>
              <span className="font-mono text-[10px] text-[var(--accent)]">PREVIEW</span>
            </div>

            {/* Header Preview */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 space-y-2">
              <span className="text-[11px] text-[var(--ink-subtle)]">页眉预览</span>
              <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
                <BeifengLogo siteName={draft.basic.siteName || '北风博客'} size="sm" />
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--ink-muted)]">
                  <span className="text-[var(--accent)] font-semibold">首页</span>
                  <span>文章</span>
                  <span>项目</span>
                  <span>友链</span>
                </div>
              </div>
            </div>

            {/* Footer Preview */}
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 space-y-2">
              <span className="text-[11px] text-[var(--ink-subtle)]">页脚预览</span>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--ink-muted)]">
                  {draft.footer.copyright || '© 北风博客'}
                </span>
                <div className="flex flex-wrap items-center gap-2 text-[var(--ink-muted)]">
                  {draft.footer.beian?.trim() && <span className="whitespace-nowrap">{draft.footer.beian.trim()}</span>}
                  {draft.footer.showAboutLink && <span>关于</span>}
                  <span>B站</span>
                  <span>QQ群</span>
                  <span className="text-[var(--accent)]">后台配置</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}

export function BackupManager({
  isAdmin,
  onRestored,
}: {
  isAdmin: boolean;
  onRestored: () => void;
}) {
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  if (!isAdmin) return null;

  const handleRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setStatusMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { database?: DatabaseState } | DatabaseState;
      const dbPayload =
        'database' in parsed && parsed.database ? parsed.database : (parsed as DatabaseState);
      const res = await api.restoreBackup(dbPayload);
      setStatusMsg(
        `已恢复：文章 ${res.counts.articles} 篇、项目 ${res.counts.projects} 个`
      );
      e.target.value = '';
      onRestored();
    } catch (err) {
      setError((err as Error).message || '解析备份失败');
    }
  };

  return (
    <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-5 py-4">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold text-[var(--ink)]">数据备份与恢复</h3>
        <p className="text-xs text-[var(--ink-muted)]">导出或导入全站 JSON 快照</p>
        {statusMsg && <p className="text-xs font-medium text-[var(--accent)]">{statusMsg}</p>}
        {error && <p className="text-xs text-red-500">{error}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <a
          href="/api/admin/backup/export"
          download="beifeng-blog-backup.json"
          className="btn-3d-accent inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>导出备份</span>
        </a>
        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-hover)]">
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          <span>导入恢复</span>
          <input
            type="file"
            accept="application/json"
            onChange={handleRestoreFile}
            className="sr-only"
          />
        </label>
      </div>
    </div>
  );
}
