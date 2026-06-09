// 鹏哥万事屋 — 前端入口
// 负责：需求留言表单提交 + 已审核需求 / 屋主回复的列表渲染。
//
// 后端契约（与 backend/server.js 一致）：
//   GET  /api/messages                -> Message[]    只返回 approved
//   POST /api/messages   body: { nickname, content }  201 创建 pending
//
// Message: {
//   id: number, nickname: string, content: string,
//   created_at: string,
//   admin_reply?: string | null     // 屋主回复（可能尚未返回 —— 后端 GET 当前未带）
// }
//
// API 地址来源（优先级从高到低）：
//   1. import.meta.env.VITE_API_BASE  —— 构建时 .env 注入
//   2. window.__API_BASE__            —— 运行时 index.html 注入
//   3. '/api'                         —— 同源相对路径（默认）

const API_BASE = (() => {
  try {
    if (import.meta && import.meta.env && import.meta.env.VITE_API_BASE) {
      return String(import.meta.env.VITE_API_BASE).replace(/\/+$/, '');
    }
  } catch (_) {
    /* no-op */
  }
  if (typeof window !== 'undefined' && window.__API_BASE__) {
    return String(window.__API_BASE__).replace(/\/+$/, '');
  }
  return '/api';
})();

// ---------- 本地 mock（接口不通时降级用） ----------
const MOCK_MESSAGES = [
  {
    id: 'm-001',
    nickname: '小野',
    content: '路过留个名，祝万事屋生意兴隆。',
    created_at: '2026-05-12T09:20:00+08:00',
    admin_reply: '多谢光顾，茶水自取。',
  },
  {
    id: 'm-002',
    nickname: '阿青',
    content: '想委托一件小事：帮忙把旧博客搬到新域名。',
    created_at: '2026-05-21T22:10:00+08:00',
    admin_reply: '收到，周末挑个晴天动手，搞定再回信。',
  },
  {
    id: 'm-003',
    nickname: '匿名',
    content: '希望能多更新一些经历，慢慢看。',
    created_at: '2026-06-02T15:48:00+08:00',
    admin_reply: null,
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
    list.innerHTML = '<li class="msg-list__empty">还没有委托，做第一个落款的人。</li>';
    return;
  }
  list.innerHTML = items
    .map((m) => {
      const reply = m.admin_reply && String(m.admin_reply).trim();
      const replyHtml = reply
        ? `
        <div class="msg-card__reply" aria-label="屋主回复">
          <span class="msg-card__reply-tag">屋主回复</span>
          <p class="msg-card__reply-body">${escapeHtml(reply)}</p>
        </div>`
        : '';
      return `
      <li class="msg-card">
        <div class="msg-card__head">
          <span class="msg-card__nick">${escapeHtml(m.nickname || m.nick || '匿名')}</span>
          <span class="msg-card__date">${escapeHtml(formatDate(m.created_at))}</span>
        </div>
        <p class="msg-card__body">${escapeHtml(m.content || '')}</p>
        ${replyHtml}
      </li>`;
    })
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
    if (!res.ok) {
      // 尝试解析后端的结构化错误，便于提示用户
      let msg = `HTTP ${res.status}`;
      try {
        const j = await res.json();
        if (j && (j.message || j.error)) {
          msg = `${j.error || 'error'}: ${j.message || ''}`.trim();
        }
      } catch (_) {
        /* ignore */
      }
      throw new Error(msg);
    }
    return { ok: true, fallback: false };
  } catch (err) {
    console.warn('[messages] POST 失败，本地暂存：', err);
    localFallback = [
      {
        id: `local-${Date.now()}`,
        nickname: payload.nickname,
        content: payload.content,
        created_at: new Date().toISOString(),
        admin_reply: null,
      },
      ...localFallback,
    ];
    usingFallback = true;
    return { ok: true, fallback: true, reason: err && err.message };
  }
}

// ---------- 事件 ----------
function bindForm() {
  const form = $('#msg-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nickname = $('#msg-nick').value.trim();
    const content = $('#msg-content').value.trim();
    if (!nickname || !content) {
      setHint('称呼和内容都不能为空。', 'error');
      return;
    }
    const btn = $('#msg-submit');
    btn.disabled = true;
    setHint('提交中…', 'info');
    const r = await submitMessage({ nickname, content });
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
