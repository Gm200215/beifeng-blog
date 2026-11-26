export type ContentStatus = 'draft' | 'pending' | 'published' | 'trash';

export type VideoPlatform = 'bilibili' | 'youtube' | 'other';
export type VideoPlayMode = 'external_link' | 'detail_then_external';
export type ProjectStatus = '开源维护中' | '持续更新' | '已归档';
export type TutorialDifficulty = '入门' | '进阶' | '实战' | '';

export interface RevisionRecord {
  id: string;
  title: string;
  summary: string;
  content?: string;
  savedAt: string;
  editor: string;
}

export interface ArticleItem {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  coverUrl: string;
  category: string;
  tags: string[];
  externalDocUrl?: string;
  status: ContentStatus;
  statusBeforeTrash?: Exclude<ContentStatus, 'trash'>;
  trashedAt?: string;
  featured: boolean;
  displayOrder: number;
  author: string;
  publishedAt: string;
  updatedAt: string;
  revisions?: RevisionRecord[];
}

export interface VideoItem {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  coverUrl: string;
  platform: VideoPlatform;
  externalUrl: string;
  playMode: VideoPlayMode;
  videoCode?: string;
  duration?: string;
  author?: string;
  category: string;
  tags: string[];
  status: ContentStatus;
  featured: boolean;
  displayOrder: number;
  publishedAt: string;
  updatedAt: string;
}

export interface TutorialStep {
  title: string;
  detail: string;
  code?: string;
}

export interface TutorialItem {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  steps: TutorialStep[];
  coverUrl: string;
  topic: string;
  difficulty: TutorialDifficulty;
  linkedProjectSlug?: string;
  linkedVideoSlug?: string;
  category: string;
  tags: string[];
  status: ContentStatus;
  featured: boolean;
  displayOrder: number;
  publishedAt: string;
  updatedAt: string;
}

export interface ProjectRelatedArticles {
  visible: boolean;
  title: string;
  description: string;
  linkLabel: string;
  url: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  slug: string;
  summary: string;
  content: string;
  coverUrl: string;
  projectStatus: ProjectStatus;
  officialUrl: string;
  buttonLabel: string;
  isShowcaseOnly: boolean;
  showcaseNote?: string;
  relatedArticles?: ProjectRelatedArticles;
  category: string;
  status: ContentStatus;
  featured: boolean;
  displayOrder: number;
  publishedAt: string;
  updatedAt: string;
}

export interface ResourceItem {
  id: string;
  name: string;
  slug: string;
  summary: string;
  iconUrl: string;
  category: string;
  externalUrl: string;
  sourceLabel: string;
  buttonLabel: string;
  status: ContentStatus;
  featured: boolean;
  displayOrder: number;
  updatedAt: string;
}

export interface FriendLinkItem {
  id: string;
  name: string;
  url: string;
  avatarUrl: string;
  description: string;
  tag: string;
  status: ContentStatus;
  displayOrder: number;
  updatedAt: string;
}

export interface MediaItem {
  id: string;
  filename: string;
  originalName: string;
  url: string;
  alt: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface TaxonomyItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  type: 'category' | 'tag';
}

export interface NavItemConfig {
  id: 'home' | 'articles' | 'projects' | 'friends' | 'videos' | 'tutorials' | 'resources';
  label: string;
  path: string;
  visible: boolean;
  order: number;
}

export interface HomeModuleConfig {
  id: 'articles' | 'videos' | 'tutorials' | 'projects' | 'resources';
  title: string;
  subtitle: string;
  visible: boolean;
  order: number;
  limit: number;
}

export interface ExplorerCounts {
  articles: number;
  videos: number;
  tutorials: number;
  projects: number;
  resources: number;
  friends?: number;
}

export type HomeDisplaySection = 'articles' | 'projects' | 'friends';

export interface SiteSettings {
  homeSelection?: Partial<Record<HomeDisplaySection, string[]>>;
  basic: {
    siteName: string;
    siteEnName: string;
    creatorHandle?: string;
    creatorUid?: string;
    creatorBio?: string;
    creatorAvatarUrl?: string;
    cardStatusText?: string;
    creatorMood?: string;
    bilibiliTitle?: string;
    bilibiliSubtitle?: string;
    bilibiliSpaceUrl?: string;
    qqCardTitle?: string;
    qqCardSubtitle?: string;
    heroTitle: string;
    heroIntro: string;
    heroBannerUrl?: string;
    articlesTitle?: string;
    articlesSubtitle?: string;
    projectsTitle?: string;
    projectsSubtitle?: string;
    friendsTitle?: string;
    friendsSubtitle?: string;
    friendsApplyNote?: string;
    aboutTitle?: string;
    aboutContent: string;
    feishuSpaceUrl?: string;
  };
  nav: NavItemConfig[];
  homeModules: HomeModuleConfig[];
  contact: {
    qqModalTitle?: string;
    qqGroup: string;
    qqGroupNote: string;
    qrImageUrl: string;
    email: string;
    contactNote: string;
  };
  footer: {
    copyright: string;
    beian: string;
    showAboutLink: boolean;
    showAdminLink: boolean;
  };
  appearance?: {
    defaultTheme?: 'light' | 'dark';
    backgroundUrl: string;
    backgroundOpacity: number;
    panelOpacity: number;
    panelBlurPx: number;
    motionEnhanced?: boolean;
    clickParticlesEnabled?: boolean;
  };
}

export interface AdminUser {
  username: string;
  displayName: string;
  role: 'admin' | 'editor';
}

export interface TrafficStats {
  today: number;
  last7Days: number;
  total: number;
  articles: Record<string, number>;
}

export interface DatabaseState {
  version: number;
  articles: ArticleItem[];
  articleCategories?: string[];
  heartCount?: number;
  videos: VideoItem[];
  tutorials: TutorialItem[];
  projects: ProjectItem[];
  resources: ResourceItem[];
  friends: FriendLinkItem[];
  media: MediaItem[];
  taxonomies: TaxonomyItem[];
  settings: SiteSettings;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
