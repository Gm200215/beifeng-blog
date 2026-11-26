import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { api } from '../../lib/api';
import { CoverImage } from '../CoverImage';
import type { MediaItem, TaxonomyItem } from '../../lib/types';

export function MediaManager({
  media,
  onRefresh,
  onSelect,
}: {
  media: MediaItem[];
  onRefresh: () => void;
  onSelect?: (url: string) => void;
}) {
  const [altText, setAltText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      await api.uploadMediaFile(file, {
        alt: altText.trim() || file.name,
      });
      setAltText('');
      e.target.value = '';
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (item: MediaItem) => {
    setError('');
    try {
      await api.deleteMedia(item.id);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-5">
        <h2 className="text-base font-semibold text-[var(--ink)]">上传图片到媒体库</h2>
        <p className="mt-1 text-xs text-[var(--ink-subtle)]">
          支持 PNG、JPG、WebP、GIF 与安全 SVG（单张不超过 8MB），服务端校验文件签名后持久化保存。
        </p>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={altText}
            onChange={(e) => setAltText(e.target.value)}
            placeholder="图片替代文字（alt，可选）"
            aria-label="图片替代文字"
            className="h-9 flex-1 rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
          />
          <label className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-[5px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0">
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{uploading ? '上传中...' : '选择并上传图片'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
              onChange={handleFileChange}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        </div>

        {error && (
          <p className="mt-3 text-xs text-red-500" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {media.map((item) => (
          <div
            key={item.id}
            className="flex flex-col overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-card)]"
          >
            <CoverImage src={item.url} alt={item.alt || item.originalName} aspect="16/9" />
            <div className="flex flex-1 flex-col justify-between p-4">
              <div>
                <p className="truncate text-xs font-medium text-[var(--ink)]">
                  {item.originalName}
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--ink-subtle)]">
                  {item.url}
                </p>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-xs">
                {onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(item.url)}
                    className="font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    选用此图
                  </button>
                ) : (
                  <span className="text-[var(--ink-subtle)] tabular-nums">
                    {Math.max(1, Math.round(item.size / 1024))} KB
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(item)}
                  aria-label={`删除图片 ${item.originalName}`}
                  className="inline-flex items-center gap-1 text-[var(--ink-subtle)] hover:text-red-500 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>删除</span>
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TaxonomiesManager({
  taxonomies,
  onRefresh,
}: {
  taxonomies: TaxonomyItem[];
  onRefresh: () => void;
}) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [type, setType] = useState<'category' | 'tag'>('category');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('请输入分类或标签名称');
      return;
    }
    setError('');
    try {
      await api.createTaxonomy({ name: name.trim(), slug: slug.trim(), type, description });
      setName('');
      setSlug('');
      setDescription('');
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDelete = async (id: string) => {
    await api.deleteTaxonomy(id);
    onRefresh();
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleAdd}
        className="rounded-md border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-[var(--ink)]">新增分类或标签</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="名称（如：AI漫剧）"
            aria-label="分类或标签名称"
            className="h-9 rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
          />
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="别名（可选）"
            aria-label="别名"
            className="h-9 rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'category' | 'tag')}
            aria-label="类型"
            className="h-9 rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
          >
            <option value="category">分类</option>
            <option value="tag">标签</option>
          </select>
          <button
            type="submit"
            className="h-9 rounded-[5px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer"
          >
            添加归类
          </button>
        </div>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="简要说明（可选）"
          aria-label="说明"
          className="h-9 w-full rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--ink)] focus:border-[var(--accent)] focus:bg-[var(--bg-card)] focus:outline-none"
        />
        {error && <p className="text-xs text-red-500">{error}</p>}
      </form>

      <div className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-card)]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-xs text-[var(--ink-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">名称</th>
              <th className="px-4 py-3 font-medium">类型</th>
              <th className="px-4 py-3 font-medium">别名</th>
              <th className="px-4 py-3 font-medium">说明</th>
              <th className="px-4 py-3 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {taxonomies.map((t) => (
              <tr key={t.id} className="hover:bg-[var(--bg-subtle)]">
                <td className="px-4 py-3 font-medium text-[var(--ink)]">{t.name}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                  {t.type === 'category' ? '分类' : '标签'}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[var(--ink-subtle)]">{t.slug}</td>
                <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">{t.description || '—'}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleDelete(t.id)}
                    aria-label={`删除 ${t.name}`}
                    className="text-xs text-[var(--ink-subtle)] hover:text-red-500 cursor-pointer"
                  >
                    删除
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
