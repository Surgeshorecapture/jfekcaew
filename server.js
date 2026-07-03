require('dotenv').config();
const express = require('express');
const { ImapFlow } = require('imapflow');
const { simpleParser } = require('mailparser');

const app = express();
const PORT = process.env.PORT || 3000;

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

app.get('/api/messages', async (req, res) => {
  if (!process.env.ICLOUD_EMAIL || !process.env.ICLOUD_APP_PASSWORD) {
    return res.status(500).json({ error: '请在 .env 中配置 ICLOUD_EMAIL 和 ICLOUD_APP_PASSWORD' });
  }
  const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);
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
        messages.push({
          uid: msg.uid,
          subject: msg.envelope.subject || '(无主题)',
          from: msg.envelope.from?.map((a) => a.name || a.address).join(', ') || '',
          fromAddress: msg.envelope.from?.map((a) => a.address).join(', ') || '',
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

app.get('/api/messages/:uid', async (req, res) => {
  const client = createClient();
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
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

app.listen(PORT, () => console.log(`iCloud Mail Viewer running at http://localhost:${PORT}`));
