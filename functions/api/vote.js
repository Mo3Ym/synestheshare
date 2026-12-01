import { voteRegion } from './vote-region.js';

const layouts = {
  '10': [...'ABCDEFGXYZ'],
  '26': [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
  number: [...'1234567890'],
  subject: ['subject-japanese', 'subject-math', 'subject-science', 'subject-social', 'subject-english'],
};
const colorIds = '0123456789ABC';
const colors = ['赤', '橙', '黄', '黄緑', '緑', '青', '水色', '紫', 'ピンク', '茶色', '黒', 'グレー', '白'];
const tokenUrl = 'https://oauth2.googleapis.com/token';
const maxBodyBytes = 512;
const rateWindowMs = 15 * 60 * 1000;
const submissionsPerWindow = 8;
const encoder = new TextEncoder();
let accessToken;
let tokenExpiry = 0;
let pendingToken;

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

async function exchangeToken(credentials) {
  const now = Math.floor(Date.now() / 1000);
  const part = value => base64url(encoder.encode(JSON.stringify(value)));
  const unsigned = [
    part({ alg: 'RS256', typ: 'JWT', kid: credentials.private_key_id }),
    part({ iss: credentials.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: tokenUrl, iat: now, exp: now + 3600 }),
  ].join('.');
  const pem = credentials.private_key.replace('-----BEGIN PRIVATE KEY-----', '').replace('-----END PRIVATE KEY-----', '').replace(/\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(pem), char => char.charCodeAt(0)),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned));
  const result = await fetch(tokenUrl, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: unsigned + '.' + base64url(new Uint8Array(signature)) }),
  });
  if (!result.ok) throw new Error('vote-auth');
  const token = await result.json();
  if (!token.access_token || !Number.isFinite(token.expires_in)) throw new Error('vote-auth');
  tokenExpiry = Date.now() + token.expires_in * 1000 - 60_000;
  accessToken = token.access_token;
  return accessToken;
}

function googleAccessToken(credentials) {
  if (Date.now() < tokenExpiry) return accessToken;
  pendingToken ??= exchangeToken(credentials).finally(() => { pendingToken = undefined; });
  return pendingToken;
}

async function readPayload(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let length = 0;
  let body = '';
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.byteLength;
    if (length > maxBodyBytes) {
      await reader.cancel();
      return null;
    }
    body += decoder.decode(chunk.value, { stream: true });
  }
  try { return JSON.parse(body + decoder.decode()); } catch { return null; }
}

const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const integer = number => ({ integerValue: String(number) });
const string = value => ({ stringValue: value });
const precondition = doc => doc ? { updateTime: doc.updateTime } : { exists: false };

export async function onRequestPost({ request, env }) {
  const origin = new URL(request.url).origin;
  if (request.headers.get('Origin') !== origin) return json({ code: 'vote-origin' }, 403);
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') ?? '')) {
    return json({ code: 'vote-invalid' }, 415);
  }
  const payload = await readPayload(request);
  const { mode, r, voter } = payload ?? {};
  if (typeof mode !== 'string' || !Object.hasOwn(layouts, mode) || typeof r !== 'string' || r.length !== layouts[mode].length ||
      !/^[0-9A-C-]+$/.test(r) || !/[0-9A-C]/.test(r) ||
      typeof voter !== 'string' || !/^[a-f0-9]{32}$/.test(voter)) {
    return json({ code: 'vote-invalid' }, 400);
  }
  const ip = request.headers.get('CF-Connecting-IP');
  if (!env.VOTE_FIRESTORE_SERVICE_ACCOUNT || (env.VOTE_HASH_SECRET?.length ?? 0) < 32 || !ip) {
    return json({ code: 'vote-unavailable' }, 503);
  }

  try {
    const credentials = JSON.parse(env.VOTE_FIRESTORE_SERVICE_ACCOUNT);
    if (credentials.project_id !== 'synestheshare') throw new Error('vote-project');
    const token = await googleAccessToken(credentials);
    const hmac = await crypto.subtle.importKey('raw', encoder.encode(env.VOTE_HASH_SECRET),
      { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const hash = async value => base64url(new Uint8Array(await crypto.subtle.sign('HMAC', hmac, encoder.encode(value))));
    const family = mode === '10' || mode === '26' ? 'alphabet' : mode;
    const root = 'projects/synestheshare/databases/(default)/documents';
    const [identity, network] = await Promise.all([hash(`voter:${family}:${voter}`), hash(`network:${ip}`)]);
    const identityDoc = `${root}/voteVoters/${identity}`;
    const rateDoc = `${root}/voteRate/${network}`;
    const endpoint = `https://firestore.googleapis.com/v1/${root}`;
    const call = (action, body) => fetch(endpoint + ':' + action, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const region = voteRegion(request.cf?.country);
    const requests = layouts[mode].flatMap((item, index) => r[index] === '-' ? [] : [{ item, index, color: colors[colorIds.indexOf(r[index])] }]);

    for (let attempt = 0; attempt < 4; attempt++) {
      const get = await call('batchGet', { documents: [identityDoc, rateDoc] });
      if (!get.ok) throw new Error('vote-read');
      const found = await get.json();
      const read = path => found.find(entry => entry.found?.name === path)?.found;
      const voterState = read(identityDoc);
      const rateState = read(rateDoc);
      const already = new Set((voterState?.fields?.items?.arrayValue?.values ?? []).map(entry => entry.stringValue));
      const accepted = requests.filter(({ item }) => !already.has(item));
      if (!accepted.length) return json({ ok: true });
      const now = Date.now();
      const windowId = Math.floor(now / rateWindowMs);
      const count = Number(rateState?.fields?.window?.integerValue) === windowId ? Number(rateState.fields.count.integerValue) : 0;
      if (count >= submissionsPerWindow) {
        return json({ code: 'vote-rate-limit' }, 429, { 'Retry-After': String(Math.ceil(((windowId + 1) * rateWindowMs - now) / 1000)) });
      }
      const acceptedIndices = new Set(accepted.map(({ index }) => index));
      const recorded = [...r].map((value, index) => acceptedIndices.has(index) ? value : '-').join('');
      const responseId = crypto.randomUUID().replaceAll('-', '').slice(0, 20);
      const writes = [
        { update: { name: identityDoc, fields: { items: { arrayValue: { values: [...already, ...accepted.map(({ item }) => item)].map(string) } } } },
          currentDocument: precondition(voterState) },
        { update: { name: rateDoc, fields: { window: integer(windowId), count: integer(count + 1) } }, currentDocument: precondition(rateState) },
        { update: { name: `${root}/responses/${responseId}`, fields: { r: string(recorded), mode: string(mode) } },
          updateTransforms: [{ fieldPath: 'timestamp', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } },
        ...accepted.map(({ item, color }) => ({
          update: { name: `${root}/statistics/${item}`, fields: {} },
          updateMask: { fieldPaths: [] },
          updateTransforms: [color, ...(region === 'domestic' ? [] : [`${region}:${color}`])]
            .map(field => ({ fieldPath: '`' + field + '`', increment: integer(1) })),
        })),
      ];
      const commit = await call('commit', { writes });
      if (commit.ok) return json({ ok: true });
      const error = (await commit.json()).error?.status;
      if (!['FAILED_PRECONDITION', 'ABORTED', 'ALREADY_EXISTS'].includes(error)) throw new Error('vote-write');
    }
  } catch {
    return json({ code: 'vote-unavailable' }, 503);
  }
  return json({ code: 'vote-retry' }, 503);
}
