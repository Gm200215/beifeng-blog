# 北风博客

用 React、Vite 和 Express 构建的个人博客。包含文章、项目和友链页面，以及独立的内容管理后台。

[下载稳定版](https://github.com/Gm200215/beifeng-blog/releases/latest) · [服务器部署教程](docs/deploy.md) · [功能截图](#功能截图)

![北风博客首页，展示个人资料、横幅和最新文章](docs/images/home.webp)

## 功能截图

| 文章阅读 | 内容管理 |
| --- | --- |
| [![文章阅读页](docs/images/article.webp)](docs/images/article.webp) | [![后台文章编辑器](docs/images/admin.webp)](docs/images/admin.webp) |
| 分享标题与短链，收藏文章 | 富文本编辑、分类、回收站和阅读统计 |

后台可配置站点主题、首页内容及其顺序、头像、背景和页脚备案号。截图来自公开版的本地演示数据。

## 在本地运行

安装 [Node.js 24](https://nodejs.org/en/download) 和 npm。下载并解压 Release 中的 ZIP，或者克隆仓库：

```bash
git clone https://github.com/Gm200215/beifeng-blog.git
cd beifeng-blog
npm ci
node scripts/init-config.mjs
npm run dev
```

- 博客首页为 `http://127.0.0.1:3000/`。
- 在本机查看 `.env.local`，将 `ADMIN_PATH` 拼接到站点地址后打开后台，再使用其中的 `ADMIN_USER` 和 `ADMIN_PASS` 登录。
- 首次启动会创建演示内容。进入「UI 管理 → 首页 → 首页陈列」可以重新选择和排序文章、项目和友链。
- 从飞书粘贴可保留常见富文本格式。需要登录才能访问的图片请先上传到博客媒体库。

## 部署与维护

阅读[服务器部署教程](docs/deploy.md)，按步骤从 GitHub 下载、构建并配置 HTTPS。部署和更新时请保留 `.env.local`、`data/` 与 `uploads/`。

```bash
npm run lint
node --import tsx --test src/lib/validation.test.ts
npm run build
```

## 许可

源码公开供查看。仓库目前未附带开源许可证，复制、修改、分发或部署前请取得相应授权。第三方依赖沿用各自的许可证。
