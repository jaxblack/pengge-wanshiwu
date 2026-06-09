'use strict';

// 冒烟脚本：启临时 server → submit / approve / list / ban / submit-403 全套
// 用 fetch (Node ≥18 内置) 直接打 HTTP。退出码 0=PASS。

const path = require('path');
const fs = require('fs');
const os = require('os');

// 隔离 DB & token，避免污染本机数据
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pengge-smoke-'));
process.env.DB_PATH = path.join(TMP, 'store.json');
process.env.ADMIN_TOKEN = 'smoke-token-' + Date.now();
process.env.PORT = '0'; // 0 = 让 OS 选端口

const app = require('../server');

const failures = [];
function assert(cond, label) {
  if (cond) {
    console.log('  PASS  ', label);
  } else {
    console.log('  FAIL  ', label);
    failures.push(label);
  }
}

async function main() {
  const server = app.listen(0);
  await new Promise((r) => server.on('listening', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const bearer = { Authorization: `Bearer ${process.env.ADMIN_TOKEN}` };
  const json = { 'content-type': 'application/json' };
  console.log(`[smoke] server up on ${base}, db=${process.env.DB_PATH}`);

  try {
    // 1) health
    let r = await fetch(`${base}/api/health`);
    const health = await r.json();
    assert(r.status === 200 && health.ok === true, 'GET /api/health -> 200 ok');

    // 2) public submit (pending)
    r = await fetch(`${base}/api/messages`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ nickname: 'tester', content: 'hello world' }),
    });
    const submitted = await r.json();
    assert(
      r.status === 201 && submitted.status === 'pending' && submitted.id,
      `POST /api/messages -> 201 pending id=${submitted.id}`,
    );
    const id = submitted.id;

    // 3) public list shows only approved → not visible yet
    r = await fetch(`${base}/api/messages?status=approved`);
    const beforeApprove = await r.json();
    assert(
      r.status === 200 && !beforeApprove.items.some((m) => m.id === id),
      'GET /api/messages (approved) -> 不含未审核的新需求',
    );

    // 4) admin list pending must include it
    r = await fetch(`${base}/api/admin/messages?status=pending`, { headers: bearer });
    const adminPending = await r.json();
    assert(
      r.status === 200 && adminPending.items.some((m) => m.id === id),
      'GET /api/admin/messages?status=pending -> 含新需求',
    );

    // 4b) admin requires token
    r = await fetch(`${base}/api/admin/messages?status=pending`);
    assert(r.status === 401, 'GET /api/admin/messages without token -> 401');

    // 5) approve
    r = await fetch(`${base}/api/admin/messages/${id}/approve`, {
      method: 'POST',
      headers: bearer,
    });
    const approveBody = await r.json();
    assert(
      r.status === 200 && approveBody.status === 'approved',
      `POST /api/admin/messages/${id}/approve -> 200 approved`,
    );

    // 6) public list now contains it
    r = await fetch(`${base}/api/messages?status=approved`);
    const afterApprove = await r.json();
    assert(
      afterApprove.items.some((m) => m.id === id),
      'GET /api/messages (approved) -> 含已 approve 的需求',
    );

    // 7) unapprove → 回到 pending
    r = await fetch(`${base}/api/admin/messages/${id}/unapprove`, {
      method: 'POST',
      headers: bearer,
    });
    const unapproveBody = await r.json();
    assert(
      r.status === 200 && unapproveBody.status === 'pending',
      `POST /api/admin/messages/${id}/unapprove -> pending`,
    );

    // 8) reply
    r = await fetch(`${base}/api/admin/messages/${id}/reply`, {
      method: 'POST',
      headers: { ...bearer, ...json },
      body: JSON.stringify({ reply: 'thanks!' }),
    });
    const replyBody = await r.json();
    assert(
      r.status === 200 && replyBody.admin_reply === 'thanks!',
      `POST /api/admin/messages/${id}/reply -> 200`,
    );

    // 9) delete (软删除)
    r = await fetch(`${base}/api/admin/messages/${id}/delete`, {
      method: 'POST',
      headers: bearer,
    });
    const delBody = await r.json();
    assert(
      r.status === 200 && delBody.status === 'deleted',
      `POST /api/admin/messages/${id}/delete -> deleted`,
    );

    // 10) ban IP 127.0.0.1 → submit 应该 403
    r = await fetch(`${base}/api/admin/banned-ips`, {
      method: 'POST',
      headers: { ...bearer, ...json },
      body: JSON.stringify({ ip: '127.0.0.1', reason: 'smoke test' }),
    });
    assert(r.status === 201, 'POST /api/admin/banned-ips -> 201');

    r = await fetch(`${base}/api/messages`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ nickname: 'banned', content: 'should fail' }),
    });
    const banned = await r.json();
    assert(
      r.status === 403 && banned.error === 'ip_banned',
      'POST /api/messages from banned IP -> 403',
    );

    // 11) unban → submit 应该恢复
    r = await fetch(`${base}/api/admin/banned-ips/127.0.0.1`, {
      method: 'DELETE',
      headers: bearer,
    });
    assert(r.status === 204, 'DELETE /api/admin/banned-ips/:ip -> 204');

    r = await fetch(`${base}/api/messages`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ nickname: 'after-unban', content: 'ok now' }),
    });
    const afterUnban = await r.json();
    assert(r.status === 201, `POST /api/messages after unban -> 201 (got ${r.status})`);

    // 12) X-Admin-Token 兼容（前端老路径）
    r = await fetch(`${base}/api/admin/messages?status=pending`, {
      headers: { 'X-Admin-Token': process.env.ADMIN_TOKEN },
    });
    assert(r.status === 200, 'X-Admin-Token 兼容 -> 200');

  } finally {
    await new Promise((r) => server.close(r));
  }

  if (failures.length) {
    console.log(`\n[smoke] FAIL: ${failures.length} assertion(s) failed`);
    for (const f of failures) console.log('  -', f);
    process.exit(1);
  } else {
    console.log('\n[smoke] all assertions passed');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('[smoke] crash:', err);
  process.exit(2);
});
