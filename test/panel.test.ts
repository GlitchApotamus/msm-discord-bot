import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { once } from 'node:events';
import { PanelClient } from '../src/structures/panel.js';

async function fixture(t: { after: (callback: () => void | Promise<void>) => void }, handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return new PanelClient({
    panelUrl: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    username: 'bot',
    password: ' pass ',
    serverId: 'srv_123',
    forwardedHttps: true,
  }, fetch);
}

test('logs in, reads status, and sends an authenticated power request', async (t) => {
  const seen: Array<{ path: string | undefined; method: string | undefined; headers: Record<string, string | string[] | undefined>; body: string }> = [];
  const panel = await fixture(t, async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    seen.push({ path: req.url, method: req.method, headers: req.headers as Record<string, string | string[] | undefined>, body });
    if (req.url === '/login') {
      res.writeHead(302, { Location: '/', 'Set-Cookie': 'msm.sid=signed; HttpOnly; Secure; Path=/' }).end();
    } else {
      assert.equal(req.headers.cookie, 'msm.sid=signed');
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(
        req.url === '/api/v1/servers/live'
          ? { ok: true, servers: { srv_123: { status: 'running' } } }
          : { ok: true },
      ));
    }
  });
  assert.equal(await panel.status(), 'running');
  await panel.action('restart');
  assert.deepEqual(seen.map((r) => [r.method, r.path]), [
    ['POST', '/login'], ['GET', '/api/servers/live'], ['GET', '/servers/live'], ['GET', '/api/v1/servers/live'], ['POST', '/api/servers/srv_123/restart'],
  ]);
  assert.equal(new URLSearchParams(seen[0].body).get('password'), ' pass ');
  assert.equal(seen[0].headers['x-forwarded-proto'], 'https');
  assert.equal(seen[2].headers.origin, panel.config.panelUrl);
});

test('prefers mc_version and server type over generic numeric version strings', async (t) => {
  const panel = await fixture(t, async (req, res) => {
    if (req.url === '/login') {
      res.writeHead(302, { Location: '/', 'Set-Cookie': 'msm.sid=signed; HttpOnly; Secure; Path=/' }).end();
      return;
    }
    if (req.url === '/api/v1/servers/live') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
        ok: true,
        servers: {
          srv_123: {
            status: 'running',
            startedAt: '2026-12-12T22:00:00Z',
            phase: 'Welcome to this shit hold',
            type: 'FABRIC',
            mc_version: '1.21.1',
            version: '27.696900065',
            players: { online: 5, max: 50 },
          },
        },
      }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, type: 'FABRIC', mc_version: '1.21.1' }));
  });
  const status = await panel.statusDetails();
  assert.equal(status.players, 5);
  assert.equal(status.maxPlayers, 50);
  assert.match(status.message ?? '', /Welcome to this shit hold|Welcome/);
});

test('surfaces read-only API rejection from the live action route', async (t) => {
  const panel = await fixture(t, (req, res) => {
    if (req.url === '/login') {
      res.writeHead(302, { Location: '/', 'Set-Cookie': 'msm.sid=signed; Path=/' }).end();
      return;
    }
    if (req.url === '/api/servers/live') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, servers: { srv_123: { status: 'running' } } }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: false, error: 'This API is read-only.' }));
  });

  await assert.rejects(panel.action('restart'), /This API is read-only/);
});

test('renews an expired session once and rejects a missing server', async (t) => {
  let logins = 0;
  const panel = await fixture(t, (req, res) => {
    if (req.url === '/login') {
      logins++;
      res.writeHead(302, { Location: '/', 'Set-Cookie': `msm.sid=session${logins}; Path=/` }).end();
    } else if (req.headers.cookie === 'msm.sid=session1') {
      res.writeHead(401).end();
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true,"servers":{}}');
    }
  });
  await assert.rejects(panel.status(), /Configured server not found/);
  assert.equal(logins, 2);
});

test('reports 2FA and pauses repeated login attempts', async (t) => {
  let logins = 0;
  const panel = await fixture(t, (req, res) => {
    logins++;
    res.writeHead(302, { Location: '/login/2fa' }).end();
  });
  await assert.rejects(panel.status(), /requires 2FA/);
  await assert.rejects(panel.status(), /temporarily paused/);
  assert.equal(logins, 1);
});
