// 鹏哥万事屋 — admin 前端入口（原生 JS，不引入框架）。
// 三个屏：登录 / 留言列表（按 tab 切状态）/ 封禁 IP 列表（在同一页底部）。

import { makeClient, AuthError, ApiError } from './api.js';

const STORAGE_KEY = 'pengge.admin.token';
const STATUS_TABS = [
  { key: 'pending', label: '待审核' },
  { key: 'approved', label: '已通过' },
  { key: 'rejected', label: '已驳回' },
  { key: 'deleted', label: '已删除' },
];

const root = document.getElementById('app');
let state = {
  token: localStorage.getItem(STORAGE_KEY) || '',
  loggedIn: false,
  loginErr: '',
  currentTab: 'pending',
  messages: [],
  bannedIps: [],
  loading: false,
  modal: null, // { kind: 'reply'|'ban', ... }
};

let client = null;

// ---------------- helpers ----------------

function setState(patch) {
  state = { ...state, ...patch };
  render();
}

function fmtTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const pad = (n) => String(n).padStart(2, '0');
    return (
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
      `${pad(d.getHours())}:${pad(d.getMinutes())}`
    );
  } catch {
    return iso;
  }
}

function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showToast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

async function guard(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) {
      logout('登录已失效，请重新输入 token');
      return null;
    }
    if (e instanceof ApiError) {
      showToast(`请求失败：${e.message}`, 'err');
    } else {
      showToast(`错误：${e && e.message ? e.message : e}`, 'err');
    }
    return null;
  }
}

// ---------------- auth ----------------

async function tryLogin(token) {
  if (!token) {
    setState({ loginErr: '请输入 ADMIN_TOKEN' });
    return;
  }
  client = makeClient(token);
  try {
    await client.verify();
  } catch (e) {
    client = null;
    if (e instanceof AuthError) {
      setState({ loginErr: 'token 无效，请重试' });
      return;
    }
    setState({ loginErr: `连接失败：${(e && e.message) || e}` });
    return;
  }
  localStorage.setItem(STORAGE_KEY, token);
  setState({ token, loggedIn: true, loginErr: '' });
  await refresh();
}

function logout(msg) {
  localStorage.removeItem(STORAGE_KEY);
  client = null;
  setState({
    token: '',
    loggedIn: false,
    loginErr: msg || '',
    messages: [],
    bannedIps: [],
    modal: null,
  });
}

// ---------------- data ----------------

async function refresh() {
  if (!client) return;
  setState({ loading: true });
  await guard(async () => {
    const [list, banned] = await Promise.all([
      client.list(state.currentTab, 200),
      client.listBanned(),
    ]);
    const messages = (list && list.items) || [];
    setState({
      messages,
      bannedIps: Array.isArray(banned) ? banned : [],
      loading: false,
    });
  });
  // 兜底：如果 guard 早早 setState 关掉了 loading 也没事
  if (state.loading) setState({ loading: false });
}

// ---------------- actions ----------------

async function onApprove(id) {
  const r = await guard(() => client.approve(id));
  if (r) {
    showToast('已通过');
    refresh();
  }
}

async function onUnapprove(id) {
  if (!confirm(`确定撤销通过 #${id}？（将标记为已驳回）`)) return;
  const r = await guard(() => client.unapprove(id));
  if (r) {
    showToast('已驳回');
    refresh();
  }
}

async function onDelete(id) {
  if (!confirm(`确定删除 #${id}？`)) return;
  const r = await guard(() => client.delete(id));
  if (r) {
    showToast('已删除');
    refresh();
  }
}

function openReply(id) {
  setState({ modal: { kind: 'reply', id, text: '' } });
  setTimeout(() => {
    const ta = document.getElementById('reply-text');
    if (ta) ta.focus();
  }, 0);
}

async function submitReply() {
  const m = state.modal;
  if (!m || m.kind !== 'reply') return;
  const text = (document.getElementById('reply-text').value || '').trim();
  if (!text) {
    showToast('回复内容不能为空', 'err');
    return;
  }
  const r = await guard(() => client.reply(m.id, text));
  if (r) {
    showToast('回复已保存');
    setState({ modal: null });
    refresh();
  }
}

function openBan(ipPrefill = '') {
  setState({ modal: { kind: 'ban', ip: ipPrefill, reason: '' } });
  setTimeout(() => {
    const el = document.getElementById('ban-ip');
    if (el && !ipPrefill) el.focus();
    const r = document.getElementById('ban-reason');
    if (r && ipPrefill) r.focus();
  }, 0);
}

async function submitBan() {
  const m = state.modal;
  if (!m || m.kind !== 'ban') return;
  const ip = (document.getElementById('ban-ip').value || '').trim();
  const reason = (document.getElementById('ban-reason').value || '').trim();
  if (!ip) {
    showToast('IP 不能为空', 'err');
    return;
  }
  const r = await guard(() => client.banIp(ip, reason));
  if (r) {
    showToast('已封禁');
    setState({ modal: null });
    refresh();
  }
}

async function onUnban(ip) {
  if (!confirm(`确定解封 ${ip}？`)) return;
  await guard(() => client.unbanIp(ip));
  showToast('已解封');
  refresh();
}

function closeModal() {
  setState({ modal: null });
}

// ---------------- render ----------------

function renderLogin() {
  return `
    <div class="login-card">
      <h2>鹏哥万事屋 · 后台</h2>
      <p>请输入 <code>ADMIN_TOKEN</code> 登录。token 会缓存在浏览器 localStorage。</p>
      ${state.loginErr ? `<div class="err">${escapeHtml(state.loginErr)}</div>` : ''}
      <label for="login-token">ADMIN_TOKEN</label>
      <input id="login-token" type="password" autocomplete="current-password"
             placeholder="例如：change-me（部署时必须替换）" />
      <button class="btn btn-primary" id="login-btn">登录</button>
    </div>
  `;
}

function renderTopbar() {
  return `
    <div class="topbar">
      <div>
        <h1>鹏哥万事屋 · 后台</h1>
        <div class="meta">API base: <code>${escapeHtml(client.base || '(同源)')}</code></div>
      </div>
      <div class="actions">
        <button class="btn" id="refresh-btn">刷新</button>
        <button class="btn btn-warn" id="open-ban-btn">封禁 IP</button>
        <button class="btn btn-danger" id="logout-btn">退出</button>
      </div>
    </div>
  `;
}

function renderTabs() {
  return `
    <div class="tabs">
      ${STATUS_TABS.map(
        (t) => `
        <button class="tab ${state.currentTab === t.key ? 'active' : ''}" data-tab="${t.key}">
          ${t.label}
        </button>`,
      ).join('')}
    </div>
  `;
}

function actionsFor(row) {
  const id = row.id;
  const buttons = [];
  if (row.status !== 'approved') {
    buttons.push(`<button class="btn btn-ok" data-act="approve" data-id="${id}">通过</button>`);
  }
  if (row.status === 'approved' || row.status === 'pending') {
    buttons.push(
      `<button class="btn btn-warn" data-act="unapprove" data-id="${id}">驳回</button>`,
    );
  }
  buttons.push(`<button class="btn" data-act="reply" data-id="${id}">回复</button>`);
  if (row.status !== 'deleted') {
    buttons.push(`<button class="btn btn-danger" data-act="delete" data-id="${id}">删除</button>`);
  }
  if (row.ip) {
    buttons.push(
      `<button class="btn btn-warn" data-act="ban-from-row" data-ip="${escapeHtml(row.ip)}">封禁IP</button>`,
    );
  }
  return buttons.join('');
}

function renderMessages() {
  if (state.loading) {
    return `<div class="empty">加载中…</div>`;
  }
  if (!state.messages.length) {
    return `<div class="empty">该状态下没有留言。</div>`;
  }
  return `
    <table class="list">
      <thead>
        <tr>
          <th>ID</th>
          <th>内容 / 回复</th>
          <th>IP</th>
          <th>状态</th>
          <th>提交时间</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        ${state.messages
          .map(
            (row) => `
          <tr>
            <td class="col-id">#${escapeHtml(row.id)}</td>
            <td class="content-cell">
              <div class="nick">${escapeHtml(row.nickname || '(匿名)')}</div>
              <div class="body">${escapeHtml(row.content || '')}</div>
              ${
                row.admin_reply
                  ? `<div class="reply">${escapeHtml(row.admin_reply)}</div>`
                  : ''
              }
            </td>
            <td class="col-ip">${escapeHtml(row.ip || '-')}</td>
            <td class="col-status"><span class="badge ${escapeHtml(row.status)}">${escapeHtml(
              row.status,
            )}</span></td>
            <td class="col-time">${escapeHtml(fmtTime(row.created_at))}</td>
            <td class="col-actions">${actionsFor(row)}</td>
          </tr>
        `,
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function renderBanned() {
  if (!state.bannedIps.length) {
    return `<div class="empty">当前没有封禁的 IP。</div>`;
  }
  return `
    <table class="list">
      <thead>
        <tr>
          <th>IP</th>
          <th>原因</th>
          <th>封禁时间</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        ${state.bannedIps
          .map(
            (b) => `
          <tr>
            <td class="col-ip">${escapeHtml(b.ip)}</td>
            <td>${escapeHtml(b.reason || '')}</td>
            <td class="col-time">${escapeHtml(fmtTime(b.created_at))}</td>
            <td class="col-actions">
              <button class="btn btn-ok" data-act="unban" data-ip="${escapeHtml(b.ip)}">解封</button>
            </td>
          </tr>`,
          )
          .join('')}
      </tbody>
    </table>
  `;
}

function renderModal() {
  if (!state.modal) return '';
  const m = state.modal;
  if (m.kind === 'reply') {
    return `
      <div class="modal-mask" data-modal-mask="1">
        <div class="modal">
          <h3>回复留言 #${escapeHtml(m.id)}</h3>
          <textarea id="reply-text" placeholder="输入管理员回复…"></textarea>
          <div class="row">
            <button class="btn" data-act="modal-cancel">取消</button>
            <button class="btn btn-primary" data-act="modal-reply-ok">提交回复</button>
          </div>
        </div>
      </div>
    `;
  }
  if (m.kind === 'ban') {
    return `
      <div class="modal-mask" data-modal-mask="1">
        <div class="modal">
          <h3>封禁 IP</h3>
          <label style="font-size:12px;color:var(--muted);">IP 地址</label>
          <input id="ban-ip" placeholder="例如 1.2.3.4" value="${escapeHtml(m.ip || '')}" />
          <label style="font-size:12px;color:var(--muted);margin-top:8px;display:block;">原因（可选）</label>
          <input id="ban-reason" placeholder="例如 刷屏" value="${escapeHtml(m.reason || '')}" />
          <div class="row">
            <button class="btn" data-act="modal-cancel">取消</button>
            <button class="btn btn-warn" data-act="modal-ban-ok">确认封禁</button>
          </div>
        </div>
      </div>
    `;
  }
  return '';
}

function renderApp() {
  return `
    ${renderTopbar()}
    ${renderTabs()}
    <div class="toolbar">
      <span>共 <strong>${state.messages.length}</strong> 条 <code>${escapeHtml(
        state.currentTab,
      )}</code> 留言</span>
      <span class="spacer"></span>
    </div>
    ${renderMessages()}

    <div class="section-title">已封禁 IP（${state.bannedIps.length}）</div>
    ${renderBanned()}

    ${renderModal()}
  `;
}

function render() {
  if (!state.loggedIn) {
    root.innerHTML = renderLogin();
    bindLogin();
    return;
  }
  root.innerHTML = renderApp();
  bindApp();
}

// ---------------- event binding ----------------

function bindLogin() {
  const btn = document.getElementById('login-btn');
  const input = document.getElementById('login-token');
  if (!btn || !input) return;
  const submit = () => tryLogin((input.value || '').trim());
  btn.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });
  // 自动尝试缓存 token
  if (state.token && !state.loggedIn) {
    input.value = state.token;
  }
}

function bindApp() {
  document.getElementById('refresh-btn')?.addEventListener('click', refresh);
  document.getElementById('logout-btn')?.addEventListener('click', () => logout(''));
  document.getElementById('open-ban-btn')?.addEventListener('click', () => openBan(''));

  document.querySelectorAll('.tab[data-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      const k = el.getAttribute('data-tab');
      if (k && k !== state.currentTab) {
        setState({ currentTab: k, messages: [] });
        refresh();
      }
    });
  });

  document.querySelectorAll('button[data-act]').forEach((el) => {
    el.addEventListener('click', () => {
      const act = el.getAttribute('data-act');
      const id = el.getAttribute('data-id');
      const ip = el.getAttribute('data-ip');
      switch (act) {
        case 'approve':
          return onApprove(id);
        case 'unapprove':
          return onUnapprove(id);
        case 'delete':
          return onDelete(id);
        case 'reply':
          return openReply(id);
        case 'ban-from-row':
          return openBan(ip);
        case 'unban':
          return onUnban(ip);
        case 'modal-cancel':
          return closeModal();
        case 'modal-reply-ok':
          return submitReply();
        case 'modal-ban-ok':
          return submitBan();
        default:
          return null;
      }
    });
  });

  document.querySelectorAll('[data-modal-mask]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target === el) closeModal();
    });
  });
}

// ---------------- boot ----------------

(async function boot() {
  if (state.token) {
    // 自动尝试用缓存 token 登录；失败就回登录页
    await tryLogin(state.token);
  } else {
    render();
  }
})();
