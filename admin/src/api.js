// 鹏哥万事屋 — admin 前端薄 API 客户端。
// 所有调用都自动带上 X-Admin-Token；401 时抛 AuthError，让上层退出登录。

export class AuthError extends Error {
  constructor(msg) {
    super(msg);
    this.name = 'AuthError';
  }
}

export class ApiError extends Error {
  constructor(msg, status, body) {
    super(msg);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

/**
 * 解析 API base：
 *   1. window.__ADMIN_API_BASE__（运行期注入，最高优先）
 *   2. import.meta.env.VITE_API_BASE（构建期）
 *   3. ''（同源相对路径，前提是有反向代理把 /api 转给后端）
 */
export function resolveApiBase() {
  if (typeof window !== 'undefined' && typeof window.__ADMIN_API_BASE__ === 'string') {
    return stripTrail(window.__ADMIN_API_BASE__);
  }
  const fromEnv = import.meta.env && import.meta.env.VITE_API_BASE;
  if (typeof fromEnv === 'string' && fromEnv) {
    return stripTrail(fromEnv);
  }
  return '';
}

function stripTrail(s) {
  return s.replace(/\/+$/, '');
}

export function makeClient(token) {
  const base = resolveApiBase();

  async function call(path, opts = {}) {
    const url = base + path;
    const headers = {
      'X-Admin-Token': token || '',
      ...(opts.headers || {}),
    };
    if (opts.body && typeof opts.body !== 'string') {
      headers['Content-Type'] = 'application/json';
      opts = { ...opts, body: JSON.stringify(opts.body) };
    }

    let res;
    try {
      res = await fetch(url, { ...opts, headers });
    } catch (e) {
      throw new ApiError(`network error: ${e.message || e}`, 0, null);
    }

    if (res.status === 204) {
      return null;
    }

    const ct = res.headers.get('content-type') || '';
    let body = null;
    if (ct.includes('application/json')) {
      try {
        body = await res.json();
      } catch {
        body = null;
      }
    } else {
      try {
        body = await res.text();
      } catch {
        body = null;
      }
    }

    if (res.status === 401) {
      throw new AuthError((body && body.message) || 'unauthorized');
    }
    if (!res.ok) {
      const msg = (body && (body.message || body.error)) || `HTTP ${res.status}`;
      throw new ApiError(msg, res.status, body);
    }
    return body;
  }

  return {
    base,

    // 验证 token：调一次 GET /api/admin/messages?status=pending&limit=1
    // 401 → 错；通过 → 对。
    verify() {
      return call('/api/admin/messages?status=pending&limit=1');
    },

    // 列表
    list(status = 'pending', limit = 200) {
      const qs = new URLSearchParams({ status, limit: String(limit) }).toString();
      return call(`/api/admin/messages?${qs}`);
    },

    // 审核
    approve(id) {
      return call(`/api/admin/messages/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
      });
    },
    // 后端没有 unapprove 端点，按语义最贴近的 reject 实现“撤销通过 / 驳回”。
    unapprove(id) {
      return call(`/api/admin/messages/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
      });
    },
    delete(id) {
      return call(`/api/admin/messages/${encodeURIComponent(id)}/delete`, {
        method: 'POST',
      });
    },
    reply(id, replyText) {
      return call(`/api/admin/messages/${encodeURIComponent(id)}/reply`, {
        method: 'POST',
        body: { reply: replyText },
      });
    },

    // 封禁 IP
    listBanned() {
      return call('/api/admin/banned-ips');
    },
    banIp(ip, reason = '') {
      return call('/api/admin/banned-ips', {
        method: 'POST',
        body: { ip, reason },
      });
    },
    unbanIp(ip) {
      return call(`/api/admin/banned-ips/${encodeURIComponent(ip)}`, {
        method: 'DELETE',
      });
    },
  };
}
