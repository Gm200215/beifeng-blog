import { Fragment, useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, ExternalLink, Play } from 'lucide-react';
import { api } from '../lib/api';
import { resolveCoverUrl } from '../lib/animeAssets';
import {
  DEFAULT_PROJECT_RELATED_ARTICLES,
  DEFAULT_PROJECT_SHOWCASE_NOTE,
  formatDateLabel,
  getPlatformLabel,
} from '../lib/contentUtils';
import { validateProjectRelatedUrl } from '../lib/validation';
import { BLOG_TITLE, articleLinkTitle } from '../lib/articleLinks';
import { localizeContent, UI_TEXT } from '../lib/i18n';
import { followSitePage, getSitePagePath } from '../lib/router';
import { useWorkspace } from '../lib/workspaceContext';
import { CoverImage } from '../components/CoverImage';
import { InteractiveCodeBlock } from '../components/InteractiveCodeBlock';
import { MarkdownBody } from '../components/MarkdownBody';
import { ArticleCard } from '../components/Cards';
import { ArticleActions } from '../components/ArticleActions';
import type { ArticleItem, ProjectItem, TutorialItem, VideoItem } from '../lib/types';

function BackLink({
  href,
  label,
  onNavigate,
}: {
  href: string;
  label: string;
  onNavigate: (path: string) => void;
}) {
  return (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onNavigate(href);
      }}
      className="canvas-back-link inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--accent)] transition-colors"
    >
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}

function DetailError({
  message,
  backHref,
  backLabel,
  onNavigate,
}: {
  message: string;
  backHref: string;
  backLabel: string;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  return (
    <div className="p-8 sm:p-12">
      <div className="rounded-md border border-[var(--border)] bg-[var(--bg-subtle)] p-8 text-center">
        <h1 className="text-lg font-semibold text-[var(--ink)]">{message}</h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          {lang === 'en' ? 'This item may be unpublished or in drafts.' : '内容可能尚未发布或已被移入草稿箱。'}
        </p>
        <div className="mt-5">
          <BackLink href={backHref} label={backLabel} onNavigate={onNavigate} />
        </div>
      </div>
    </div>
  );
}

export function ArticleDetailPage({
  slug,
  preview,
  onNavigate,
}: {
  slug: string;
  preview: boolean;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [article, setArticle] = useState<ArticleItem | null>(null);
  const [related, setRelated] = useState<ArticleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getArticleBySlug(slug, preview)
      .then((res) => {
        if (!active) return;
        setArticle(res.item);
        setRelated(res.related);
        setError('');
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, preview]);

  useEffect(() => {
    if (!article || article.slug !== slug || article.status !== 'published') return;
    const local = localizeContent(article.slug, article.title, article.summary, article.category, lang);
    document.title = articleLinkTitle(local.title);
    return () => { document.title = BLOG_TITLE; };
  }, [article, lang, slug]);

  if (loading) return <div className="py-16 text-center text-xs text-[var(--ink-subtle)]">{t.loading}</div>;
  if (error || !article) {
    return (
      <DetailError
        message={error || (lang === 'en' ? 'Article not found' : '文章未找到')}
        backHref="/articles"
        backLabel={t.backToDir(t.articlesTab)}
        onNavigate={onNavigate}
      />
    );
  }

  const loc = localizeContent(article.slug, article.title, article.summary, article.category, lang);
  const metadata = [
    loc.category && <span className="font-semibold text-[var(--accent)]">{loc.category}</span>,
    article.publishedAt && <time dateTime={article.publishedAt}>{formatDateLabel(article.publishedAt)}</time>,
    article.author && <span>{article.author}</span>,
  ];

  return (
    <div className="pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink href="/articles" label={t.backToDir(t.articlesTab)} onNavigate={onNavigate} />
        {article.externalDocUrl && (
          <a
            href={article.externalDocUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-[var(--accent)]/40 bg-[var(--bg-active)] px-3 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] transition-colors"
          >
            <span>{t.feishuDoc}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      {article.status !== 'published' && (
        <div className="mt-3 rounded-[5px] border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-600 dark:text-amber-300">
          {lang === 'en' ? `Preview mode (${article.status})` : `当前处于后台预览模式（状态：${article.status}），访客端不可见。`}
        </div>
      )}

      <article className="glass-panel card-3d mt-3 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)]">
        {/* Distinct Header Zone: Meta + Title + Summary (Cover stays strictly on listing cards) */}
        <header className="bg-[var(--bg-subtle)]/65 px-5 py-4 sm:px-8 sm:py-5">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div className="flex min-h-9 flex-wrap items-center gap-2 text-xs text-[var(--ink-subtle)] tabular-nums">
              {metadata.filter(Boolean).map((value, index) => (
                <Fragment key={index}>
                  {index > 0 && <span aria-hidden="true">·</span>}
                  {value}
                </Fragment>
              ))}
            </div>
            {article.status === 'published' && (
              <ArticleActions key={article.id} articleId={article.id} slug={article.slug} title={loc.title} />
            )}
          </div>

          <h1 className="mt-2 font-display text-2xl font-bold leading-snug tracking-tight text-[var(--ink)] sm:text-[28px]">
            {loc.title}
          </h1>

          {loc.summary && (
            <p className="mt-2.5 text-justify [text-justify:inter-ideograph] text-[14.5px] leading-relaxed text-[var(--ink-muted)]">
              <span className="mr-2 font-semibold text-[var(--ink)]">
                {lang === 'en' ? 'Summary' : '简介'}
              </span>
              {loc.summary}
            </p>
          )}
        </header>

        {/* Body Zone */}
        <div className="px-5 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-7">
          <MarkdownBody content={article.content} onNavigate={onNavigate} />
        </div>
      </article>

      {related.length > 0 && (
        <section className="mt-7">
          <h2 className="canvas-heading mb-4 text-base font-bold tracking-tight text-[var(--ink)]">
            {lang === 'en' ? 'Related Notes' : '同目录延伸阅读'}
          </h2>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {related.map((item) => (
              <ArticleCard key={item.id} article={item} onNavigate={onNavigate} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function VideoDetailPage({
  slug,
  preview,
  onNavigate,
}: {
  slug: string;
  preview: boolean;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getVideoBySlug(slug, preview)
      .then((res) => {
        if (!active) return;
        setVideo(res.item);
        setError('');
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, preview]);

  if (loading) return <div className="py-16 text-center text-xs text-[var(--ink-subtle)]">{t.loading}</div>;
  if (error || !video) {
    return (
      <DetailError
        message={error || (lang === 'en' ? 'Video not found' : '视频介绍未找到')}
        backHref="/videos"
        backLabel={t.backToDir(t.videosTab)}
        onNavigate={onNavigate}
      />
    );
  }

  const loc = localizeContent(video.slug, video.title, video.summary, video.category, lang);
  const platformName = getPlatformLabel(video.platform);

  return (
    <div className="pb-6">
      <BackLink href="/videos" label={t.backToDir(t.videosTab)} onNavigate={onNavigate} />

      <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <a
            href={video.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative block overflow-hidden rounded-lg border border-[var(--border)]"
          >
            <CoverImage
              src={resolveCoverUrl(video.slug, video.coverUrl)}
              alt={loc.title}
              aspect="16/9"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition-colors group-hover:bg-black/40">
              <span className="inline-flex items-center gap-2 rounded-[5px] bg-white px-5 py-2.5 text-sm font-medium text-[#171614] shadow">
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                <span>{t.viewOnBili}</span>
              </span>
            </div>
          </a>
        </div>

        <div className="glass-panel card-3d flex flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6 lg:col-span-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-subtle)] tabular-nums">
              <span className="font-medium text-[var(--accent)]">{loc.category}</span>
              <span aria-hidden="true">·</span>
              <span>{platformName}</span>
              {video.duration && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{video.duration}</span>
                </>
              )}
              {video.videoCode && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{video.videoCode}</span>
                </>
              )}
            </div>

            <h1 className="mt-3 text-xl font-bold leading-snug text-[var(--ink)]">{loc.title}</h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">{loc.summary}</p>
            {video.content && (
              <p className="mt-4 text-sm leading-relaxed text-[var(--ink-muted)]">
                {video.content}
              </p>
            )}
          </div>

          <div className="mt-6">
            <a
              href={video.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-3d-accent inline-flex h-10 w-full items-center justify-center gap-2 rounded-[5px] bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
            >
              <span>{t.viewOnBili}</span>
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TutorialDetailPage({
  slug,
  preview,
  onNavigate,
}: {
  slug: string;
  preview: boolean;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [tutorial, setTutorial] = useState<TutorialItem | null>(null);
  const [linkedProject, setLinkedProject] = useState<ProjectItem | null>(null);
  const [linkedVideo, setLinkedVideo] = useState<VideoItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getTutorialBySlug(slug, preview)
      .then((res) => {
        if (!active) return;
        setTutorial(res.item);
        setLinkedProject(res.linkedProject);
        setLinkedVideo(res.linkedVideo);
        setError('');
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, preview]);

  if (loading) return <div className="py-16 text-center text-xs text-[var(--ink-subtle)]">{t.loading}</div>;
  if (error || !tutorial) {
    return (
      <DetailError
        message={error || (lang === 'en' ? 'Tutorial not found' : '教程未找到')}
        backHref="/tutorials"
        backLabel={t.backToDir(t.tutorialsTab)}
        onNavigate={onNavigate}
      />
    );
  }

  const loc = localizeContent(tutorial.slug, tutorial.title, tutorial.summary, tutorial.category, lang);

  return (
    <div className="pb-6">
      <BackLink href="/tutorials" label={t.backToDir(t.tutorialsTab)} onNavigate={onNavigate} />

      <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--ink-subtle)] tabular-nums">
              <span className="font-medium text-[var(--accent)]">{loc.category}</span>
              {tutorial.topic && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{tutorial.topic}</span>
                </>
              )}
              {tutorial.difficulty && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{tutorial.difficulty}</span>
                </>
              )}
            </div>

            <h1 className="mt-3 text-2xl font-bold leading-tight text-[var(--ink)] sm:text-3xl">
              {loc.title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)] sm:text-base">
              {loc.summary}
            </p>

            {tutorial.content && (
              <div className="mt-5">
                <MarkdownBody content={tutorial.content} onNavigate={onNavigate} />
              </div>
            )}
          </div>

          <div className="space-y-4">
            {tutorial.steps.map((step, index) => (
              <section
                key={index}
                id={`step-${index + 1}`}
                className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5"
              >
                <p className="font-mono text-xs font-medium text-[var(--accent)] tabular-nums">
                  {lang === 'en'
                    ? `STEP ${String(index + 1).padStart(2, '0')}`
                    : `步骤 ${String(index + 1).padStart(2, '0')}`}
                </p>
                <h2 className="mt-1 text-base font-semibold text-[var(--ink)]">{step.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{step.detail}</p>
                {step.code && (
                  <div className="mt-3">
                    <InteractiveCodeBlock code={step.code} initialLang="Plain Text" />
                  </div>
                )}
              </section>
            ))}
          </div>
        </div>

        <aside className="space-y-5 lg:col-span-4">
          {tutorial.steps.length > 0 && (
            <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5">
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                {lang === 'en' ? 'Steps Outline' : '步骤目录'}
              </h2>
              <ol className="mt-3 space-y-1.5 text-xs text-[var(--ink-muted)]">
                {tutorial.steps.map((step, idx) => (
                  <li key={idx}>
                    <a
                      href={`#step-${idx + 1}`}
                      className="block rounded-[5px] px-2.5 py-1.5 hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)]"
                    >
                      {step.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {linkedProject && (
            <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5">
              <p className="text-xs text-[var(--ink-subtle)]">
                {lang === 'en' ? 'Linked Project' : '关联项目'}
              </p>
              <h3 className="mt-1 text-base font-semibold text-[var(--ink)]">
                {linkedProject.name}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
                {linkedProject.summary}
              </p>
              <div className="mt-4 flex items-center gap-4 text-xs font-medium">
                <a
                  href={`/projects/${linkedProject.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/projects/${linkedProject.slug}`);
                  }}
                  className="text-[var(--accent)] hover:underline"
                >
                  {t.viewDetail}
                </a>
                <a
                  href={linkedProject.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <span>{t.visitSite}</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}

          {linkedVideo && (
            <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5">
              <p className="text-xs text-[var(--ink-subtle)]">
                {lang === 'en' ? 'Related Bilibili Video' : '关联 B站视频'}
              </p>
              <h3 className="mt-1 text-base font-semibold text-[var(--ink)]">
                {linkedVideo.title}
              </h3>
              <div className="mt-4 flex items-center gap-4 text-xs font-medium">
                <a
                  href={linkedVideo.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
                >
                  <span>{t.viewOnBili}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export function ProjectDetailPage({
  slug,
  preview,
  onNavigate,
}: {
  slug: string;
  preview: boolean;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const [project, setProject] = useState<ProjectItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getProjectBySlug(slug, preview)
      .then((res) => {
        if (!active) return;
        setProject(res.item);
        setError('');
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, preview]);

  if (loading) return <div className="py-16 text-center text-xs text-[var(--ink-subtle)]">{t.loading}</div>;
  if (error || !project) {
    return (
      <DetailError
        message={error || (lang === 'en' ? 'Project not found' : '项目介绍未找到')}
        backHref="/projects"
        backLabel={t.backToDir(t.projectsNav)}
        onNavigate={onNavigate}
      />
    );
  }

  const loc = localizeContent(project.slug, project.name, project.summary, project.category, lang);
  const showcaseNote = project.showcaseNote ?? (lang === 'en'
    ? 'Showcase only — links to official website without hosted downloads.'
    : DEFAULT_PROJECT_SHOWCASE_NOTE);
  const related = project.relatedArticles ?? (lang === 'en'
    ? {
        ...DEFAULT_PROJECT_RELATED_ARTICLES,
        title: 'Tutorials & Notes',
        description: 'Browse step-by-step workflow tutorials under Articles.',
        linkLabel: 'Open Tutorials',
      }
    : DEFAULT_PROJECT_RELATED_ARTICLES);
  const relatedUrl = validateProjectRelatedUrl(related.url).normalized;
  const relatedPath = getSitePagePath(relatedUrl ?? '');
  const officialArticlePath = getSitePagePath(project.officialUrl, false);

  return (
    <div className="pb-6">
      <BackLink href="/projects" label={t.backToDir(t.projectsNav)} onNavigate={onNavigate} />

      <div className="mt-3 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="card-3d overflow-hidden rounded-lg border border-[var(--border)]">
            <CoverImage
              src={resolveCoverUrl(project.slug, project.coverUrl)}
              alt={loc.title}
              aspect="16/9"
            />
          </div>
          <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] px-5 py-5 sm:px-7 sm:py-6">
            <MarkdownBody content={project.content} onNavigate={onNavigate} />
          </div>
        </div>

        <aside className="space-y-5 lg:col-span-5">
          <div className="glass-panel card-3d rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-6">
            {project.projectStatus && (
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent)]">
                <span>{project.projectStatus}</span>
              </div>
            )}
            <h1 className="mt-2 text-2xl font-bold text-[var(--ink)]">{loc.title}</h1>
            <p className="mt-3 text-justify [text-justify:inter-ideograph] text-sm leading-relaxed text-[var(--ink-muted)]">{loc.summary}</p>

            {project.isShowcaseOnly && showcaseNote && (
              <p className="mt-4 rounded-[5px] border border-[var(--border)] bg-[var(--bg-subtle)] px-3.5 py-2.5 text-justify [text-justify:inter-ideograph] text-xs text-[var(--ink-muted)]">
                {showcaseNote}
              </p>
            )}

            <div className="mt-6">
              <a
                href={project.officialUrl}
                target={officialArticlePath ? undefined : '_blank'}
                rel={officialArticlePath ? undefined : 'noopener noreferrer'}
                onClick={(event) => followSitePage(event, officialArticlePath, onNavigate)}
                className="btn-3d-accent inline-flex h-10 w-full items-center justify-center gap-2 rounded-[5px] bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)]"
              >
                <span>{lang === 'en' ? t.visitSite : project.buttonLabel || t.visitSite}</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {related.visible && (
            <div className="glass-panel card-3d space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5">
              <h2 className="text-sm font-semibold text-[var(--ink)]">
                {related.title || (lang === 'en' ? 'Related articles' : '相关文章')}
              </h2>
              {related.description && (
                <p className="text-justify [text-justify:inter-ideograph] text-xs leading-relaxed text-[var(--ink-muted)]">
                  {related.description}
                </p>
              )}
              {relatedUrl && (
                <a
                  href={relatedUrl}
                  target={relatedPath || relatedUrl.startsWith('/') ? undefined : '_blank'}
                  rel={relatedPath || relatedUrl.startsWith('/') ? undefined : 'noopener noreferrer'}
                  onClick={(event) => followSitePage(event, relatedPath, onNavigate)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  <span>{related.linkLabel || (lang === 'en' ? 'Read more' : '阅读相关文章')}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
