import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Play } from 'lucide-react';
import { CoverImage } from './CoverImage';
import { InteractiveDepthCard } from './MagazineEffects';
import { resolveCoverUrl } from '../lib/animeAssets';
import {
  formatDateLabel,
  getFriendMonogram,
  getPlatformLabel,
  resolveFriendIconUrl,
} from '../lib/contentUtils';
import { localizeContent, localizeResource, UI_TEXT } from '../lib/i18n';
import { followSitePage, getSitePagePath } from '../lib/router';
import { useWorkspace } from '../lib/workspaceContext';
import type {
  ArticleItem,
  FriendLinkItem,
  ProjectItem,
  ResourceItem,
  TutorialItem,
  VideoItem,
} from '../lib/types';

const cardDepthClass = 'glass-panel card-3d';

export function LeadArticleCard({
  article,
  onNavigate,
}: {
  article: ArticleItem;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const loc = localizeContent(article.slug, article.title, article.summary, article.category, lang);
  const href = `/articles/${article.slug}`;
  const coverSrc = resolveCoverUrl(article.slug, article.coverUrl);

  return (
    <InteractiveDepthCard maxTilt={3} liftPx={-7} className="md:col-span-2">
      <article
        className={`grid grid-cols-1 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] md:grid-cols-12 ${cardDepthClass}`}
      >
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault();
          onNavigate(href);
        }}
        className="relative block overflow-hidden md:col-span-6"
      >
        <CoverImage src={coverSrc} alt={loc.title} aspect="16/10" className="h-full" eager />
      </a>

      <div className="flex flex-col justify-between p-6 md:col-span-6">
        <div>
          {article.publishedAt && (
            <time
              dateTime={article.publishedAt}
              className="block font-mono text-xs text-[var(--ink-subtle)] tabular-nums"
            >
              {formatDateLabel(article.publishedAt)}
            </time>
          )}

          <h3 className="mt-2.5 line-clamp-2 font-display text-xl font-bold leading-snug text-[var(--ink)] group-hover:text-[var(--accent)]">
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault();
                onNavigate(href);
              }}
              className="bg-gradient-to-r from-[var(--accent)] to-[var(--accent)] bg-[length:0%_1.5px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1.5px]"
            >
              {loc.title}
            </a>
          </h3>

          <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[var(--ink-muted)]">
            {loc.summary}
          </p>
        </div>

        <div className="mt-4 pt-1">
          <a
            href={href}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(href);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]"
          >
            <span>{t.readArticle}</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>
      </article>
    </InteractiveDepthCard>
  );
}

export function ArticleCard({
  article,
  onNavigate,
}: {
  article: ArticleItem;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const loc = localizeContent(article.slug, article.title, article.summary, article.category, lang);
  const href = `/articles/${article.slug}`;
  const coverSrc = resolveCoverUrl(article.slug, article.coverUrl);

  return (
    <InteractiveDepthCard maxTilt={4.5} liftPx={-7} className="h-full">
      <article
        className={`flex h-full flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] ${cardDepthClass}`}
      >
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault();
          onNavigate(href);
        }}
        className="relative block overflow-hidden"
      >
        <CoverImage src={coverSrc} alt={loc.title} aspect="16/9" />
      </a>
      <div className="flex flex-1 flex-col p-5">
        {article.publishedAt && (
          <time
            dateTime={article.publishedAt}
            className="mb-2 block font-mono text-xs text-[var(--ink-subtle)] tabular-nums"
          >
            {formatDateLabel(article.publishedAt)}
          </time>
        )}

        <h3 className="line-clamp-2 min-h-[2.75rem] font-display text-base font-bold leading-snug text-[var(--ink)] group-hover:text-[var(--accent)]">
          <a
            href={href}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(href);
            }}
            className="bg-gradient-to-r from-[var(--accent)] to-[var(--accent)] bg-[length:0%_1.5px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1.5px]"
          >
            {loc.title}
          </a>
        </h3>

        <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[var(--ink-muted)]">
          {loc.summary}
        </p>

        <div className="mt-3 pt-1">
          <a
            href={href}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(href);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]"
          >
            <span>{t.readArticle}</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>
      </article>
    </InteractiveDepthCard>
  );
}

export function VideoCard({
  video,
  onNavigate,
}: {
  video: VideoItem;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const loc = localizeContent(video.slug, video.title, video.summary, video.category, lang);
  const platformName = getPlatformLabel(video.platform);
  const detailHref = `/videos/${video.slug}`;
  const isDetailFirst = video.playMode === 'detail_then_external';
  const coverSrc = resolveCoverUrl(video.slug, video.coverUrl);

  return (
    <InteractiveDepthCard maxTilt={4.5} liftPx={-7} className="h-full">
      <article
        className={`flex h-full flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] ${cardDepthClass}`}
      >
      <a
        href={isDetailFirst ? detailHref : video.externalUrl}
        target={isDetailFirst ? undefined : '_blank'}
        rel={isDetailFirst ? undefined : 'noopener noreferrer'}
        onClick={(e) => {
          if (isDetailFirst) {
            e.preventDefault();
            onNavigate(detailHref);
          }
        }}
        aria-label={loc.title}
        className="relative block overflow-hidden bg-black/90"
      >
        <CoverImage src={coverSrc} alt={loc.title} aspect="16/9" />
        <div className="absolute inset-0 flex items-center justify-center bg-black/15 transition-colors duration-200 group-hover:bg-black/35">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-card)]/95 text-[var(--accent)] shadow-md transition-transform duration-200 group-hover:scale-110">
            <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />
          </span>
        </div>
        {video.duration && (
          <span className="absolute bottom-2.5 right-2.5 rounded-[4px] bg-black/75 px-1.5 py-0.5 font-mono text-[11px] font-medium text-white tabular-nums">
            {video.duration}
          </span>
        )}
      </a>

      <div className="flex flex-1 flex-col p-5">
        <div className="mb-2 flex items-center gap-1.5 text-xs text-[var(--ink-subtle)]">
          <span className="font-medium text-[var(--accent)]">{loc.category}</span>
          <span aria-hidden="true">·</span>
          <span>{platformName}</span>
        </div>
        <h3 className="line-clamp-2 min-h-[2.75rem] font-display text-base font-bold leading-snug text-[var(--ink)] group-hover:text-[var(--accent)]">
          <a
            href={detailHref}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(detailHref);
            }}
            className="bg-gradient-to-r from-[var(--accent)] to-[var(--accent)] bg-[length:0%_1.5px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1.5px]"
          >
            {loc.title}
          </a>
        </h3>
        <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[var(--ink-muted)]">
          {loc.summary}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2 pt-1 text-xs font-medium">
          <a
            href={video.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
          >
            <span>{t.viewOnBili}</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <a
            href={detailHref}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(detailHref);
            }}
            className="text-xs font-normal text-[var(--ink-muted)] hover:text-[var(--ink)] whitespace-nowrap shrink-0"
          >
            {t.viewDetail}
          </a>
        </div>
      </div>
      </article>
    </InteractiveDepthCard>
  );
}

export function TutorialCard({
  tutorial,
  onNavigate,
}: {
  tutorial: TutorialItem;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const loc = localizeContent(tutorial.slug, tutorial.title, tutorial.summary, tutorial.category, lang);
  const href = `/tutorials/${tutorial.slug}`;

  return (
    <InteractiveDepthCard maxTilt={4.2} liftPx={-6} className="h-full">
      <article
        className={`flex h-full flex-col justify-between overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 hover:border-[var(--accent)] ${cardDepthClass}`}
      >
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-subtle)] tabular-nums">
          <span className="font-medium text-[var(--accent)]">{loc.category}</span>
          <span aria-hidden="true">·</span>
          <span>{t.stepsCount(tutorial.steps.length)}</span>
        </div>
        <h3 className="line-clamp-2 font-display text-base font-bold leading-snug text-[var(--ink)] group-hover:text-[var(--accent)]">
          <a
            href={href}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(href);
            }}
          >
            {loc.title}
          </a>
        </h3>
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--ink-muted)]">
          {loc.summary}
        </p>
      </div>
      <div className="mt-3 flex items-center justify-between pt-1 text-xs font-medium">
        <a
          href={href}
          onClick={(e) => {
            e.preventDefault();
            onNavigate(href);
          }}
          className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline"
        >
          <span>{t.readSteps}</span>
          <ArrowUpRight
            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </a>
      </div>
      </article>
    </InteractiveDepthCard>
  );
}

export function ProjectCard({
  project,
  onNavigate,
}: {
  project: ProjectItem;
  onNavigate: (path: string) => void;
}) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const loc = localizeContent(project.slug, project.name, project.summary, project.category, lang);
  const detailHref = `/projects/${project.slug}`;
  const coverSrc = resolveCoverUrl(project.slug, project.coverUrl);
  const articlePath = getSitePagePath(project.officialUrl, false);

  return (
    <InteractiveDepthCard maxTilt={4.5} liftPx={-7} className="h-full">
      <article
        className={`flex h-full flex-col overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] ${cardDepthClass}`}
      >
      <a
        href={detailHref}
        onClick={(e) => {
          e.preventDefault();
          onNavigate(detailHref);
        }}
        className="relative block overflow-hidden"
      >
        <CoverImage src={coverSrc} alt={loc.title} aspect="16/9" />
      </a>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="line-clamp-1 font-display text-base font-bold leading-snug text-[var(--ink)] group-hover:text-[var(--accent)] sm:text-lg">
          <a
            href={detailHref}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(detailHref);
            }}
            className="bg-gradient-to-r from-[var(--accent)] to-[var(--accent)] bg-[length:0%_1.5px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1.5px]"
          >
            {loc.title}
          </a>
        </h3>

        <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-[var(--ink-muted)]">
          {loc.summary}
        </p>

        <div className="mt-3 flex items-center justify-between gap-2 pt-1 text-xs font-medium">
          <a
            href={project.officialUrl}
            target={articlePath ? undefined : '_blank'}
            rel={articlePath ? undefined : 'noopener noreferrer'}
            onClick={(event) => followSitePage(event, articlePath, onNavigate)}
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
          >
            <span>{lang === 'en' ? t.visitSite : project.buttonLabel || t.visitSite}</span>
            <ArrowUpRight
              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </a>
          <a
            href={detailHref}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(detailHref);
            }}
            className="inline-flex items-center gap-1 text-xs font-normal text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] whitespace-nowrap shrink-0"
          >
            <span>{t.viewDetail}</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
      </article>
    </InteractiveDepthCard>
  );
}

export function ResourceCard({ resource }: { resource: ResourceItem }) {
  const { lang } = useWorkspace();
  const t = UI_TEXT[lang];
  const loc = localizeResource(
    resource.id,
    resource.name,
    resource.summary,
    resource.category,
    resource.buttonLabel || t.visitSite,
    lang
  );

  return (
    <InteractiveDepthCard maxTilt={4.2} liftPx={-6} className="h-full">
      <article
        className={`flex h-full flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 hover:border-[var(--accent)] ${cardDepthClass}`}
      >
      <div>
        <div className="mb-2 flex items-center gap-1.5 text-xs text-[var(--ink-subtle)]">
          <span className="font-medium text-[var(--accent)]">{loc.category}</span>
          {resource.sourceLabel && (
            <>
              <span aria-hidden="true">·</span>
              <span>{resource.sourceLabel}</span>
            </>
          )}
        </div>
        <h3 className="line-clamp-1 font-display text-[15px] font-bold text-[var(--ink)] group-hover:text-[var(--accent)]">
          {loc.name}
        </h3>
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--ink-muted)]">
          {loc.summary}
        </p>
      </div>
      <div className="mt-3 pt-1">
        <a
          href={resource.externalUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
        >
          <span>{loc.btn}</span>
          <ArrowUpRight
            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            aria-hidden="true"
          />
        </a>
      </div>
      </article>
    </InteractiveDepthCard>
  );
}

export function FriendIconAvatar({
  avatarUrl,
  name,
  sizeClass = 'h-12 w-12',
  textClass = 'text-base',
  className = '',
}: {
  avatarUrl?: string;
  name?: string;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}) {
  const resolvedUrl = resolveFriendIconUrl(avatarUrl);
  const [failedUrl, setFailedUrl] = useState<string>('');
  const monogram = getFriendMonogram(name);
  const showImage = Boolean(resolvedUrl) && failedUrl !== resolvedUrl;

  if (showImage) {
    return (
      <div
        className={`aspect-square shrink-0 overflow-hidden rounded-md bg-[var(--bg-subtle)] ${sizeClass} ${className}`}
      >
        <img
          src={resolvedUrl}
          alt={name || '站点图标'}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(resolvedUrl)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`aspect-square flex shrink-0 items-center justify-center rounded-md bg-[var(--bg-active)] font-display font-bold text-[var(--accent)] ${sizeClass} ${textClass} ${className}`}
    >
      {monogram}
    </div>
  );
}

export function FriendCard({ friend }: { friend: FriendLinkItem }) {
  return (
    <InteractiveDepthCard maxTilt={4.2} liftPx={-6} className="h-full">
      <a
        href={friend.url}
        target="_blank"
        rel="noopener noreferrer"
        className={`flex h-full items-start gap-4 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-5 hover:border-[var(--accent)] ${cardDepthClass}`}
      >
        <FriendIconAvatar
          avatarUrl={friend.avatarUrl}
          name={friend.name}
          sizeClass="h-12 w-12"
          className="transition-all duration-300 group-hover:rotate-3 group-hover:scale-105"
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate font-display text-base font-bold text-[var(--ink)] group-hover:text-[var(--accent)]">
              {friend.name}
            </h3>
            <ArrowUpRight
              className="h-4 w-4 shrink-0 text-[var(--ink-subtle)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]"
              aria-hidden="true"
            />
          </div>
          {friend.tag && (
            <p className="mt-0.5 text-xs font-medium text-[var(--accent)]">{friend.tag}</p>
          )}
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[var(--ink-muted)]">
            {friend.description}
          </p>
        </div>
      </a>
    </InteractiveDepthCard>
  );
}
