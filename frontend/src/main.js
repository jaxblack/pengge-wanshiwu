// 鹏哥万事屋 — 前端入口
// 负责：留言板表单提交 + 列表渲染。
// 后端契约（前端先按约定调用，未上线时降级到本地 mock）：
//   GET  /api/messages          -> { items: Message[] }   只返回 approved
//   POST /api/messages          body: { nick, content }   返回 201 即视为提交成功
//
// Message: { id: string|number, nick: string, content: string, created_at?: string }

const API_BASE = '/api';

// ---------- 本地 mock（接口不通时降级用） ----------
const MOCK_MESSAGES = [
  {
    id: 'm-001',
    nick: '小野',
    content: '路过留个名，祝万事屋生意兴隆。',
    created_at: '2026-05-12T09:20:00+08:00',
  },
  {
    id: 'm-002',
    nick: '阿青',
    content: '看起来很安静，喜欢这种留白。',
    created_at: '2026-05-21T22:10:00+08:00',
  },
  {
    id: 'm-003',
    nick: '匿名',
    content: '希望能多更新一些经历，慢慢看。',
    created_at: '2026-06-02T15:48:00+08:00',
  },
];

// 兜底的内存副本：POST 失败 / 接口不通时，把新留言塞进来本地展示
let localFallback = [...MOCK_MESSAGES];
let usingFallback = false;

// ---------- 工具 ----------
function $(sel, root = document) {
  return root.querySelector(sel);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ---------- 渲染 ----------
function renderMessages(items) {
  const list = $('#msg-list');
  if (!list) return;
  if (!items || items.length === 0) {
    list.innerHTML = '<li class="msg-list__empty">还没有留言，做第一个落款的人。</li>';
    return;
  }
  list.innerHTML = items
    .map(
      (m) => `
      <li class="msg-card">
        <div class="msg-card__head">
          <span class="msg-card__nick">${escapeHtml(m.nick || '匿名')}</span>
          <span class="msg-card__date">${escapeHtml(formatDate(m.created_at))}</span>
        </div>
        <p class="msg-card__body">${escapeHtml(m.content || '')}</p>
      </li>`,
    )
    .join('');
}

function setHint(text, kind = 'info') {
  const el = $('#msg-form-hint');
  if (!el) return;
  el.textContent = text;
  el.dataset.kind = kind;
}

// ---------- 数据 ----------
async function fetchMessages() {
  try {
    const res = await fetch(`${API_BASE}/messages`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const items = Array.isArray(data) ? data : data.items || [];
    usingFallback = false;
    return items;
  } catch (err) {
    usingFallback = true;
    console.warn('[messages] GET 失败，降级到本地 mock：', err);
    return localFallback;
  }
}

async function submitMessage(payload) {
  try {
    const res = await fetch(`${API_BASE}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { ok: true, fallback: false };
  } catch (err) {
    console.warn('[messages] POST 失败，本地暂存：', err);
    localFallback = [
      {
        id: `local-${Date.now()}`,
        nick: payload.nick,
        content: payload.content,
        created_at: new Date().toISOString(),
      },
      ...localFallback,
    ];
    usingFallback = true;
    return { ok: true, fallback: true };
  }
}

// ---------- 事件 ----------
function bindForm() {
  const form = $('#msg-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nick = $('#msg-nick').value.trim();
    const content = $('#msg-content').value.trim();
    if (!nick || !content) {
      setHint('昵称和内容都不能为空。', 'error');
      return;
    }
    const btn = $('#msg-submit');
    btn.disabled = true;
    setHint('提交中…', 'info');
    const r = await submitMessage({ nick, content });
    btn.disabled = false;
    if (r.ok && !r.fallback) {
      setHint('已提交，等待屋主过审后展示。', 'ok');
      form.reset();
      const items = await fetchMessages();
      renderMessages(items);
    } else if (r.ok && r.fallback) {
      setHint('后端暂不可用，已在本机暂存预览。', 'warn');
      form.reset();
      renderMessages(localFallback);
    } else {
      setHint('提交失败，请稍后再试。', 'error');
    }
  });
}

// ---------- 启动 ----------
async function boot() {
  bindForm();
  const items = await fetchMessages();
  renderMessages(items);
  if (usingFallback) {
    setHint('当前为离线预览模式（后端未连接）。', 'warn');
  }
}

document.addEventListener('DOMContentLoaded', boot);
