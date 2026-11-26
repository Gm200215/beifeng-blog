import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SITE_APPEARANCE,
  normalizeAppearanceSettings,
  sortByDisplayOrder,
} from '../lib/contentUtils.ts';
import { HOME_DISPLAY_LIMITS } from '../lib/homeDisplay.ts';
import type {
  ArticleItem,
  DatabaseState,
  FriendLinkItem,
  MediaItem,
  ProjectItem,
  ResourceItem,
  SiteSettings,
  TaxonomyItem,
  TutorialItem,
  VideoItem,
} from '../lib/types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DB_FILE = path.join(DATA_DIR, 'cunying-db.json');
const DEFAULT_ARTICLE_CATEGORIES = ['教程', 'AI工作流', '随笔', '项目记录'];

function collectArticleCategories(db: DatabaseState) {
  const names = Array.isArray(db.articleCategories) ? db.articleCategories : DEFAULT_ARTICLE_CATEGORIES;
  return [...new Set([...names, ...db.articles.map((article) => article.category)]
    .filter((name): name is string => typeof name === 'string' && Boolean(name.trim()))
    .map((name) => name.trim()))];
}

export function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

export function getUploadsDir(): string {
  ensureDirectories();
  return UPLOADS_DIR;
}

export function createSeedDatabase(): DatabaseState {
  const settings: SiteSettings = {
    basic: {
      siteName: '北风博客',
      siteEnName: 'BEIFENG BLOG',
      creatorHandle: '博客作者',
      creatorUid: 'UID 公开示例',
      creatorBio: '恰似用星空煮酒，醉了满河星辰 ✨',
      creatorAvatarUrl: '',
      cardStatusText: '北风小站 · 营业中',
      creatorMood: '摸鱼看番中 🍡',
      bilibiliTitle: 'B站小窝',
      bilibiliSubtitle: '看点好玩视频 ✦',
      bilibiliSpaceUrl: 'https://www.bilibili.com/',
      qqCardTitle: 'QQ群',
      qqCardSubtitle: '来群里摸鱼 ✨',
      heroTitle: '恰似用星空煮酒，醉了满河星辰',
      heroIntro: '写点可爱的字，做点好玩的小东西 ✨',
      heroBannerUrl: '/covers/anime-hero-night.jpg',
      aboutContent:
        '你好呀，这里是 **博客作者**的小窝。\n\n## 这里有什么\n\n平时想到什么就写点随笔，顺手把折腾过的小项目和常去串门的友链收在一起。\n\n## 交流\n\n有缘的话欢迎在 B站或者 QQ 群里聊聊天 ✨',
      feishuSpaceUrl: '',
    },
    nav: [
      { id: 'home', label: '首页', path: '/', visible: true, order: 1 },
      { id: 'articles', label: '文章', path: '/articles', visible: true, order: 2 },
      { id: 'projects', label: '项目', path: '/projects', visible: true, order: 3 },
      { id: 'friends', label: '友链', path: '/friends', visible: true, order: 4 },
    ],
    homeModules: [
      {
        id: 'articles',
        title: '最近文章',
        subtitle: 'AI 漫剧、教程笔记与个人创作记录',
        visible: true,
        order: 1,
        limit: HOME_DISPLAY_LIMITS.articles,
      },
      {
        id: 'projects',
        title: '相关项目',
        subtitle: 'Gribo、24帧等项目简介与官方入口',
        visible: true,
        order: 2,
        limit: HOME_DISPLAY_LIMITS.projects,
      },
    ],
    contact: {
      qqModalTitle: '交流与联系',
      qqGroup: '',
      qqGroupNote: '加群请备注来源与关注方向（如：Gribo / 24帧 / 宫格分镜）。',
      qrImageUrl: '/covers/contact-qr.svg',
      email: 'contact@example.com',
      contactNote: '日常交流以 B站私信、QQ 交流群与邮件为主。',
    },
    footer: {
      copyright: '© 北风博客',
      beian: '',
      showAboutLink: true,
      showAdminLink: true,
    },
    appearance: { ...DEFAULT_SITE_APPEARANCE },
  };

  const articles: ArticleItem[] = [
    {
      id: 'art-1',
      title: 'Gribo 与 AI 漫剧高产能分镜工作流梳理',
      slug: 'gribo-ai-comic-workflow-notes',
      summary:
        '结合 Gribo 开发实践，拆解如何把零散的创意文本拆分成视角连贯、可批量出图的分镜流水线。',
      content:
        'AI 漫剧与短剧创作中，最耗时且容易断档的环节往往不是单张画面的生成，而是前后镜头的连贯性与批量分镜组织。\n\n## 一、从剧本拆解到多宫格分镜\n\n通过结构化拆分场景、机位与人物动作提示词，可以把单次推理的出图效率成倍放大，并保持角色服饰、光影与构图语言统一。\n\n- 先确定核心人物设定锚点与色彩基调\n- 用固定镜头视角模板批量生成候选用图\n- 再按时间轴筛选并导出给视频生成模型\n\n## 二、与飞书文档联动沉淀\n\n所有提示词模板与分镜参数表均可在本站文章后台直接绑定「飞书原文链接」，方便在博客目录与飞书知识库之间一键跳转查阅。',
      coverUrl: '/covers/video-workflow.svg',
      category: 'AI工作流',
      tags: ['Gribo', 'AI漫剧', '分镜'],
      externalDocUrl: '',
      status: 'published',
      featured: true,
      displayOrder: 1,
      author: '博客作者',
      publishedAt: '2026-11-12T09:00:00Z',
      updatedAt: '2026-11-12T09:00:00Z',
      revisions: [],
    },
    {
      id: 'art-2',
      title: '25宫格与9宫格视角一致性分镜提示词思路',
      slug: 'grid-storyboard-consistency-prompt-guide',
      summary:
        '围绕 NanoBanana Pro 与多宫格出图场景，总结结构化 JSON 提示词与多机位视角锁定的核心技巧。',
      content:
        '在做多镜头串联时，单图反复抽卡极易破坏画面节奏。采用 9 宫格或 25 宫格一次输出多机位，可以极大压缩筛选成本。\n\n## 视角锚定与比例分配\n\n在提示词中明确主景别（远景、中景、近景、特写）与机位偏转角度，可以让模型在同一张网格内给出可直接切剪的镜头序列。\n\n## 后台同步飞书提示词表\n\n完整提示词文档与版本更新记录可在后台为本篇补充飞书分享链接，访客可在文末直接跳转查阅原表。',
      coverUrl: '/covers/video-timeline.svg',
      category: '提示词工程',
      tags: ['宫格分镜', '提示词'],
      externalDocUrl: '',
      status: 'published',
      featured: true,
      displayOrder: 2,
      author: '博客作者',
      publishedAt: '2026-11-10T10:30:00Z',
      updatedAt: '2026-11-10T10:30:00Z',
      revisions: [],
    },
    {
      id: 'art-3',
      title: '24 帧（example.com）：从一句想法到顺序分镜脚本',
      slug: 'open-source-24zhen-overview',
      summary:
        '介绍我参与整理的 24 帧分镜辅助工具定位：输入灵感即可自动编排剧本、分镜图与视频提示词；本站仅作展示与官网导航。',
      content:
        '24 帧（https://example.com/）是一个面向 AI 视频与短剧创作者的轻量工具，核心目标是降低传统剧本与分镜编写的门槛。\n\n## 核心思路\n\n- 仅需输入一段想法或故事梗概\n- 自动拆分为结构化剧本与排好顺序的镜头画面\n- 输出可直接用于视频生成模型的匹配提示词\n\n## 在北风博客中的展示边界\n\n24 帧仅作为北风的个人作品项目之一在本站「工具与资源」中展示介绍与官网直达链接，站内不托管或提供软件安装包下载。',
      coverUrl: '/covers/project-24zhen.svg',
      category: '项目记录',
      tags: ['24帧', '分镜'],
      externalDocUrl: '',
      status: 'published',
      featured: true,
      displayOrder: 3,
      author: '博客作者',
      publishedAt: '2026-11-08T14:00:00Z',
      updatedAt: '2026-11-08T14:00:00Z',
      revisions: [],
    },
    {
      id: 'art-4',
      title: '用文件管理器逻辑设计个人博客目录结构',
      slug: 'explorer-style-blog-architecture',
      summary:
        '把文章、B站视频、教程与工具资源视作本地目录树，通过地址栏、详情列表与预览窗格提升检索效率。',
      content:
        '个人博客最怕信息越堆越乱。借鉴电脑文件管理器的交互方式，把不同内容放进清晰的文件夹：\n\n- 左侧目录树负责快速跳转与查看条目数量\n- 顶部地址栏保留面包屑路径、后退与返回上一级按钮\n- 列表页支持在「网格卡片」与「详细列表 + 预览窗格」之间一键切换\n\n既保留了博客的阅读沉浸感，也让找视频、找工具像打开我的电脑一样直觉。',
      coverUrl: '/covers/editorial-architecture.svg',
      category: '建站记录',
      tags: ['站点架构', '交互设计'],
      externalDocUrl: '',
      status: 'published',
      featured: false,
      displayOrder: 4,
      author: '博客作者',
      publishedAt: '2026-11-05T11:00:00Z',
      updatedAt: '2026-11-05T11:00:00Z',
      revisions: [],
    },
    {
      id: 'art-5',
      title: '25 宫格 AI 漫剧分镜提示词配置教程',
      slug: '25-grid-prompt-setup-tutorial',
      summary: '手把手整理多宫格分镜生成的角色锚点写法、视角组合顺序与出图后裁切流程。',
      content:
        '按以下三步准备提示词结构，可大幅提升多镜头人物与场景一致性。\n\n## 第一步：锁定人物特征与画风基准描述\n\n将角色发型、服装细节与色调放在公共前缀中，避免跨镜头漂移。\n\n## 第二步：编排 9 / 25 宫格视角矩阵\n\n依次指定中景确立镜头、正反打对话镜头与特写情绪镜头，形成可剪辑序列。\n\n## 第三步：结合 24 帧或 Gribo 完成提示词输出\n\n将整理好的分镜结构导入工作流生成视频提示词，即可快速完成批量出图。',
      coverUrl: '/covers/tutorial-toolkit.svg',
      category: '教程',
      tags: ['宫格分镜', 'Gribo'],
      externalDocUrl: '',
      status: 'published',
      featured: false,
      displayOrder: 5,
      author: '博客作者',
      publishedAt: '2026-11-12T16:00:00Z',
      updatedAt: '2026-11-12T16:00:00Z',
      revisions: [],
    },
  ];

  const videos: VideoItem[] = [
    {
      id: 'vid-1',
      title: '9分钟速出540宫格，AI漫剧制作高质量最强出图产能',
      slug: '540-grid-ai-comic-pipeline',
      summary:
        '实操演示如何在短时间内批量生成多宫格连贯分镜图，提升 AI 漫剧出图产能与镜头一致率（点击前往博客作者 B站主页）。',
      content:
        '本视频分享了 540 宫格高产能出图流程的核心参数配置与选图节奏。点击下方按钮将前往「博客作者」B站投稿空间（UID 公开示例）观看对应视频，也可在管理后台直接替换为精确单条 BV 链接。',
      coverUrl: '/covers/video-timeline.svg',
      platform: 'bilibili',
      externalUrl: 'https://www.bilibili.com/',
      playMode: 'external_link',
      videoCode: 'UID 公开示例',
      duration: '09:00',
      author: '博客作者',
      category: 'AI漫剧实战',
      tags: ['B站', 'AI漫剧', '540宫格'],
      status: 'published',
      featured: true,
      displayOrder: 1,
      publishedAt: '2026-11-11T12:00:00Z',
      updatedAt: '2026-11-11T12:00:00Z',
    },
    {
      id: 'vid-2',
      title: '25宫格 / 9宫格视角一致性分镜提示词实战分享',
      slug: '25-grid-consistency-prompts-demo',
      summary:
        '结合 NanoBanana Pro 与结构化提示词模板，演示多机位视角连贯性的控制方式（点击前往 B站 投稿列表）。',
      content:
        '适合配合本站「提示词工程」文章与飞书模板一起查阅，支持在后台直接更换为单条 BV 视频地址。',
      coverUrl: '/covers/video-workflow.svg',
      platform: 'bilibili',
      externalUrl: 'https://www.bilibili.com/',
      playMode: 'detail_then_external',
      videoCode: 'UID 公开示例',
      duration: '11:20',
      author: '博客作者',
      category: '提示词演示',
      tags: ['B站', '宫格分镜'],
      status: 'published',
      featured: true,
      displayOrder: 2,
      publishedAt: '2026-11-09T15:00:00Z',
      updatedAt: '2026-11-09T15:00:00Z',
    },
    {
      id: 'vid-3',
      title: 'Gribo 工作流演示：从剧本拆分到分镜图自动编排',
      slug: 'gribo-workflow-walkthrough',
      summary:
        '展示 Gribo 在分镜串联、提示词管理与成片准备中的日常工作流程，持续更新于博客作者 B站频道。',
      content:
        '完整收录于 B站 UP主「博客作者」投稿合集（共 23 个视频投稿，3 个专栏合集）。',
      coverUrl: '/covers/tutorial-toolkit.svg',
      platform: 'bilibili',
      externalUrl: 'https://www.bilibili.com/',
      playMode: 'external_link',
      videoCode: 'UID 公开示例',
      duration: '08:15',
      author: '博客作者',
      category: '工具演示',
      tags: ['B站', 'Gribo'],
      status: 'published',
      featured: true,
      displayOrder: 3,
      publishedAt: '2026-11-06T09:30:00Z',
      updatedAt: '2026-11-06T09:30:00Z',
    },
  ];

  const tutorials: TutorialItem[] = [
    {
      id: 'tut-1',
      title: '25 宫格 AI 漫剧分镜提示词配置步骤',
      slug: '25-grid-prompt-setup-guide',
      summary: '整理多宫格分镜生成的角色锚点写法、视角组合顺序与出图后裁切流程。',
      content: '按以下三步准备提示词结构，可大幅提升多镜头人物与场景一致性。',
      steps: [
        {
          title: '第一步：锁定人物特征与画风基准描述',
          detail: '将角色发型、服装细节与色调放在公共前缀中，避免跨镜头漂移。',
        },
        {
          title: '第二步：编排 9 / 25 宫格视角矩阵',
          detail: '依次指定中景确立镜头、正反打对话镜头与特写情绪镜头，形成可剪辑序列。',
        },
        {
          title: '第三步：结合 24 帧或 Gribo 完成提示词输出',
          detail: '将整理好的分镜结构导入工作流生成视频提示词，点击 B站视频索引查看实操演示。',
        },
      ],
      coverUrl: '/covers/tutorial-toolkit.svg',
      topic: 'AI漫剧分镜',
      difficulty: '实战',
      linkedProjectSlug: '24zhen',
      linkedVideoSlug: '540-grid-ai-comic-pipeline',
      category: '工作流指南',
      tags: ['宫格分镜', 'Gribo'],
      status: 'published',
      featured: true,
      displayOrder: 1,
      publishedAt: '2026-11-12T16:00:00Z',
      updatedAt: '2026-11-12T16:00:00Z',
    },
    {
      id: 'tut-2',
      title: '在后台快速录入 B站 BV 视频与飞书文档链接',
      slug: 'admin-bilibili-feishu-sync-guide',
      summary: '说明如何通过「后台配置」按钮一键维护你的 B站视频卡片、飞书知识库入口和单篇飞书原文链接。',
      content: '本站前后端已完整打通，无需修改代码即可在后台即时更新所有链接与内容。',
      steps: [
        {
          title: '第一步：点击顶部或工具栏「后台配置」登录',
          detail: '进入管理后台后，可在「网站设置」填入你的 B站主页链接与飞书知识库总入口。',
        },
        {
          title: '第二步：为每条视频粘贴精确 BV 链接与封面',
          detail: '在「视频」管理页编辑对应条目，将外部链接替换为具体的 bilibili.com/video/BV... 地址。',
        },
        {
          title: '第三步：在文章中关联飞书文档链接',
          detail: '新建或编辑文章时填写「飞书原文链接」，阅读页与预览窗格会自动显示直达飞书文档按钮。',
        },
      ],
      coverUrl: '/covers/editorial-architecture.svg',
      topic: '站点维护',
      difficulty: '入门',
      linkedVideoSlug: '25-grid-consistency-prompts-demo',
      category: '建站指南',
      tags: ['飞书', 'B站'],
      status: 'published',
      featured: true,
      displayOrder: 2,
      publishedAt: '2026-11-08T14:00:00Z',
      updatedAt: '2026-11-08T14:00:00Z',
    },
  ];

  const projects: ProjectItem[] = [
    {
      id: 'proj-gribo',
      name: 'Gribo AI 漫剧工作流',
      slug: 'gribo',
      summary: '北风参与开发的 AI 漫剧创作与多宫格分镜工作流工具，聚焦高产能出图与镜头连贯性。',
      content:
        '## 项目背景\n\nGribo 面向 AI 漫剧与动画创作者，围绕分镜拆解、视角一致性与批量出图提效打造。\n\n## 相关内容\n\n- B站实操演示：https://www.bilibili.com/\n- 站内配套文章：可在「文章专栏」中阅读完整工作流拆解',
      coverUrl: '/covers/video-workflow.svg',
      projectStatus: '持续更新',
      officialUrl: 'https://www.bilibili.com/',
      buttonLabel: '前往 B站看演示',
      isShowcaseOnly: false,
      category: 'AI 创作工具',
      status: 'published',
      featured: true,
      displayOrder: 1,
      publishedAt: '2026-11-12T08:00:00Z',
      updatedAt: '2026-11-12T08:00:00Z',
    },
    {
      id: 'proj-24zhen',
      name: '开源 24 帧（example.com）',
      slug: '24zhen',
      summary: '输入创意即可生成剧本、顺序分镜图与匹配视频提示词的工具项目；本站仅作项目展示，不开放下载。',
      content:
        '## 项目定位\n\n开源 24 帧是一个轻量 AI 剧本及分镜生成网站（https://example.com/）。在本博客中仅作为我的个人项目之一展示简介与官网入口。\n\n## 访问边界\n\n- 官方网站：https://example.com/\n- 本站仅展示介绍与教程索引，不提供站内文件下载',
      coverUrl: '/covers/project-24zhen.svg',
      projectStatus: '开源维护中',
      officialUrl: 'https://example.com/',
      buttonLabel: '访问 24 帧官网',
      isShowcaseOnly: true,
      category: '开源项目',
      status: 'published',
      featured: true,
      displayOrder: 2,
      publishedAt: '2026-11-10T08:00:00Z',
      updatedAt: '2026-11-10T08:00:00Z',
    },
  ];

  const resources: ResourceItem[] = [
    {
      id: 'res-1',
      name: '博客作者 B站视频空间',
      slug: 'beifeng-bilibili-space',
      summary: '收录 23 个实操视频与 3 个合集，涵盖 AI 漫剧、540宫格出图与 Gribo 教程。',
      iconUrl: '/covers/video-timeline.svg',
      category: '视频频道',
      externalUrl: 'https://www.bilibili.com/',
      sourceLabel: 'B站主页',
      buttonLabel: '打开 B站主页',
      status: 'published',
      featured: true,
      displayOrder: 1,
      updatedAt: '2026-11-12T08:00:00Z',
    },
    {
      id: 'res-2',
      name: '开源 24 帧官网',
      slug: '24zhen-official-site',
      summary: 'AI 剧本与分镜提示词生成工具站点（仅项目展示与官网直达）。',
      iconUrl: '/covers/project-24zhen.svg',
      category: '个人项目',
      externalUrl: 'https://example.com/',
      sourceLabel: 'example.com',
      buttonLabel: '访问官网',
      status: 'published',
      featured: true,
      displayOrder: 2,
      updatedAt: '2026-11-11T08:00:00Z',
    },
    {
      id: 'res-3',
      name: '飞书知识库专栏（可后台替换链接）',
      slug: 'feishu-knowledge-base',
      summary: '用于汇总长篇提示词模板与分镜文档；可在后台资源/设置中直接绑定你的飞书分享 URL。',
      iconUrl: '/covers/editorial-architecture.svg',
      category: '飞书文档',
      externalUrl: 'https://www.feishu.cn/',
      sourceLabel: '飞书文档',
      buttonLabel: '前往飞书',
      status: 'published',
      featured: true,
      displayOrder: 3,
      updatedAt: '2026-11-10T08:00:00Z',
    },
    {
      id: 'res-4',
      name: 'FFmpeg 音视频文档',
      slug: 'ffmpeg-docs',
      summary: '音视频剪辑、帧率抽取与多宫格切图批处理常用命令参考。',
      iconUrl: '/covers/tutorial-toolkit.svg',
      category: '开发工具',
      externalUrl: 'https://ffmpeg.org/documentation.html',
      sourceLabel: '技术手册',
      buttonLabel: '查阅文档',
      status: 'published',
      featured: true,
      displayOrder: 4,
      updatedAt: '2026-11-08T08:00:00Z',
    },
  ];

  const media: MediaItem[] = [
    {
      id: 'med-1',
      filename: 'video-workflow.svg',
      originalName: 'video-workflow.svg',
      url: '/covers/video-workflow.svg',
      alt: 'Gribo 漫剧工作流封面图',
      mimeType: 'image/svg+xml',
      size: 1710,
      uploadedAt: '2026-11-12T08:00:00Z',
    },
    {
      id: 'med-2',
      filename: 'video-timeline.svg',
      originalName: 'video-timeline.svg',
      url: '/covers/video-timeline.svg',
      alt: '540宫格分镜时间线封面图',
      mimeType: 'image/svg+xml',
      size: 1840,
      uploadedAt: '2026-11-11T08:00:00Z',
    },
    {
      id: 'med-3',
      filename: 'editorial-architecture.svg',
      originalName: 'editorial-architecture.svg',
      url: '/covers/editorial-architecture.svg',
      alt: '文章与结构设计封面图',
      mimeType: 'image/svg+xml',
      size: 1620,
      uploadedAt: '2026-11-10T08:00:00Z',
    },
    {
      id: 'med-4',
      filename: 'project-24zhen.svg',
      originalName: 'project-24zhen.svg',
      url: '/covers/project-24zhen.svg',
      alt: '开源 24 帧项目封面图',
      mimeType: 'image/svg+xml',
      size: 2048,
      uploadedAt: '2026-11-09T08:00:00Z',
    },
    {
      id: 'med-5',
      filename: 'tutorial-toolkit.svg',
      originalName: 'tutorial-toolkit.svg',
      url: '/covers/tutorial-toolkit.svg',
      alt: '教程与工具箱封面图',
      mimeType: 'image/svg+xml',
      size: 1580,
      uploadedAt: '2026-11-08T08:00:00Z',
    },
    {
      id: 'med-6',
      filename: 'contact-qr.svg',
      originalName: 'contact-qr.svg',
      url: '/covers/contact-qr.svg',
      alt: '北风博客联系二维码',
      mimeType: 'image/svg+xml',
      size: 1420,
      uploadedAt: '2026-11-08T08:00:00Z',
    },
  ];

  const taxonomies: TaxonomyItem[] = [
    { id: 'tax-1', name: '教程', slug: 'tutorial', description: '分步操作指南与工作流教程', type: 'category' },
    { id: 'tax-2', name: 'AI工作流', slug: 'ai-workflow', description: 'Gribo 与 AI 漫剧分镜流程笔记', type: 'category' },
    { id: 'tax-3', name: '提示词工程', slug: 'prompt-engineering', description: '多宫格与视角一致性提示词', type: 'category' },
    { id: 'tax-4', name: '项目记录', slug: 'project-notes', description: '24 帧等个人项目介绍与更新', type: 'category' },
    { id: 'tax-5', name: '建站记录', slug: 'site-notes', description: '博客交互与架构随笔', type: 'category' },
    { id: 'tax-6', name: '随笔', slug: 'notes', description: '日常随想与创作手账', type: 'category' },
    { id: 'tag-1', name: 'Gribo', slug: 'gribo', description: 'Gribo 工作流工具', type: 'tag' },
    { id: 'tag-2', name: '24帧', slug: '24zhen', description: '24 帧分镜工具', type: 'tag' },
    { id: 'tag-3', name: 'B站', slug: 'bilibili', description: 'Bilibili 视频内容', type: 'tag' },
    { id: 'tag-4', name: '宫格分镜', slug: 'grid-storyboard', description: '9宫格与25/540宫格分镜', type: 'tag' },
    { id: 'tag-5', name: '飞书', slug: 'feishu', description: '飞书文档关联', type: 'tag' },
  ];

  const friends: FriendLinkItem[] = [
    {
      id: 'fr-1',
      name: '24 帧官网 · example.com',
      url: 'https://example.com/',
      avatarUrl: '/covers/project-24zhen.svg',
      description: 'AI 剧本与顺序分镜提示词工具站，输入灵感到分镜序列。',
      tag: '工具项目',
      status: 'published',
      displayOrder: 1,
      updatedAt: '2026-11-12T08:00:00Z',
    },
    {
      id: 'fr-2',
      name: '博客作者 · B站创作空间',
      url: 'https://www.bilibili.com/',
      avatarUrl: '/covers/video-timeline.svg',
      description: 'UID 公开示例，分享 540 宫格、Gribo 与 AI 漫剧工作流视频。',
      tag: '视频频道',
      status: 'published',
      displayOrder: 2,
      updatedAt: '2026-11-11T08:00:00Z',
    },
    {
      id: 'fr-3',
      name: '飞书知识库专栏',
      url: 'https://www.feishu.cn/',
      avatarUrl: '/covers/editorial-architecture.svg',
      description: '提示词原表、镜头机位参数与团队协作笔记文档库。',
      tag: '文档笔记',
      status: 'published',
      displayOrder: 3,
      updatedAt: '2026-11-10T08:00:00Z',
    },
    {
      id: 'fr-4',
      name: 'FFmpeg 官方文档站',
      url: 'https://ffmpeg.org/documentation.html',
      avatarUrl: '/covers/tutorial-toolkit.svg',
      description: '音视频批处理、抽帧与多宫格拼接脚本必备参考文档。',
      tag: '技术参考',
      status: 'published',
      displayOrder: 4,
      updatedAt: '2026-11-08T08:00:00Z',
    },
  ];

  const selectDemo = <T extends { id: string; status: string; displayOrder: number; updatedAt: string }>(
    items: T[],
    limit: number,
  ) => sortByDisplayOrder(items.filter(item => item.status === 'published')).slice(0, limit).map(item => item.id);
  settings.homeSelection = {
    articles: selectDemo(articles, HOME_DISPLAY_LIMITS.articles),
    projects: selectDemo(projects, HOME_DISPLAY_LIMITS.projects),
    friends: selectDemo(friends, HOME_DISPLAY_LIMITS.friends),
  };

  return {
    version: 6,
    articles,
    videos,
    tutorials,
    projects,
    resources,
    friends,
    media,
    taxonomies,
    settings,
  };
}

export function loadDatabase(): DatabaseState {
  ensureDirectories();
  if (!fs.existsSync(DB_FILE)) {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseState;
    const hasLegacySeed =
      parsed?.settings?.basic?.siteName === '寸影' ||
      (parsed?.version ?? 1) < 2 ||
      parsed?.videos?.some((v) => v.externalUrl?.includes('BV1GJ411x7h7'));
    if (hasLegacySeed) {
      const fresh = createSeedDatabase();
      saveDatabase(fresh);
      return fresh;
    }
    let mutated = false;
    if (!Array.isArray(parsed.friends)) {
      const fresh = createSeedDatabase();
      parsed.friends = fresh.friends;
      mutated = true;
    }
    if (parsed.settings?.basic?.creatorBio?.includes('Gribo 的开发者之一')) {
      parsed.settings.basic.creatorBio = '恰似用星空煮酒，醉了满河星辰 ✨';
      mutated = true;
    }
    if ((parsed.version ?? 1) < 5) {
      const fresh = createSeedDatabase();
      if (!parsed.articles.some((a) => a.category === '教程')) {
        const tutorialSeed = fresh.articles.find((a) => a.category === '教程');
        if (tutorialSeed && !parsed.articles.some((a) => a.slug === tutorialSeed.slug)) {
          parsed.articles.push(tutorialSeed);
        }
      }
      parsed.settings.basic = {
        ...fresh.settings.basic,
        ...parsed.settings.basic,
        creatorHandle:
          parsed.settings.basic.creatorHandle === '博客作者 · UID 公开示例'
            ? '博客作者'
            : parsed.settings.basic.creatorHandle || fresh.settings.basic.creatorHandle,
        creatorUid: parsed.settings.basic.creatorUid || fresh.settings.basic.creatorUid,
        creatorAvatarUrl:
          parsed.settings.basic.creatorAvatarUrl || fresh.settings.basic.creatorAvatarUrl,
        cardStatusText: parsed.settings.basic.cardStatusText || fresh.settings.basic.cardStatusText,
        creatorMood: parsed.settings.basic.creatorMood || fresh.settings.basic.creatorMood,
        bilibiliTitle: parsed.settings.basic.bilibiliTitle || fresh.settings.basic.bilibiliTitle,
        bilibiliSubtitle:
          parsed.settings.basic.bilibiliSubtitle || fresh.settings.basic.bilibiliSubtitle,
        qqCardTitle: parsed.settings.basic.qqCardTitle || fresh.settings.basic.qqCardTitle,
        qqCardSubtitle: parsed.settings.basic.qqCardSubtitle || fresh.settings.basic.qqCardSubtitle,
        heroBannerUrl: parsed.settings.basic.heroBannerUrl || fresh.settings.basic.heroBannerUrl,
      };
      parsed.settings.contact = {
        ...fresh.settings.contact,
        ...parsed.settings.contact,
        qqModalTitle: parsed.settings.contact.qqModalTitle || fresh.settings.contact.qqModalTitle,
      };
      parsed.settings.nav = fresh.settings.nav;
      parsed.settings.homeModules = fresh.settings.homeModules;
      parsed.taxonomies = fresh.taxonomies;
      parsed.version = 5;
      mutated = true;
    }
    if ((parsed.version ?? 1) < 6 || parsed.settings?.footer?.copyright === '© 2026 北风博客 · 博客作者') {
      if (!parsed.settings.footer || parsed.settings.footer.copyright === '© 2026 北风博客 · 博客作者') {
        parsed.settings.footer = {
          ...(parsed.settings.footer || {}),
          copyright: '© 北风博客',
          beian: parsed.settings.footer?.beian ?? '',
          showAboutLink: parsed.settings.footer?.showAboutLink ?? true,
          showAdminLink: parsed.settings.footer?.showAdminLink ?? true,
        };
      }
      parsed.version = 6;
      mutated = true;
    }
    if (!parsed.settings?.appearance) {
      parsed.settings.appearance = { ...DEFAULT_SITE_APPEARANCE };
      mutated = true;
    } else {
      parsed.settings.appearance = normalizeAppearanceSettings(parsed.settings.appearance);
    }
    parsed.articleCategories = collectArticleCategories(parsed);
    const legacyProjectModule = parsed.settings.homeModules?.find(
      (module) => module.id === 'projects' && module.title === '个人项目'
    );
    if (legacyProjectModule) legacyProjectModule.title = '相关项目';
    const beian = parsed.settings.footer?.beian;
    if (beian === '个人内容工作台与资源目录' || beian === '二次元与个人创作手账') {
      parsed.settings.footer.beian = '';
    }
    if (mutated) {
      saveDatabase(parsed);
    }
    return parsed;
  } catch {
    const seed = createSeedDatabase();
    saveDatabase(seed);
    return seed;
  }
}

export function saveDatabase(db: DatabaseState): void {
  ensureDirectories();
  db.articleCategories = collectArticleCategories(db);
  const tempFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}
