require('dotenv').config();
const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');

const app = express();
const PORT = process.env.PORT || 3000;
const USERS_FILE = path.join(__dirname, 'users.json');

function loadUsers() {
  return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
}

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, maxAge: 7 * 24 * 3600 * 1000 },
  })
);
app.use(express.static('public'));

function createClient() {
  return new ImapFlow({
    host: 'imap.mail.me.com',
    port: 993,
    secure: true,
    auth: {
      user: process.env.ICLOUD_EMAIL,
      pass: process.env.ICLOUD_APP_PASSWORD,
    },
    logger: false,
  });
}

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: '未登录' });
  next();
}

function userAliases(req) {
  return (req.session.aliases || []).map((a) => a.toLowerCase());
}

function canSee(aliases, recipients) {
  if (aliases.includes('*')) return true;
  return recipients.some((r) => aliases.includes(r));
}

function envelopeRecipients(envelope) {
  return [...(envelope.to || []), ...(envelope.cc || [])]
    .map((a) => (a.address || '').toLowerCase())
    .filter(Boolean);
}

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  let users;
  try {
    users = loadUsers();
  } catch {
    return res.status(500).json({ error: '服务器缺少 users.json 配置' });
  }
  const u = users[username];
  if (!u) return res.status(401).json({ error: '用户名或密码错误' });
  const match = /^\$2[aby]\$/.test(u.password)
    ? bcrypt.compareSync(password, u.password)
    : u.password === password;
  if (!match) return res.status(401).json({ error: '用户名或密码错误' });
  req.session.user = username;
  req.session.aliases = u.aliases || [];
  res.json({ user: username, aliases: u.aliases });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

app.get('/api/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ error: '未登录' });
  res.json({ user: req.session.user, aliases: req.session.aliases });
});

app.get('/api/messages', requireLogin, async (req, res) => {
  if (!process.env.ICLOUD_EMAIL || !process.env.ICLOUD_APP_PASSWORD) {
    return res.status(500).json({ error: '请在 .env 中配置 ICLOUD_EMAIL 和 ICLOUD_APP_PASSWORD' });
  }
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);
  const aliases = userAliases(req);
  const client = createClient();
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const total = client.mailbox.exists;
      if (total === 0) return res.json({ mailbox: 'INBOX', total: 0, messages: [] });
      const start = Math.max(1, total - limit + 1);
      const messages = [];
      for await (const msg of client.fetch(`${start}:${total}`, { envelope: true, flags: true, uid: true })) {
        const recipients = envelopeRecipients(msg.envelope);
        if (!canSee(aliases, recipients)) continue;
        messages.push({
          uid: msg.uid,
          subject: msg.envelope.subject || '(无主题)',
          from: msg.envelope.from?.map((a) => a.name || a.address).join(', ') || '',
          fromAddress: msg.envelope.from?.map((a) => a.address).join(', ') || '',
          to: recipients,
          date: msg.envelope.date,
          seen: msg.flags.has('\\Seen'),
        });
      }
      messages.sort((a, b) => new Date(b.date) - new Date(a.date));
      res.json({ mailbox: 'INBOX', total, messages });
    } finally {
      lock.release();
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await client.logout().catch(() => {});
  }
});

app.get('/api/messages/:uid', requireLogin, async (req, res) => {
  const aliases = userAliases(req);
  const client = createClient();
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const meta = await client.fetchOne(req.params.uid, { envelope: true }, { uid: true });
      if (!meta || !canSee(aliases, envelopeRecipients(meta.envelope))) {
        return res.status(403).json({ error: '无权查看该邮件' });
      }
      const { content } = await client.download(req.params.uid, undefined, { uid: true });
      const parsed = await simpleParser(content);
      res.json({
        subject: parsed.subject,
        from: parsed.from?.text,
        to: parsed.to?.text,
        date: parsed.date,
        html: parsed.html || null,
        text: parsed.text || '',
      });
    } finally {
      lock.release();
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await client.logout().catch(() => {});
  }
});

const SSL_CERT = process.env.SSL_CERT || path.join(__dirname, 'cert.pem');
const SSL_KEY = process.env.SSL_KEY || path.join(__dirname, 'key.pem');

if (fs.existsSync(SSL_CERT) && fs.existsSync(SSL_KEY)) {
  const httpsServer = https.createServer(
    { cert: fs.readFileSync(SSL_CERT), key: fs.readFileSync(SSL_KEY) },
    app
  );
  httpsServer.listen(PORT, () =>
    console.log(`iCloud Mail Viewer running at https://localhost:${PORT}`)
  );
} else {
  app.listen(PORT, () =>
    console.log(`iCloud Mail Viewer running at http://localhost:${PORT} (无 SSL 证书，使用 HTTP)`)
  );
}
