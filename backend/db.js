// JSON-file storage layer for 鹏哥万事屋 backend.
//
// 替换了原来的 better-sqlite3 实现。所有数据存在单一 JSON 文件里
// (默认: backend/data/store.json)，每次写操作 atomic-write (tmp → rename)。
// 适合本项目的体量（个人留言板），无外部依赖。
//
// Schema (in-memory shape):
//   {
//     "messages": [
//       { id, nickname, content, ip, status, admin_reply,
//         created_at, reviewed_at, reviewed_by }
//     ],
//     "banned_ips": [
//       { ip, reason, created_at }
//     ],
//     "next_id": 1
//   }
//
// status ∈ { 'pending' | 'approved' | 'rejected' | 'deleted' }

'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const DATA_DIR = path.join(__dirname, 'data');
const DEFAULT_DB_PATH = path.join(DATA_DIR, 'store.json');
const DB_PATH = process.env.DB_PATH || DEFAULT_DB_PATH;

const ALLOWED_STATUS = new Set(['pending', 'approved', 'rejected', 'deleted']);

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function emptyState() {
  return { messages: [], banned_ips: [], next_id: 1 };
}

function loadState() {
  try {
    if (!fs.existsSync(DB_PATH)) return emptyState();
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    if (!raw.trim()) return emptyState();
    const parsed = JSON.parse(raw);
    return {
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      banned_ips: Array.isArray(parsed.banned_ips) ? parsed.banned_ips : [],
      next_id: Number.isInteger(parsed.next_id) && parsed.next_id > 0 ? parsed.next_id : 1,
    };
  } catch (err) {
    // 损坏的文件：备份并重建空 store，避免启动直接挂掉。
    try {
      const backup = `${DB_PATH}.corrupt.${Date.now()}`;
      fs.renameSync(DB_PATH, backup);
      // eslint-disable-next-line no-console
      console.error(`[db] store.json corrupt; backed up to ${backup}: ${err.message}`);
    } catch (_) {
      // ignore
    }
    return emptyState();
  }
}

function saveState(state) {
  ensureDir(DB_PATH);
  const tmp = path.join(
    path.dirname(DB_PATH),
    `.store.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`,
  );
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

// 单进程内的内存态。Express 单进程模型下这是安全的。
ensureDir(DB_PATH);
let state = loadState();

function persist() {
  saveState(state);
}

// ---------- messages ----------

function insertMessage({ nickname, content, ip, status = 'pending' }) {
  const id = state.next_id;
  state.next_id += 1;
  const row = {
    id,
    nickname: String(nickname || ''),
    content: String(content || ''),
    ip: ip || null,
    status: ALLOWED_STATUS.has(status) ? status : 'pending',
    admin_reply: null,
    created_at: new Date().toISOString(),
    reviewed_at: null,
    reviewed_by: null,
  };
  state.messages.push(row);
  persist();
  return row;
}

function getById(id) {
  const numId = parseInt(id, 10);
  return state.messages.find((m) => m.id === numId) || null;
}

function listByStatus(status, limit = 100) {
  const lim = Math.max(1, Math.min(parseInt(limit, 10) || 100, 1000));
  return state.messages
    .filter((m) => m.status === status)
    .slice()
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .slice(0, lim);
}

function listAll(limit = 500) {
  const lim = Math.max(1, Math.min(parseInt(limit, 10) || 500, 5000));
  return state.messages
    .slice()
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .slice(0, lim);
}

function listApproved(limit = 100) {
  return listByStatus('approved', limit);
}

function updateStatus(id, newStatus, reviewedBy = 'admin') {
  if (!ALLOWED_STATUS.has(newStatus)) {
    throw new Error(`invalid status: ${newStatus}`);
  }
  const m = getById(id);
  if (!m) return { changes: 0 };
  m.status = newStatus;
  m.reviewed_at = new Date().toISOString();
  m.reviewed_by = reviewedBy;
  persist();
  return { changes: 1, row: m };
}

function updateReply(id, reply) {
  const m = getById(id);
  if (!m) return { changes: 0 };
  m.admin_reply = reply == null ? null : String(reply);
  persist();
  return { changes: 1, row: m };
}

function deleteMessage(id) {
  return updateStatus(id, 'deleted', 'admin').changes;
}

function countRecentByIp(ip, sinceIso) {
  if (!ip) return 0;
  return state.messages.filter((m) => m.ip === ip && m.created_at >= sinceIso).length;
}

// ---------- banned ips ----------

function isBanned(ip) {
  if (!ip) return false;
  return state.banned_ips.some((b) => b.ip === ip);
}

function getBan(ip) {
  if (!ip) return null;
  return state.banned_ips.find((b) => b.ip === ip) || null;
}

function listBans() {
  return state.banned_ips
    .slice()
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

function banIp(ip, reason = '') {
  if (!ip) throw new Error('ip required');
  const existing = getBan(ip);
  if (existing) {
    existing.reason = String(reason || '');
    existing.created_at = new Date().toISOString();
  } else {
    state.banned_ips.push({
      ip: String(ip),
      reason: String(reason || ''),
      created_at: new Date().toISOString(),
    });
  }
  persist();
  return getBan(ip);
}

function unbanIp(ip) {
  if (!ip) return { changes: 0 };
  const before = state.banned_ips.length;
  state.banned_ips = state.banned_ips.filter((b) => b.ip !== ip);
  const changed = before !== state.banned_ips.length;
  if (changed) persist();
  return { changes: changed ? 1 : 0 };
}

// ---------- testing helpers ----------

function _reset() {
  state = emptyState();
  persist();
}

function _path() {
  return DB_PATH;
}

module.exports = {
  // messages
  insertMessage,
  getById,
  listByStatus,
  listAll,
  listApproved,
  updateStatus,
  updateReply,
  deleteMessage,
  countRecentByIp,
  // bans
  isBanned,
  getBan,
  listBans,
  banIp,
  unbanIp,
  // helpers
  ALLOWED_STATUS,
  DB_PATH,
  _reset,
  _path,
};
