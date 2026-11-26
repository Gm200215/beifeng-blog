import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Bold,
  Check,
  Code2,
  Columns2,
  Edit3,
  Eye,
  Heading2,
  Heading3,
  ImagePlus,
  Link2,
  List,
  Minus,
  Pencil,
  Plus,
  Quote,
  RotateCcw,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { resolveCoverUrl } from '../../lib/animeAssets';
import { resolveFriendIconUrl } from '../../lib/contentUtils';
import { validateExternalUrl, validateVideoExternalUrl } from '../../lib/validation';
import { FriendIconAvatar } from '../Cards';
import { MarkdownBody } from '../MarkdownBody';
import type {
  ArticleItem,
  ContentStatus,
  FriendLinkItem,
  MediaItem,
  ProjectItem,
  ProjectStatus,
  ResourceItem,
  TutorialDifficulty,
  TutorialItem,
  TutorialStep,
  VideoItem,
  VideoPlatform,
  VideoPlayMode,
} from '../../lib/types';

const STATUS_LABELS: Record<ContentStatus, string> = {
  draft: '草稿',
  pending: '待审核',
  published: '已发布',
  trash: '回收站',
};

function CoverPicker({
  value,
  onChange,
  media,
  onUploaded,
  slugForPreview = '',
}: {
  value: string;
  onChange: (url: string) => void;
  media: MediaItem[];
  onUploaded?: () => void;
  slugForPreview?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr('');
    setUploading(true);
    try {
      const res = await api.uploadMediaFile(file);
      onChange(res.item.url);
      onUploaded?.();
    } catch (err) {
      setUploadErr((err as Error).message || '图片上传失败');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const resolvedPreview = value
    ? slugForPreview
      ? resolveCoverUrl(slugForPreview, value)
      : value
    : '';

  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/55 p-3">
      <div className="flex flex-wrap items-center gap-3">
        {resolvedPreview && (
          <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
            <img src={resolvedPreview} alt="封面预览" className="h-full w-full object-cover" />
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="/covers/... 或 https://..."
              aria-label="封面图片地址"
              className="h-8 min-w-[180px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
            <select
              value={value}
              onChange={(e) => {
                if (e.target.value) onChange(e.target.value);
              }}
              aria-label="从媒体库快速选择封面"
              className="h-8 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--ink)]"
            >
              <option value="">媒体库快速选用...</option>
              {media.map((m) => (
                <option key={m.id} value={m.url}>
                  {m.originalName}
                </option>
              ))}
            </select>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)]">
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{uploading ? '上传中...' : '上传本地图'}</span>
              <input type="file" accept="image/*" onChange={handleUpload} className="sr-only" />
            </label>
          </div>
          {uploadErr && <p className="text-[11px] text-red-500">{uploadErr}</p>}
        </div>
      </div>
    </div>
  );
}

type StudioViewMode = 'write' | 'split' | 'preview';

export function ArticlesManager({
  items,
  media,
  onRefresh,
  onNavigate,
}: {
  items: ArticleItem[];
  media: MediaItem[];
  onRefresh: () => void;
  onNavigate: (path: string) => void;
}) {
  const [editing, setEditing] = useState<Partial<ArticleItem> | null>(null);
  const [viewMode, setViewMode] = useState<StudioViewMode>('split');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline hyperlink / image insertion state inside the writing studio
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkHref, setLinkHref] = useState('https://');
  const [imgPopoverOpen, setImgPopoverOpen] = useState(false);
  const [imgAlt, setImgAlt] = useState('');
  const [imgUrl, setImgUrl] = useState('');
  const [uploadingInlineImg, setUploadingInlineImg] = useState(false);

  // Interactive Tag Chip input inside the article form
  const [newTagInput, setNewTagInput] = useState('');

  // Global Tag & Category Control Panel state
  const [showTagStudio, setShowTagStudio] = useState(false);
  const [renamingTag, setRenamingTag] = useState<string | null>(null);
  const [renameTagVal, setRenameTagVal] = useState('');
  const [renamingCat, setRenamingCat] = useState<string | null>(null);
  const [renameCatVal, setRenameCatVal] = useState('');
  const [tagActionMsg, setTagActionMsg] = useState('');

  // Compute all existing tags and categories with usage counts across articles
  const allTagsStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const art of items) {
      for (const t of art.tags || []) {
        const clean = t.trim();
        if (clean) map.set(clean, (map.get(clean) || 0) + 1);
      }
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [items]);

  const allCategoryStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const art of items) {
      const cat = (art.category || '').trim();
      if (cat) map.set(cat, (map.get(cat) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [items]);

  const openNew = () => {
    setError('');
    setNewTagInput('');
    setLinkPopoverOpen(false);
    setImgPopoverOpen(false);
    setEditing({
      title: '',
      slug: '',
      summary: '',
      content: '## 小节标题\n\n在这里开始写作，支持插入 [超链接文字](https://www.bilibili.com/) 或图片说明。',
      coverUrl: '/covers/editorial-architecture.svg',
      externalDocUrl: '',
      category: '教程',
      tags: ['教程'],
      status: 'draft',
      featured: false,
      displayOrder: 10,
    });
  };

  const insertIntoContent = (snippet: string, wrapBefore?: string, wrapAfter?: string) => {
    if (!editing) return;
    const current = editing.content || '';
    const el = contentRef.current;
    if (!el) {
      setEditing({ ...editing, content: current ? `${current}\n${snippet}` : snippet });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end);

    let replacement = snippet;
    if (wrapBefore !== undefined && wrapAfter !== undefined) {
      replacement = `${wrapBefore}${selected || snippet}${wrapAfter}`;
    }

    const nextContent = current.slice(0, start) + replacement + current.slice(end);
    setEditing({ ...editing, content: nextContent });
    window.requestAnimationFrame(() => {
      el.focus();
      const nextCursor = start + replacement.length;
      el.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleInsertLink = () => {
    const href = linkHref.trim();
    if (!href) return;
    const label = linkLabel.trim() || href;
    insertIntoContent(`[${label}](${href})`);
    setLinkLabel('');
    setLinkHref('https://');
    setLinkPopoverOpen(false);
  };

  const handleInsertImage = () => {
    const src = imgUrl.trim();
    if (!src) return;
    const alt = imgAlt.trim() || '配图说明';
    insertIntoContent(`\n![${alt}](${src})\n`);
    setImgAlt('');
    setImgUrl('');
    setImgPopoverOpen(false);
  };

  const handleUploadInlineImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingInlineImg(true);
    try {
      const res = await api.uploadMediaFile(file);
      setImgUrl(res.item.url);
      if (!imgAlt) setImgAlt(file.name.replace(/\.[^.]+$/, ''));
      onRefresh();
    } catch (err) {
      setError((err as Error).message || '上传图片失败');
    } finally {
      setUploadingInlineImg(false);
      e.target.value = '';
    }
  };

  const addTagToEditing = (raw: string) => {
    if (!editing) return;
    const clean = raw.trim().replace(/^#/, '');
    if (!clean) return;
    const existing = editing.tags || [];
    if (!existing.includes(clean)) {
      setEditing({ ...editing, tags: [...existing, clean] });
    }
    setNewTagInput('');
  };

  const removeTagFromEditing = (tagToRemove: string) => {
    if (!editing) return;
    setEditing({
      ...editing,
      tags: (editing.tags || []).filter((t) => t !== tagToRemove),
    });
  };

  const handleSave = async (e: FormEvent, overrideStatus?: ContentStatus) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title?.trim() || !editing.summary?.trim()) {
      setError('请填写文章标题和简介摘要');
      return;
    }
    let normalizedDocUrl: string | undefined;
    if (editing.externalDocUrl?.trim()) {
      const urlCheck = validateExternalUrl(editing.externalDocUrl);
      if (!urlCheck.valid) {
        setError(urlCheck.error || '飞书或外部文档链接无效（需以 http:// 或 https:// 开头）');
        return;
      }
      normalizedDocUrl = urlCheck.normalized;
    }
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...editing,
        externalDocUrl: normalizedDocUrl,
        status: overrideStatus ?? editing.status ?? 'draft',
      };
      if (editing.id) {
        await api.updateArticle(editing.id, payload);
      } else {
        await api.createArticle(payload);
      }
      setEditing(null);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink)]">
            文章图文编辑台 · 标签与卡片控制
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-subtle)]">
            支持富文本 Markdown、超链接与配图插入、分栏实时预览，以及全站文章标签/分类统一改名与清理。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowTagStudio((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
              showTagStudio
                ? 'border-[var(--accent)] bg-[var(--bg-active)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink)] hover:border-[var(--accent)]'
            }`}
          >
            <Tags className="h-3.5 w-3.5" aria-hidden="true" />
            <span>标签与分类管理 ({allTagsStats.length})</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="btn-3d-accent inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>新建文章</span>
          </button>
        </div>
      </div>

      {/* Global Tag & Category Control Studio */}
      {showTagStudio && (
        <section className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                全站文章标签与分类控制台
              </h3>
              <p className="text-xs text-[var(--ink-subtle)]">
                在此修改或删除标签/分类，将自动同步更新所有包含该标签的文章。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowTagStudio(false)}
              className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              收起
            </button>
          </div>

          {tagActionMsg && (
            <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--bg-active)] px-3 py-2 text-xs font-medium text-[var(--accent)]">
              {tagActionMsg}
            </div>
          )}

          {/* Tags Management */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-[var(--ink)]">
              已建立的文章标签（共 {allTagsStats.length} 个）
            </p>
            {allTagsStats.length === 0 ? (
              <p className="text-xs text-[var(--ink-subtle)]">暂无文章标签</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {allTagsStats.map(([tag, count]) => (
                  <div
                    key={tag}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs"
                  >
                    {renamingTag === tag ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={renameTagVal}
                          onChange={(e) => setRenameTagVal(e.target.value)}
                          className="h-6 w-24 rounded border border-[var(--accent)] bg-[var(--bg-card)] px-1.5 text-xs text-[var(--ink)] focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const next = renameTagVal.trim();
                            if (!next || next === tag) {
                              setRenamingTag(null);
                              return;
                            }
                            await api.renameArticleTag(tag, next);
                            setRenamingTag(null);
                            setTagActionMsg(`已将标签「#${tag}」修改为「#${next}」`);
                            onRefresh();
                          }}
                          className="rounded bg-[var(--accent)] p-1 text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                          title="确认修改"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingTag(null)}
                          className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                          title="取消"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="font-medium text-[var(--ink)]">#{tag}</span>
                        <span className="font-mono text-[10px] text-[var(--ink-subtle)]">
                          ({count})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingTag(tag);
                            setRenameTagVal(tag);
                          }}
                          aria-label={`修改标签 ${tag}`}
                          className="ml-1 text-[var(--ink-subtle)] hover:text-[var(--accent)] cursor-pointer"
                          title="重命名该标签"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteArticleTag(tag);
                            setTagActionMsg(`已从全部文章中移除标签「#${tag}」`);
                            onRefresh();
                          }}
                          aria-label={`删除标签 ${tag}`}
                          className="text-[var(--ink-subtle)] hover:text-red-500 cursor-pointer"
                          title="从所有文章中删除该标签"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Categories Management */}
          <div className="space-y-2 border-t border-dashed border-[var(--border)] pt-3">
            <p className="text-xs font-semibold text-[var(--ink)]">
              文章所属分类（共 {allCategoryStats.length} 个）
            </p>
            <div className="flex flex-wrap gap-2">
              {allCategoryStats.map(([cat, count]) => (
                <div
                  key={cat}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs"
                >
                  {renamingCat === cat ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={renameCatVal}
                        onChange={(e) => setRenameCatVal(e.target.value)}
                        className="h-6 w-24 rounded border border-[var(--accent)] bg-[var(--bg-card)] px-1.5 text-xs text-[var(--ink)] focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const next = renameCatVal.trim();
                          if (!next || next === cat) {
                            setRenamingCat(null);
                            return;
                          }
                          await api.renameArticleCategory(cat, next);
                          setRenamingCat(null);
                          setTagActionMsg(`已将分类「${cat}」修改为「${next}」`);
                          onRefresh();
                        }}
                        className="rounded bg-[var(--accent)] p-1 text-white cursor-pointer"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingCat(null)}
                        className="rounded p-1 text-[var(--ink-muted)] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="font-medium text-[var(--accent)]">{cat}</span>
                      <span className="font-mono text-[10px] text-[var(--ink-subtle)]">
                        ({count} 篇)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingCat(cat);
                          setRenameCatVal(cat);
                        }}
                        className="ml-1 text-[var(--ink-subtle)] hover:text-[var(--accent)] cursor-pointer"
                        title="修改分类名称"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Rich Graphic Writing Studio Modal/Panel */}
      {editing && (
        <form
          onSubmit={(e) => handleSave(e)}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3.5">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-[var(--bg-active)] px-2.5 py-1 font-mono text-xs font-semibold text-[var(--accent)]">
                图文编辑台
              </span>
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                {editing.id ? `编辑文章：${editing.title || '未命名'}` : '撰写新文章'}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              {/* Studio View Switcher */}
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('write')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    viewMode === 'write'
                      ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Edit3 className="h-3 w-3" aria-hidden="true" />
                  <span>纯写作</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    viewMode === 'split'
                      ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Columns2 className="h-3 w-3" aria-hidden="true" />
                  <span>分栏图文预览</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    viewMode === 'preview'
                      ? 'bg-[var(--bg-card)] text-[var(--accent)] shadow-xs'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Eye className="h-3 w-3" aria-hidden="true" />
                  <span>整页预览</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                关闭
              </button>
            </div>
          </div>

          {/* Title, Slug, Summary */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="art-title" className="block text-xs font-medium text-[var(--ink-muted)]">
                文章标题 *
              </label>
              <input
                id="art-title"
                type="text"
                placeholder="输入吸引人的文章标题..."
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="art-slug" className="block text-xs font-medium text-[var(--ink-muted)]">
                URL 别名（留空自动生成）
              </label>
              <input
                id="art-slug"
                type="text"
                placeholder="例如：anime-workflow"
                value={editing.slug || ''}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="art-summary" className="block text-xs font-medium text-[var(--ink-muted)]">
              文章简介 / 卡片摘要 *（展示在首页与文章列表卡片上）
            </label>
            <textarea
              id="art-summary"
              rows={2}
              placeholder="用一两句话概括文章核心内容..."
              value={editing.summary || ''}
              onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
            />
          </div>

          {/* Cover Picker with Upload & Live Preview */}
          <div>
            <span className="block text-xs font-medium text-[var(--ink-muted)]">
              文章封面图（支持上传本地图片、媒体库选择或输入 URL）
            </span>
            <div className="mt-1">
              <CoverPicker
                value={editing.coverUrl || ''}
                onChange={(url) => setEditing({ ...editing, coverUrl: url })}
                media={media}
                onUploaded={onRefresh}
                slugForPreview={editing.slug || ''}
              />
            </div>
          </div>

          {/* Formatting & Hyperlink/Image Studio Toolbar */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 py-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => insertIntoContent('## 二级小节标题\n')}
                  title="插入二级标题"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Heading2 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>H2</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertIntoContent('### 三级小节标题\n')}
                  title="插入三级标题"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Heading3 className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>H3</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertIntoContent('重点文字', '**', '**')}
                  title="加粗文字"
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Bold className="h-3.5 w-3.5" />
                  <span>加粗</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLinkPopoverOpen((v) => !v);
                    setImgPopoverOpen(false);
                  }}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    linkPopoverOpen
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--accent)]/45 bg-[var(--bg-card)] text-[var(--accent)] hover:bg-[var(--bg-active)]'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>插入超链接</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImgPopoverOpen((v) => !v);
                    setLinkPopoverOpen(false);
                  }}
                  className={`inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                    imgPopoverOpen
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink)] hover:border-[var(--accent)]'
                  }`}
                >
                  <ImagePlus className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>插入正文配图</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertIntoContent('- 列表要点一\n- 列表要点二\n')}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <List className="h-3.5 w-3.5" />
                  <span>列表</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertIntoContent('> 引用一段灵感或关键结论\n')}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Quote className="h-3.5 w-3.5" />
                  <span>引用</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertIntoContent('```ts\n// 代码示例\n```\n')}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>代码块</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertIntoContent('\n---\n')}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                  <span>分割线</span>
                </button>
              </div>
              <span className="text-[11px] text-[var(--ink-subtle)]">
                支持 `[链接文字](https://...)` 站内外跳转
              </span>
            </div>

            {/* Inline Hyperlink Inserter Bar */}
            {linkPopoverOpen && (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--accent)]/40 bg-[var(--bg-active)]/60 p-3 text-xs">
                <span className="font-semibold text-[var(--accent)]">插入超链接：</span>
                <input
                  type="text"
                  placeholder="显示文字（如：前往 24帧 官网 / 查看教程）"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  className="h-8 min-w-[180px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--ink)]"
                />
                <input
                  type="text"
                  placeholder="跳转地址 https://... 或站内路径 /projects/24zhen"
                  value={linkHref}
                  onChange={(e) => setLinkHref(e.target.value)}
                  className="h-8 min-w-[220px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 font-mono text-xs text-[var(--ink)]"
                />
                <button
                  type="button"
                  onClick={handleInsertLink}
                  className="h-8 rounded-lg bg-[var(--accent)] px-3 font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  插入正文
                </button>
                <button
                  type="button"
                  onClick={() => setLinkPopoverOpen(false)}
                  className="h-8 px-2 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  取消
                </button>
              </div>
            )}

            {/* Inline Image Inserter Bar */}
            {imgPopoverOpen && (
              <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-xs">
                <span className="font-semibold text-[var(--ink)]">插入正文配图：</span>
                <input
                  type="text"
                  placeholder="图片说明文字（可选）"
                  value={imgAlt}
                  onChange={(e) => setImgAlt(e.target.value)}
                  className="h-8 w-40 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--ink)]"
                />
                <input
                  type="text"
                  placeholder="图片地址 /covers/... 或 https://..."
                  value={imgUrl}
                  onChange={(e) => setImgUrl(e.target.value)}
                  className="h-8 min-w-[200px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 font-mono text-xs text-[var(--ink)]"
                />
                <select
                  value={imgUrl}
                  onChange={(e) => {
                    if (e.target.value) setImgUrl(e.target.value);
                  }}
                  className="h-8 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2 text-xs text-[var(--ink)]"
                >
                  <option value="">从媒体库选择...</option>
                  {media.map((m) => (
                    <option key={m.id} value={m.url}>
                      {m.originalName}
                    </option>
                  ))}
                </select>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--bg-card)] px-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--bg-active)]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{uploadingInlineImg ? '上传中...' : '上传图片'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadInlineImage}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleInsertImage}
                  className="h-8 rounded-lg bg-[var(--accent)] px-3 font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  插入配图
                </button>
              </div>
            )}

            {/* Editor & Live Graphic Preview Area */}
            <div
              className={
                viewMode === 'split'
                  ? 'grid grid-cols-1 gap-4 lg:grid-cols-2'
                  : 'grid grid-cols-1'
              }
            >
              {(viewMode === 'write' || viewMode === 'split') && (
                <div>
                  <label htmlFor="art-content" className="sr-only">
                    文章正文内容
                  </label>
                  <textarea
                    id="art-content"
                    ref={contentRef}
                    rows={14}
                    placeholder="在这里撰写文章正文，支持 [超链接文字](https://...) 与 ![图片说明](/covers/...)..."
                    value={editing.content || ''}
                    onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                    className="w-full rounded-b-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 font-mono text-xs leading-relaxed text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
                  />
                </div>
              )}

              {(viewMode === 'split' || viewMode === 'preview') && (
                <div className="max-h-[380px] overflow-y-auto rounded-b-md border border-[var(--border)] bg-[var(--bg-card)] p-4">
                  <div className="mb-3 flex items-center justify-between border-b border-dashed border-[var(--border)] pb-2 text-[11px] text-[var(--ink-subtle)]">
                    <span>实时图文排版预览（超链接可点击测试）</span>
                    <span className="font-mono text-[var(--accent)]">LIVE PREVIEW</span>
                  </div>
                  <MarkdownBody
                    content={editing.content || '（正文为空，左侧输入内容后实时渲染图文与超链接）'}
                    onNavigate={onNavigate}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Category & Interactive Tag Chips */}
          <div className="grid grid-cols-1 gap-4 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/40 p-4 sm:grid-cols-2">
            <div>
              <label htmlFor="art-cat" className="block text-xs font-medium text-[var(--ink)]">
                文章所属分类
              </label>
              <input
                id="art-cat"
                type="text"
                value={editing.category || ''}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                placeholder="如：教程 / AI工作流 / 随笔"
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs text-[var(--ink)]"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {['教程', 'AI工作流', '提示词工程', '项目记录', '建站记录', '随笔'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setEditing({ ...editing, category: preset })}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      editing.category === preset
                        ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                        : 'border border-[var(--border)] bg-[var(--bg-card)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[var(--ink)]">
                文章标签控制（点击标签 × 删除，或添加新标签）
              </span>
              <div className="mt-1 flex gap-2">
                <input
                  id="art-tags"
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTagToEditing(newTagInput);
                    }
                  }}
                  placeholder="输入新标签名称后回车或点添加..."
                  className="h-9 flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 text-xs text-[var(--ink)]"
                />
                <button
                  type="button"
                  onClick={() => addTagToEditing(newTagInput)}
                  className="h-9 rounded-lg border border-[var(--accent)] bg-[var(--bg-card)] px-3 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--bg-active)] cursor-pointer"
                >
                  + 添加标签
                </button>
              </div>

              {/* Active tags on this article */}
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {(editing.tags || []).map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-active)] px-2 py-0.5 text-xs font-medium text-[var(--accent)]"
                  >
                    <span>#{t}</span>
                    <button
                      type="button"
                      onClick={() => removeTagFromEditing(t)}
                      aria-label={`移除标签 ${t}`}
                      className="rounded-full p-0.5 hover:bg-[var(--accent)] hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>

              {/* Quick pick from existing tags */}
              {allTagsStats.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] text-[var(--ink-subtle)]">
                  <span>常用标签点选：</span>
                  {allTagsStats.slice(0, 8).map(([t]) => {
                    const active = (editing.tags || []).includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          active ? removeTagFromEditing(t) : addTagToEditing(t)
                        }
                        className={`rounded px-1.5 py-0.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--bg-card)] text-[var(--ink-muted)] hover:text-[var(--accent)]'
                        }`}
                      >
                        #{t}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="art-doc-url" className="block text-xs font-medium text-[var(--ink-muted)]">
                外部文档 / 飞书原文档超链接（可选）
              </label>
              <input
                id="art-doc-url"
                type="url"
                placeholder="https://xxx.feishu.cn/docx/..."
                value={editing.externalDocUrl || ''}
                onChange={(e) => setEditing({ ...editing, externalDocUrl: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="art-order" className="block text-xs font-medium text-[var(--ink-muted)]">
                显示排序（数字越小越靠前）
              </label>
              <input
                id="art-order"
                type="number"
                value={editing.displayOrder ?? 10}
                onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="art-status" className="block text-xs font-medium text-[var(--ink-muted)]">
                发布状态
              </label>
              <select
                id="art-status"
                value={editing.status || 'draft'}
                onChange={(e) =>
                  setEditing({ ...editing, status: e.target.value as ContentStatus })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs"
              >
                <option value="draft">草稿</option>
                <option value="pending">待审核</option>
                <option value="published">已发布</option>
                <option value="trash">回收站</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(editing.featured)}
              onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
            />
            <span>推荐展示在首页「精选文章」首屏位置</span>
          </label>

          {editing.revisions && editing.revisions.length > 0 && (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
              <p className="text-xs font-medium text-[var(--ink)]">
                历史版本快照（共 {editing.revisions.length} 条）
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {editing.revisions.slice(0, 4).map((rev) => (
                  <button
                    key={rev.id}
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        title: rev.title,
                        summary: rev.summary,
                        content: rev.content || editing.content,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>恢复 {rev.savedAt.slice(0, 10)} 版本</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, 'draft')}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              保存草稿
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, 'published')}
              className="btn-3d-accent h-9 rounded-lg bg-[var(--accent)] px-5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              立即发布文章
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-9 rounded-lg bg-[var(--ink)] px-4 text-xs font-medium text-white hover:bg-[var(--ink-muted)] cursor-pointer"
            >
              按所选状态保存
            </button>
          </div>
        </form>
      )}

      {/* Articles Table */}
      <div className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">文章标题与标签</th>
              <th className="px-4 py-3 font-medium">分类</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">排序</th>
              <th className="px-4 py-3 font-medium">首页推荐</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-[var(--ink)]">
                  <div>
                    <span>{item.title}</span>
                    {item.externalDocUrl && (
                      <span className="ml-2 text-[11px] font-normal text-[var(--accent)]">
                        · 外链文档
                      </span>
                    )}
                  </div>
                  {(item.tags || []).length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {item.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.2 text-[10px] font-normal text-[var(--ink-muted)]"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{item.category}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{STATUS_LABELS[item.status]}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)] tabular-nums">
                  {item.displayOrder}
                </td>
                <td className="px-4 py-3 text-xs">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.updateArticle(item.id, { featured: !item.featured });
                      onRefresh();
                    }}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      item.featured
                        ? 'bg-[var(--bg-active)] text-[var(--accent)] ring-1 ring-[var(--accent)]/30'
                        : 'bg-[var(--bg-subtle)] text-[var(--ink-subtle)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {item.featured ? '推荐中' : '设为推荐'}
                  </button>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/articles/${item.slug}?preview=1`)}
                      className="inline-flex items-center gap-1 text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>预览</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setNewTagInput('');
                        setEditing(item);
                      }}
                      className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      编辑图文
                    </button>
                    {item.status === 'published' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateArticle(item.id, { status: 'draft' });
                          onRefresh();
                        }}
                        className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        下架
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateArticle(item.id, { status: 'published' });
                          onRefresh();
                        }}
                        className="text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        发布
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteArticle(item.id, item.status === 'trash');
                        onRefresh();
                      }}
                      aria-label={`删除文章 ${item.title}`}
                      className="text-[var(--ink-subtle)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function VideosManager({
  items,
  media,
  onRefresh,
  onNavigate,
}: {
  items: VideoItem[];
  media: MediaItem[];
  onRefresh: () => void;
  onNavigate: (path: string) => void;
}) {
  const [editing, setEditing] = useState<Partial<VideoItem> | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setError('');
    setEditing({
      title: '',
      slug: '',
      summary: '',
      content: '',
      coverUrl: '/covers/video-timeline.svg',
      platform: 'bilibili',
      externalUrl: '',
      playMode: 'external_link',
      duration: '',
      category: '影像工作流',
      tags: ['B站'],
      status: 'draft',
      featured: false,
      displayOrder: 10,
    });
  };

  const handleSave = async (e: FormEvent, overrideStatus?: ContentStatus) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title?.trim() || !editing.summary?.trim()) {
      setError('请填写视频标题和简短介绍');
      return;
    }
    const platform = (editing.platform || 'bilibili') as VideoPlatform;
    const urlCheck = validateVideoExternalUrl(editing.externalUrl || '', platform);
    if (!urlCheck.valid) {
      setError(urlCheck.error || '视频外链无效');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...editing,
        externalUrl: urlCheck.normalized,
        status: overrideStatus ?? editing.status ?? 'draft',
      };
      if (editing.id) {
        await api.updateVideo(editing.id, payload);
      } else {
        await api.createVideo(payload);
      }
      setEditing(null);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[var(--ink)]">视频卡片管理（B站等外部链接）</h2>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>新增视频卡片</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={(e) => handleSave(e)}
          className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              {editing.id ? '编辑视频卡片' : '新增视频卡片'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              取消
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="vid-title" className="block text-xs font-medium text-[var(--ink-muted)]">
                视频标题 *
              </label>
              <input
                id="vid-title"
                type="text"
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="vid-platform" className="block text-xs font-medium text-[var(--ink-muted)]">
                视频平台
              </label>
              <select
                id="vid-platform"
                value={editing.platform || 'bilibili'}
                onChange={(e) =>
                  setEditing({ ...editing, platform: e.target.value as VideoPlatform })
                }
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm"
              >
                <option value="bilibili">B站（校验 bilibili.com / b23.tv）</option>
                <option value="youtube">YouTube</option>
                <option value="other">其他外部平台</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="vid-url" className="block text-xs font-medium text-[var(--ink-muted)]">
              外部视频链接 *
            </label>
            <input
              id="vid-url"
              type="text"
              value={editing.externalUrl || ''}
              onChange={(e) => setEditing({ ...editing, externalUrl: e.target.value })}
              placeholder="https://www.bilibili.com/video/BV..."
              className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs"
            />
          </div>

          <div>
            <label htmlFor="vid-summary" className="block text-xs font-medium text-[var(--ink-muted)]">
              简短介绍 *
            </label>
            <textarea
              id="vid-summary"
              rows={2}
              value={editing.summary || ''}
              onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-sm"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--ink-muted)]">16:9 视频封面图片</span>
            <div className="mt-1">
              <CoverPicker
                value={editing.coverUrl || ''}
                onChange={(url) => setEditing({ ...editing, coverUrl: url })}
                media={media}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="vid-cat" className="block text-xs font-medium text-[var(--ink-muted)]">
                所属分类
              </label>
              <input
                id="vid-cat"
                type="text"
                value={editing.category || ''}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="vid-mode" className="block text-xs font-medium text-[var(--ink-muted)]">
                点击行为
              </label>
              <select
                id="vid-mode"
                value={editing.playMode || 'external_link'}
                onChange={(e) =>
                  setEditing({ ...editing, playMode: e.target.value as VideoPlayMode })
                }
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs"
              >
                <option value="external_link">直接跳转原平台</option>
                <option value="detail_then_external">先看站内介绍页</option>
              </select>
            </div>
            <div>
              <label htmlFor="vid-duration" className="block text-xs font-medium text-[var(--ink-muted)]">
                时长（可选）
              </label>
              <input
                id="vid-duration"
                type="text"
                placeholder="08:24"
                value={editing.duration || ''}
                onChange={(e) => setEditing({ ...editing, duration: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="vid-order" className="block text-xs font-medium text-[var(--ink-muted)]">
                显示顺序
              </label>
              <input
                id="vid-order"
                type="number"
                value={editing.displayOrder ?? 10}
                onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={Boolean(editing.featured)}
              onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
            />
            <span>推荐展示在首页「最新视频」</span>
          </label>

          {error && (
            <p className="text-xs text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, 'draft')}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-hover)]"
            >
              保存草稿
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, 'published')}
              className="h-9 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              发布视频卡片
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">视频标题</th>
              <th className="px-4 py-3 font-medium">平台</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">排序</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-[var(--ink)]">{item.title}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                  {item.platform === 'bilibili' ? 'B站' : item.platform}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{STATUS_LABELS[item.status]}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)] tabular-nums">
                  {item.displayOrder}
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/videos/${item.slug}?preview=1`)}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    >
                      预览
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setEditing(item);
                      }}
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      编辑
                    </button>
                    {item.status === 'published' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateVideo(item.id, { status: 'draft' });
                          onRefresh();
                        }}
                        className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      >
                        下架
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateVideo(item.id, { status: 'published' });
                          onRefresh();
                        }}
                        className="text-[var(--accent)] hover:underline"
                      >
                        发布
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteVideo(item.id, item.status === 'trash');
                        onRefresh();
                      }}
                      aria-label={`删除视频 ${item.title}`}
                      className="text-[var(--ink-subtle)] hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function TutorialsManager({
  items,
  projects,
  videos,
  onRefresh,
  onNavigate,
}: {
  items: TutorialItem[];
  projects: ProjectItem[];
  videos: VideoItem[];
  onRefresh: () => void;
  onNavigate: (path: string) => void;
}) {
  const [editing, setEditing] = useState<Partial<TutorialItem> | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setError('');
    setEditing({
      title: '',
      slug: '',
      summary: '',
      content: '',
      steps: [{ title: '第一步：准备工作', detail: '' }],
      topic: '操作指南',
      difficulty: '入门',
      category: '内容管理',
      status: 'draft',
      featured: false,
      displayOrder: 10,
    });
  };

  const handleSave = async (e: FormEvent, overrideStatus?: ContentStatus) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.title?.trim() || !editing.summary?.trim()) {
      setError('请填写教程标题和摘要');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const payload = {
        ...editing,
        steps: (editing.steps || []).filter((s) => s.title.trim() || s.detail.trim()),
        status: overrideStatus ?? editing.status ?? 'draft',
      };
      if (editing.id) {
        await api.updateTutorial(editing.id, payload);
      } else {
        await api.createTutorial(payload);
      }
      setEditing(null);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[var(--ink)]">教程管理</h2>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>新建教程</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={(e) => handleSave(e)}
          className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              {editing.id ? '编辑教程' : '新增教程'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              取消
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tut-title" className="block text-xs font-medium text-[var(--ink-muted)]">
                教程标题 *
              </label>
              <input
                id="tut-title"
                type="text"
                value={editing.title || ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="tut-topic" className="block text-xs font-medium text-[var(--ink-muted)]">
                教程主题
              </label>
              <input
                id="tut-topic"
                type="text"
                value={editing.topic || ''}
                onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tut-summary" className="block text-xs font-medium text-[var(--ink-muted)]">
              教程简介 *
            </label>
            <textarea
              id="tut-summary"
              rows={2}
              value={editing.summary || ''}
              onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="tut-cat" className="block text-xs font-medium text-[var(--ink-muted)]">
                分类
              </label>
              <input
                id="tut-cat"
                type="text"
                value={editing.category || ''}
                onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs"
              />
            </div>
            <div>
              <label htmlFor="tut-diff" className="block text-xs font-medium text-[var(--ink-muted)]">
                难度
              </label>
              <select
                id="tut-diff"
                value={editing.difficulty || ''}
                onChange={(e) =>
                  setEditing({ ...editing, difficulty: e.target.value as TutorialDifficulty })
                }
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs"
              >
                <option value="">不标注</option>
                <option value="入门">入门</option>
                <option value="进阶">进阶</option>
                <option value="实战">实战</option>
              </select>
            </div>
            <div>
              <label htmlFor="tut-proj" className="block text-xs font-medium text-[var(--ink-muted)]">
                关联项目
              </label>
              <select
                id="tut-proj"
                value={editing.linkedProjectSlug || ''}
                onChange={(e) =>
                  setEditing({ ...editing, linkedProjectSlug: e.target.value || undefined })
                }
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs"
              >
                <option value="">无关联项目</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tut-vid" className="block text-xs font-medium text-[var(--ink-muted)]">
                关联视频
              </label>
              <select
                id="tut-vid"
                value={editing.linkedVideoSlug || ''}
                onChange={(e) =>
                  setEditing({ ...editing, linkedVideoSlug: e.target.value || undefined })
                }
                className="mt-1 h-9 w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-2.5 text-xs"
              >
                <option value="">无关联视频</option>
                {videos.map((v) => (
                  <option key={v.id} value={v.slug}>
                    {v.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 border-t border-[var(--border)] pt-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink)]">分步说明列表</span>
              <button
                type="button"
                onClick={() =>
                  setEditing({
                    ...editing,
                    steps: [
                      ...(editing.steps || []),
                      { title: `第 ${(editing.steps || []).length + 1} 步`, detail: '' },
                    ],
                  })
                }
                className="text-xs font-medium text-[var(--accent)] hover:underline"
              >
                + 增加步骤
              </button>
            </div>

            {(editing.steps || []).map((step, sIdx) => (
              <div
                key={sIdx}
                className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3"
              >
                <input
                  type="text"
                  value={step.title}
                  placeholder="步骤标题"
                  onChange={(e) => {
                    const next: TutorialStep[] = [...(editing.steps || [])];
                    next[sIdx] = { ...step, title: e.target.value };
                    setEditing({ ...editing, steps: next });
                  }}
                  className="h-8 w-full rounded border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs font-medium"
                />
                <textarea
                  rows={2}
                  value={step.detail}
                  placeholder="步骤操作说明..."
                  onChange={(e) => {
                    const next: TutorialStep[] = [...(editing.steps || [])];
                    next[sIdx] = { ...step, detail: e.target.value };
                    setEditing({ ...editing, steps: next });
                  }}
                  className="w-full rounded border border-[var(--border)] bg-[var(--bg-card)] p-2.5 text-xs"
                />
                <input
                  type="text"
                  value={step.code || ''}
                  placeholder="示例命令或代码片段（可选）"
                  onChange={(e) => {
                    const next: TutorialStep[] = [...(editing.steps || [])];
                    next[sIdx] = { ...step, code: e.target.value || undefined };
                    setEditing({ ...editing, steps: next });
                  }}
                  className="h-8 w-full rounded border border-[var(--border)] bg-[var(--bg-card)] px-2.5 font-mono text-xs"
                />
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={Boolean(editing.featured)}
              onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
            />
            <span>推荐展示在首页「推荐教程」</span>
          </label>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, 'draft')}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-hover)]"
            >
              保存草稿
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, 'published')}
              className="h-9 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              发布教程
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">教程名称</th>
              <th className="px-4 py-3 font-medium">分类</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-[var(--ink)]">{item.title}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{item.category}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{STATUS_LABELS[item.status]}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/tutorials/${item.slug}?preview=1`)}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    >
                      预览
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setEditing(item);
                      }}
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      编辑
                    </button>
                    {item.status === 'published' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateTutorial(item.id, { status: 'draft' });
                          onRefresh();
                        }}
                        className="text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      >
                        下架
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateTutorial(item.id, { status: 'published' });
                          onRefresh();
                        }}
                        className="text-[var(--accent)] hover:underline"
                      >
                        发布
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteTutorial(item.id, item.status === 'trash');
                        onRefresh();
                      }}
                      aria-label={`删除教程 ${item.title}`}
                      className="text-[var(--ink-subtle)] hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProjectsManager({
  items,
  media,
  onRefresh,
  onNavigate,
}: {
  items: ProjectItem[];
  media: MediaItem[];
  onRefresh: () => void;
  onNavigate: (path: string) => void;
}) {
  const [editing, setEditing] = useState<Partial<ProjectItem> | null>(null);
  const [error, setError] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkHref, setLinkHref] = useState('https://');
  const [showLinkInput, setShowLinkInput] = useState(false);

  const handleSave = async (e: FormEvent, status: ContentStatus) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name?.trim() || !editing.summary?.trim()) {
      setError('请填写项目名称和简介');
      return;
    }
    const urlCheck = validateExternalUrl(editing.officialUrl || '');
    if (!urlCheck.valid) {
      setError(urlCheck.error || '项目官网超链接无效（需以 http:// 或 https:// 开头）');
      return;
    }
    setError('');
    try {
      const payload = { ...editing, officialUrl: urlCheck.normalized, status };
      if (editing.id) {
        await api.updateProject(editing.id, payload);
      } else {
        await api.createProject(payload);
      }
      setEditing(null);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[var(--ink)]">项目与链接管理</h2>
          <p className="mt-0.5 text-xs text-[var(--ink-subtle)]">
            配置项目名称、官网跳转超链接、按钮文案、封面图、项目详情正文（支持内嵌超链接）与首页展示排序。
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setShowLinkInput(false);
            setEditing({
              name: '',
              slug: '',
              summary: '',
              content: '## 项目定位\n\n在这里介绍项目亮点，支持插入 [项目文档或演示超链接](https://example.com/)。',
              coverUrl: '/covers/project-24zhen.svg',
              projectStatus: '开源维护中',
              officialUrl: 'https://',
              buttonLabel: '访问项目官网',
              isShowcaseOnly: true,
              category: '',
              status: 'draft',
              featured: true,
              displayOrder: 10,
            });
          }}
          className="btn-3d-accent inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>新增项目</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={(e) => handleSave(e, editing.status || 'published')}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              {editing.id ? `编辑项目：${editing.name}` : '新增展示项目'}
            </h3>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              取消
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prj-name" className="block text-xs font-medium text-[var(--ink-muted)]">
                项目名称 *
              </label>
              <input
                id="prj-name"
                type="text"
                placeholder="例如：24帧 · 漫剧分镜工具"
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="prj-slug" className="block text-xs font-medium text-[var(--ink-muted)]">
                URL 别名（留空自动生成）
              </label>
              <input
                id="prj-slug"
                type="text"
                placeholder="例如：24zhen"
                value={editing.slug || ''}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prj-url" className="block text-xs font-medium text-[var(--ink-muted)]">
                项目官方跳转超链接 *（卡片与详情页主按钮跳转地址）
              </label>
              <input
                id="prj-url"
                type="url"
                placeholder="https://example.com/"
                value={editing.officialUrl || ''}
                onChange={(e) => setEditing({ ...editing, officialUrl: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="prj-btn" className="block text-xs font-medium text-[var(--ink-muted)]">
                跳转按钮显示文字
              </label>
              <input
                id="prj-btn"
                type="text"
                placeholder="如：访问 24帧 官网 / 立即体验"
                value={editing.buttonLabel || ''}
                onChange={(e) => setEditing({ ...editing, buttonLabel: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="prj-sum" className="block text-xs font-medium text-[var(--ink-muted)]">
              项目一句话简介 *（显示在首页与项目列表卡片）
            </label>
            <textarea
              id="prj-sum"
              rows={2}
              placeholder="简明扼要描述项目的核心用途..."
              value={editing.summary || ''}
              onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-sm"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="prj-content" className="block text-xs font-medium text-[var(--ink-muted)]">
                项目详情介绍正文（支持 Markdown 与 `[超链接文字](https://...)`）
              </label>
              <button
                type="button"
                onClick={() => setShowLinkInput((v) => !v)}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--accent)]/40 bg-[var(--bg-subtle)] px-2.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--bg-active)] cursor-pointer"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>插入超链接</span>
              </button>
            </div>

            {showLinkInput && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-[var(--accent)]/35 bg-[var(--bg-active)]/50 p-2.5 text-xs">
                <input
                  type="text"
                  placeholder="超链接文字（如：GitHub 仓库 / 在线演示）"
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  className="h-8 min-w-[160px] flex-1 rounded border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs"
                />
                <input
                  type="text"
                  placeholder="https://..."
                  value={linkHref}
                  onChange={(e) => setLinkHref(e.target.value)}
                  className="h-8 min-w-[200px] flex-1 rounded border border-[var(--border)] bg-[var(--bg-card)] px-2.5 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!linkHref.trim()) return;
                    const md = `[${linkLabel.trim() || linkHref.trim()}](${linkHref.trim()})`;
                    setEditing({
                      ...editing,
                      content: `${editing.content || ''}\n${md}`,
                    });
                    setLinkLabel('');
                    setLinkHref('https://');
                    setShowLinkInput(false);
                  }}
                  className="h-8 rounded bg-[var(--accent)] px-3 font-medium text-white cursor-pointer"
                >
                  插入到正文
                </button>
              </div>
            )}

            <textarea
              id="prj-content"
              rows={5}
              placeholder="项目详情正文（Markdown）"
              value={editing.content || ''}
              onChange={(e) => setEditing({ ...editing, content: e.target.value })}
              className="mt-1.5 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3 font-mono text-xs"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--ink-muted)]">
              项目封面图片（支持上传本地图片、媒体库选择或输入 URL）
            </span>
            <div className="mt-1">
              <CoverPicker
                value={editing.coverUrl || ''}
                onChange={(url) => setEditing({ ...editing, coverUrl: url })}
                media={media}
                onUploaded={onRefresh}
                slugForPreview={editing.slug || ''}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="prj-status" className="block text-xs font-medium text-[var(--ink-muted)]">
                项目维护状态标识
              </label>
              <select
                id="prj-status"
                value={editing.projectStatus || '开源维护中'}
                onChange={(e) =>
                  setEditing({ ...editing, projectStatus: e.target.value as ProjectStatus })
                }
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs"
              >
                <option value="开源维护中">开源维护中</option>
                <option value="持续更新">持续更新</option>
                <option value="已归档">已归档</option>
              </select>
            </div>
            <div>
              <label htmlFor="prj-order" className="block text-xs font-medium text-[var(--ink-muted)]">
                显示排序（数字越小越靠前）
              </label>
              <input
                id="prj-order"
                type="number"
                value={editing.displayOrder ?? 10}
                onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs tabular-nums"
              />
            </div>
            <div className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.featured)}
                  onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                />
                <span>推荐展示在首页「精选项目」</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.isShowcaseOnly)}
                  onChange={(e) => setEditing({ ...editing, isShowcaseOnly: e.target.checked })}
                />
                <span>仅展示介绍与官网入口（不托管安装包）</span>
              </label>
            </div>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={(e) => handleSave(e, 'draft')}
              className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 text-xs font-medium cursor-pointer"
            >
              存为草稿
            </button>
            <button
              type="button"
              onClick={(e) => handleSave(e, 'published')}
              className="btn-3d-accent h-9 rounded-lg bg-[var(--accent)] px-5 text-xs font-semibold text-white cursor-pointer"
            >
              保存并发布项目
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="h-9 px-3 text-xs text-[var(--ink-muted)] cursor-pointer"
            >
              取消
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">项目名称</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 font-medium">排序</th>
              <th className="px-4 py-3 font-medium">跳转超链接</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-[var(--ink)]">
                  <span>{item.name}</span>
                  {item.buttonLabel && (
                    <span className="ml-2 rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-normal text-[var(--ink-muted)]">
                      按钮：{item.buttonLabel}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                  {STATUS_LABELS[item.status]} · {item.projectStatus}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)] tabular-nums">
                  {item.displayOrder}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--accent)]">{item.officialUrl}</td>
                <td className="px-4 py-3 text-right text-xs">
                  <div className="inline-flex gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/projects/${item.slug}?preview=1`)}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      预览
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setEditing(item);
                      }}
                      className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      编辑与配置链接
                    </button>
                    {item.status === 'published' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateProject(item.id, { status: 'draft' });
                          onRefresh();
                        }}
                        className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        下架
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateProject(item.id, { status: 'published' });
                          onRefresh();
                        }}
                        className="text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        发布
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteProject(item.id, item.status === 'trash');
                        onRefresh();
                      }}
                      className="text-[var(--ink-subtle)] hover:text-red-600 cursor-pointer"
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ResourcesManager({
  items,
  onRefresh,
}: {
  items: ResourceItem[];
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState<Partial<ResourceItem> | null>(null);
  const [error, setError] = useState('');

  const handleSave = async (e: FormEvent, status: ContentStatus) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name?.trim() || !editing.summary?.trim()) {
      setError('请填写资源名称与简介');
      return;
    }
    const urlCheck = validateExternalUrl(editing.externalUrl || '');
    if (!urlCheck.valid) {
      setError(urlCheck.error || '外部链接无效');
      return;
    }
    setError('');
    try {
      const payload = { ...editing, externalUrl: urlCheck.normalized, status };
      if (editing.id) {
        await api.updateResource(editing.id, payload);
      } else {
        await api.createResource(payload);
      }
      setEditing(null);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-[var(--ink)]">工具与资源管理</h2>
        <button
          type="button"
          onClick={() => {
            setError('');
            setEditing({
              name: '',
              summary: '',
              category: '开发工具',
              externalUrl: 'https://',
              sourceLabel: '官方网站',
              buttonLabel: '前往访问',
              status: 'draft',
              featured: false,
              displayOrder: 10,
            });
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>新增工具资源</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={(e) => handleSave(e, editing.status || 'published')}
          className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-6 space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              type="text"
              placeholder="资源名称 *"
              value={editing.name || ''}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm"
            />
            <input
              type="text"
              placeholder="外部地址 https://..."
              value={editing.externalUrl || ''}
              onChange={(e) => setEditing({ ...editing, externalUrl: e.target.value })}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs"
            />
          </div>
          <textarea
            rows={2}
            placeholder="资源说明 *"
            value={editing.summary || ''}
            onChange={(e) => setEditing({ ...editing, summary: e.target.value })}
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-3 text-sm"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <input
              type="text"
              placeholder="分类（如：影像工具）"
              value={editing.category || ''}
              onChange={(e) => setEditing({ ...editing, category: e.target.value })}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs"
            />
            <input
              type="text"
              placeholder="来源标识（如：开源文档）"
              value={editing.sourceLabel || ''}
              onChange={(e) => setEditing({ ...editing, sourceLabel: e.target.value })}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs"
            />
            <input
              type="text"
              placeholder="按钮文字"
              value={editing.buttonLabel || ''}
              onChange={(e) => setEditing({ ...editing, buttonLabel: e.target.value })}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
            <input
              type="checkbox"
              checked={Boolean(editing.featured)}
              onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
            />
            <span>推荐展示在首页「常用工具与资源」</span>
          </label>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={(e) => handleSave(e, 'draft')}
              className="h-9 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-4 text-xs font-medium"
            >
              存为草稿
            </button>
            <button
              type="button"
              onClick={(e) => handleSave(e, 'published')}
              className="h-9 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-white"
            >
              发布资源
            </button>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="h-9 px-3 text-xs text-[var(--ink-muted)]"
            >
              取消
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">名称</th>
              <th className="px-4 py-3 font-medium">分类</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-[var(--ink)]">{item.name}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{item.category}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{STATUS_LABELS[item.status]}</td>
                <td className="px-4 py-3 text-right text-xs">
                  <div className="inline-flex gap-3">
                    <button
                      type="button"
                      onClick={() => setEditing(item)}
                      className="font-medium text-[var(--accent)] hover:underline"
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteResource(item.id, item.status === 'trash');
                        onRefresh();
                      }}
                      className="text-[var(--ink-subtle)] hover:text-red-600"
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FriendIconPicker({
  value,
  siteName,
  onChange,
  onUploaded,
}: {
  value: string;
  siteName?: string;
  onChange: (url: string) => void;
  onUploaded?: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState('');
  const resolvedValue = resolveFriendIconUrl(value);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadErr('');
    setUploading(true);
    try {
      const res = await api.uploadMediaFile(file);
      onChange(res.item.url);
      onUploaded?.();
    } catch (err) {
      setUploadErr((err as Error).message || '图标上传失败');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)]/55 p-3">
      <div className="flex items-center gap-3.5">
        <div className="relative shrink-0">
          <FriendIconAvatar
            avatarUrl={resolvedValue}
            name={siteName}
            sizeClass="h-14 w-14"
            textClass="text-lg"
          />
          <span className="pointer-events-none absolute -bottom-1 -right-1 rounded-md border border-[var(--border)] bg-[var(--bg-card)] px-1 py-0.2 font-mono text-[9px] font-semibold text-[var(--ink-muted)] shadow-2xs">
            1:1
          </span>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={resolvedValue}
              onChange={(e) => onChange(e.target.value)}
              placeholder="输入 1:1 图标链接 (https://...) 或上传本地图"
              aria-label="站点图标地址"
              className="h-8 min-w-[180px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-3 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
            <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)]">
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{uploading ? '上传中...' : '上传 1:1 图标'}</span>
              <input type="file" accept="image/*" onChange={handleUpload} className="sr-only" />
            </label>
            {resolvedValue && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="h-8 shrink-0 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-2.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                清除
              </button>
            )}
          </div>
          <p className="text-[11px] text-[var(--ink-subtle)]">
            按 1:1 正方形比例裁切展示；留空则自动显示站点首字图标
          </p>
          {uploadErr && <p className="text-[11px] text-red-500">{uploadErr}</p>}
        </div>
      </div>
    </div>
  );
}

export function FriendsManager({
  items,
  onRefresh,
}: {
  items: FriendLinkItem[];
  onRefresh: () => void;
}) {
  const [editing, setEditing] = useState<Partial<FriendLinkItem> | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent, status: ContentStatus) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.name?.trim() || !editing.description?.trim()) {
      setError('请填写名称与简介');
      return;
    }
    const urlCheck = validateExternalUrl(editing.url || '');
    if (!urlCheck.valid) {
      setError(urlCheck.error || '网址需以 http:// 或 https:// 开头');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const payload = { ...editing, url: urlCheck.normalized, status };
      if (editing.id) {
        await api.updateFriend(editing.id, payload);
      } else {
        await api.createFriend(payload);
      }
      setEditing(null);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-[var(--ink)]">友链列表</span>
          <span className="rounded-lg bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs text-[var(--ink-muted)]">
            {items.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setEditing({
              name: '',
              url: 'https://',
              avatarUrl: '',
              description: '',
              tag: '技术博客',
              status: 'published',
              displayOrder: 10,
            });
          }}
          className="btn-3d-accent inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>新增友链</span>
        </button>
      </div>

      {editing && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
          <form
            onSubmit={(e) => handleSave(e, editing.status || 'published')}
            className="glass-panel lg:col-span-7 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
              <span className="text-xs font-bold text-[var(--ink)]">
                {editing.id ? `编辑：${editing.name}` : '新增友链'}
              </span>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
              >
                关闭
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="fr-name" className="block text-xs font-medium text-[var(--ink-muted)]">
                  站点名称
                </label>
                <input
                  id="fr-name"
                  type="text"
                  placeholder="星辰绘社"
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label htmlFor="fr-url" className="block text-xs font-medium text-[var(--ink-muted)]">
                  跳转链接
                </label>
                <input
                  id="fr-url"
                  type="url"
                  placeholder="https://example.com"
                  value={editing.url || ''}
                  onChange={(e) => setEditing({ ...editing, url: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs text-[var(--ink)]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="fr-desc" className="block text-xs font-medium text-[var(--ink-muted)]">
                站点简介
              </label>
              <input
                id="fr-desc"
                type="text"
                placeholder="一句话介绍..."
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--ink)]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="fr-tag" className="block text-xs font-medium text-[var(--ink-muted)]">
                  分类标识
                </label>
                <input
                  id="fr-tag"
                  type="text"
                  placeholder="二次元 / 独立工具"
                  value={editing.tag || ''}
                  onChange={(e) => setEditing({ ...editing, tag: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--ink)]"
                />
              </div>
              <div>
                <label htmlFor="fr-order" className="block text-xs font-medium text-[var(--ink-muted)]">
                  排序权重
                </label>
                <input
                  id="fr-order"
                  type="number"
                  value={editing.displayOrder ?? 10}
                  onChange={(e) => setEditing({ ...editing, displayOrder: Number(e.target.value) })}
                  className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-xs tabular-nums text-[var(--ink)]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="block text-xs font-medium text-[var(--ink-muted)]">
                  站点图标（1:1 正方形）
                </span>
              </div>
              <div className="mt-1">
                <FriendIconPicker
                  value={editing.avatarUrl || ''}
                  siteName={editing.name}
                  onChange={(url) => setEditing({ ...editing, avatarUrl: url })}
                  onUploaded={onRefresh}
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-red-600" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={(e) => handleSave(e, 'published')}
                className="btn-3d-accent h-8 rounded-md bg-[var(--accent)] px-4 text-xs font-semibold text-white cursor-pointer"
              >
                保存发布
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={(e) => handleSave(e, 'draft')}
                className="h-8 rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 text-xs font-medium text-[var(--ink)] cursor-pointer"
              >
                存草稿
              </button>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="h-8 px-2.5 text-xs text-[var(--ink-muted)] cursor-pointer"
              >
                取消
              </button>
            </div>
          </form>

          {/* Right Live Preview */}
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between px-1 text-xs font-medium text-[var(--ink-subtle)]">
              <span>实时预览</span>
              <span className="font-mono text-[10px] text-[var(--accent)]">PREVIEW · 1:1 图标</span>
            </div>
            <div className="card-3d flex items-center gap-3.5 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4">
              <FriendIconAvatar
                avatarUrl={editing.avatarUrl}
                name={editing.name}
                sizeClass="h-12 w-12"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold text-[var(--ink)]">
                    {editing.name || '站点名称'}
                  </span>
                  {editing.tag && (
                    <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)]">
                      {editing.tag}
                    </span>
                  )}
                </div>
                <p className="mt-1 truncate text-xs text-[var(--ink-muted)]">
                  {editing.description || '站点一句话简介'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="glass-panel overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">站点</th>
              <th className="px-4 py-3 font-medium">分类</th>
              <th className="px-4 py-3 font-medium">链接</th>
              <th className="px-4 py-3 font-medium">状态</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <FriendIconAvatar
                      avatarUrl={item.avatarUrl}
                      name={item.name}
                      sizeClass="h-9 w-9"
                      textClass="text-xs"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--ink)]">{item.name}</div>
                      <div className="mt-0.5 text-xs text-[var(--ink-subtle)] line-clamp-1">
                        {item.description}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{item.tag}</td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--accent)]">{item.url}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                  {STATUS_LABELS[item.status]}
                </td>
                <td className="px-4 py-3 text-right text-xs">
                  <div className="inline-flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setEditing({
                          ...item,
                          avatarUrl: resolveFriendIconUrl(item.avatarUrl),
                        });
                      }}
                      className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      编辑
                    </button>
                    {item.status === 'published' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateFriend(item.id, { status: 'draft' });
                          onRefresh();
                        }}
                        className="text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        隐藏
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateFriend(item.id, { status: 'published' });
                          onRefresh();
                        }}
                        className="text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        发布
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteFriend(item.id, item.status === 'trash');
                        onRefresh();
                      }}
                      className="text-[var(--ink-subtle)] hover:text-red-600 cursor-pointer"
                    >
                      删除
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

