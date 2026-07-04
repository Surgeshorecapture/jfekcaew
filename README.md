# iCloud Mail Viewer

打开网页即可查看 iCloud 邮箱（@icloud.com）收件箱的最新邮件。基于官方 IMAP 接口（`imap.mail.me.com:993`）+ App 专用密码，无封号风险。

## 使用方法

1. 在 https://account.apple.com（登录后 → 登录与安全 → App 专用密码）生成一个 App 专用密码。
2. 复制 `.env.example` 为 `.env`，填入邮箱地址和 App 专用密码。
3. 复制 `users.example.json` 为 `users.json`，配置用户：每个用户有用户名、密码和分配的别名邮箱列表，登录后只能看到发往自己别名的邮件；`"aliases": ["*"]` 表示可以看到全部邮件。
4. 安装依赖并启动：

```bash
npm install
npm start
```

5. 打开 http://localhost:3000 即可看到最新 20 封邮件，点击可查看正文。

## 密码哈希

`users.json` 中的密码默认为明文。部署前建议运行以下命令将密码替换为 bcrypt 哈希，提高安全性：

```bash
node hash-passwords.js
```

运行后 `users.json` 中的密码会被原地替换为 `$2b$...` 格式的哈希值。服务器登录时会自动检测密码格式（明文或哈希），两种都兼容。

## HTTPS 支持

服务器支持自动启用 HTTPS。只需将 SSL 证书和私钥放在项目目录下：

```bash
# 方式一：自签名证书（开发/测试用）
openssl req -x509 -newkey rsa:2048 -keyout key.pem -out cert.pem -days 365 -nodes -subj "/CN=localhost"

# 方式二：Let's Encrypt 正式证书（推荐生产环境）
# 将 cert.pem 和 key.pem 指向实际证书路径，在 .env 中配置：
# SSL_CERT=/etc/letsencrypt/live/yourdomain.com/fullchain.pem
# SSL_KEY=/etc/letsencrypt/live/yourdomain.com/privkey.pem
```

如果项目目录下存在 `cert.pem` 和 `key.pem`（或 `.env` 中配置了 `SSL_CERT` / `SSL_KEY`），服务器自动以 HTTPS 启动；否则回退到 HTTP。

**生产环境推荐**：使用 nginx 反向代理 + Let's Encrypt，nginx 配置示例：

```nginx
server {
    listen 443 ssl;
    server_name yourdomain.com;
    ssl_certificate     /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
server {
    listen 80;
    server_name yourdomain.com;
    return 301 https://$host$request_uri;
}
```

## 技术栈

- 后端：Node.js + Express + [imapflow](https://imapflow.com/)（IMAP 客户端）+ mailparser + bcryptjs
- 前端：纯 HTML/CSS/JS，无框架

## API

- `POST /api/login` — 登录（用户名 + 密码）
- `POST /api/logout` — 登出
- `GET /api/me` — 当前登录用户信息
- `GET /api/messages?limit=20` — 收件箱最新邮件列表（主题、发件人、时间、已读状态）
- `GET /api/messages/:uid` — 单封邮件正文（HTML 或纯文本）
