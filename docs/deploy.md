# 从 GitHub 部署北风博客

这个流程适用于 Linux 服务器。Express 提供后台登录、文章保存和访问统计，服务器上的 `data/` 和 `uploads/` 保存内容及媒体文件。[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) 只托管静态文件，完整博客需要持续运行 Node.js 进程。

## 1. 准备服务器

- 准备支持 systemd 的 Linux 服务器，安装 Git、[Node.js 24（含 npm）](https://nodejs.org/en/download) 和 [Caddy](https://caddyserver.com/docs/install)。
- 将域名解析到服务器，开放 HTTPS 所需的 TCP 80 和 443 端口。
- 使用 `node --version` 和 `npm --version` 确认 Node.js 和 npm 已在服务器上安装。下面的示例使用专用账号 `beifeng`，它需要能够运行系统范围安装的 Node.js 和 npm。

## 2. 下载并初始化

下面以首个版本为例。部署更新版时，把 `v1.0.0` 换成 [Releases](https://github.com/Gm200215/beifeng-blog/releases/latest) 上对应的版本号。

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin beifeng
sudo install -d -o beifeng -g beifeng /opt/beifeng-blog
sudo -u beifeng -H git clone --branch v1.0.0 https://github.com/Gm200215/beifeng-blog.git /opt/beifeng-blog
cd /opt/beifeng-blog
sudo -u beifeng -H npm ci
sudo -u beifeng -H node scripts/init-config.mjs
sudo -u beifeng -H npm run build
```

也可以从 Release 下载 `beifeng-blog-v1.0.0.zip`，在空的 `/opt/beifeng-blog` 内解压，确保文件归 `beifeng` 账号所有，再从 `npm ci` 继续。Release 同时提供 SHA-256 校验文件。

打开 `.env.local` 查看后台入口和登录凭据。初始化脚本只在文件不存在时生成随机值。将文件保存在部署服务器上。

## 3. 让服务持续运行

先用 `sudo -u beifeng -H sh -c 'command -v node'` 查看 Node.js 的绝对路径。将以下内容保存为 `/etc/systemd/system/beifeng-blog.service`。按查询结果调整 `ExecStart` 中的 `/usr/bin/node`。

```ini
[Unit]
Description=Beifeng Blog
After=network.target

[Service]
Type=simple
User=beifeng
Group=beifeng
WorkingDirectory=/opt/beifeng-blog
Environment=NODE_ENV=production
ExecStart=/usr/bin/node /opt/beifeng-blog/server.ts
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now beifeng-blog
curl -fsS -o /dev/null http://127.0.0.1:3000/
```

如需查看启动错误，运行 `sudo journalctl -u beifeng-blog -n 50 --no-pager`。

## 4. 配置域名和 HTTPS

将下列站点块添加到 `/etc/caddy/Caddyfile`，把 `blog.example.com` 改成你的域名。服务器已有其他站点时保留原来的配置。

```caddyfile
blog.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

DNS、证书签发和 80/443 端口均正常时，Caddy 会自动启用 HTTPS。用浏览器打开你的站点，确认首页、文章页和图片能够加载，再访问「域名 + `ADMIN_PATH`」登录后台。可以试发一篇草稿，检查保存和重新打开是否正常。

## 5. 备份和升级

升级前备份 `.env.local`、`data/` 和 `uploads/`，其中包括后台配置、文章、访问统计和上传媒体。先记录当前版本号，停止服务后再做备份。

从 Git 克隆的安装可以在 `/opt/beifeng-blog` 按下面的方式升级。将 `新版本标签` 替换成 [Releases](https://github.com/Gm200215/beifeng-blog/releases) 中要安装的版本。

```bash
cd /opt/beifeng-blog
sudo -u beifeng -H git fetch origin --tags
sudo systemctl stop beifeng-blog
# 先将 .env.local、data/、uploads/ 备份到部署目录之外。
sudo -u beifeng -H git switch --detach 新版本标签
sudo -u beifeng -H npm ci
sudo -u beifeng -H npm run build
sudo systemctl start beifeng-blog
```

ZIP 安装可以在新目录构建新版本，把上述备份复制进去，再将 systemd 的工作目录和入口切换过去。升级后重新检查首页、登录、文章和媒体文件。需要回滚时切回之前的版本，并恢复与它配套的备份。
