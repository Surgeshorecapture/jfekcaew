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

4. 打开 http://localhost:3000 即可看到最新 20 封邮件，点击可查看正文。

## 技术栈

- 后端：Node.js + Express + [imapflow](https://imapflow.com/)（IMAP 客户端）+ mailparser
- 前端：纯 HTML/CSS/JS，无框架

## API

- `GET /api/messages?limit=20` — 收件箱最新邮件列表（主题、发件人、时间、已读状态）
- `GET /api/messages/:uid` — 单封邮件正文（HTML 或纯文本）
