#!/usr/bin/env node
/**
 * 将 users.json 中的明文密码替换为 bcrypt 哈希。
 * 用法: node hash-passwords.js
 * 已经是 $2a$/$2b$ 开头的密码会被跳过。
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const USERS_FILE = path.join(__dirname, 'users.json');
const users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));

let changed = 0;
for (const [name, cfg] of Object.entries(users)) {
  if (cfg.password && !/^\$2[aby]\$/.test(cfg.password)) {
    cfg.rawPassword = cfg.rawPassword || cfg.password;
    cfg.password = bcrypt.hashSync(cfg.password, 10);
    changed++;
    console.log(`  hashed: ${name}`);
  }
}

if (changed === 0) {
  console.log('所有密码已是哈希格式，无需处理。');
} else {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2) + '\n');
  console.log(`已将 ${changed} 个明文密码替换为 bcrypt 哈希。`);
}
