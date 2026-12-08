// Neon Function "fotos": envia e apaga fotos de produtos no armazenamento do Neon.
// Só o administrador do site pode usar: o login (JWT do Neon Auth) é conferido
// perguntando à Data API se esse usuário é admin (função public.is_admin()).
// As credenciais do armazenamento são injetadas pelo Neon (AWS_*), nunca vão ao navegador.
import { createHash, createHmac, randomUUID } from 'node:crypto';

const DATA_API_URL = (process.env.DATA_API_URL || '').replace(/\/+$/, '');
const BUCKET = process.env.BUCKET || 'produtos';
const ALLOWED = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/avif': 'avif' };

function cors(request) {
  const origin = request.headers.get('origin') || '';
  const ok = ALLOWED.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : (ALLOWED[0] || ''),
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin'
  };
}

function json(request, body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors(request) } });
}

async function isAdmin(authHeader) {
  if (!DATA_API_URL || !/^bearer\s+\S+/i.test(authHeader || '')) return false;
  const r = await fetch(DATA_API_URL + '/rpc/is_admin', {
    method: 'POST',
    headers: { authorization: authHeader, 'content-type': 'application/json' },
    body: '{}'
  });
  if (!r.ok) return false;
  return (await r.json()) === true;
}

// ---- Assinatura AWS SigV4 (S3 compatível, endereço no formato /bucket/chave) ----
const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

async function s3(method, key, body, contentType) {
  const endpoint = new URL(process.env.AWS_ENDPOINT_URL_S3);
  const region = process.env.AWS_REGION || 'us-east-1';
  const path = '/' + enc(BUCKET) + '/' + key.split('/').map(enc).join('/');
  const now = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const day = now.slice(0, 8);
  const payloadHash = sha256(body || '');
  const headers = { host: endpoint.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': now };
  if (contentType) headers['content-type'] = contentType;
  const names = Object.keys(headers).sort();
  const canonical = [method, path, '', names.map((n) => n + ':' + headers[n] + '\n').join(''), names.join(';'), payloadHash].join('\n');
  const scope = day + '/' + region + '/s3/aws4_request';
  const toSign = ['AWS4-HMAC-SHA256', now, scope, sha256(canonical)].join('\n');
  let k = hmac('AWS4' + process.env.AWS_SECRET_ACCESS_KEY, day);
  k = hmac(k, region); k = hmac(k, 's3'); k = hmac(k, 'aws4_request');
  const signature = createHmac('sha256', k).update(toSign).digest('hex');
  headers.authorization = 'AWS4-HMAC-SHA256 Credential=' + process.env.AWS_ACCESS_KEY_ID + '/' + scope + ', SignedHeaders=' + names.join(';') + ', Signature=' + signature;
  delete headers.host;
  if (contentType) headers['cache-control'] = 'public, max-age=31536000, immutable'; // enviado, mas não assinado (igual ao SDK oficial)
  const r = await fetch(endpoint.origin + path, { method, headers, body: body || undefined });
  if (!r.ok && !(method === 'DELETE' && r.status === 404)) throw new Error('armazenamento respondeu ' + r.status);
}

const handler = {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request) });
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/') return json(request, { ok: true, servico: 'fotos' });
    if (request.method !== 'POST') return json(request, { error: 'Método não permitido' }, 405);
    const origin = request.headers.get('origin');
    if (origin && !ALLOWED.includes(origin)) return json(request, { error: 'Origem não permitida' }, 403);

    try {
      if (!(await isAdmin(request.headers.get('authorization')))) return json(request, { error: 'Sem permissão' }, 401);

      if (url.pathname === '/upload') {
        const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const ext = TYPES[type];
        if (!ext) return json(request, { error: 'Envie uma foto em JPG, PNG, WEBP ou AVIF.' }, 415);
        const body = Buffer.from(await request.arrayBuffer());
        if (!body.length || body.length > MAX_BYTES) return json(request, { error: 'A foto precisa ter até 8 MB.' }, 413);
        const key = randomUUID() + '.' + ext;
        await s3('PUT', key, body, type);
        const base = process.env.AWS_ENDPOINT_URL_S3.replace(/\/+$/, '');
        return json(request, { path: key, url: base + '/' + BUCKET + '/' + key });
      }

      if (url.pathname === '/delete') {
        const { path } = await request.json().catch(() => ({}));
        if (typeof path !== 'string' || !/^[0-9a-f-]{36}\.(webp|jpg|png|avif)$/.test(path)) return json(request, { error: 'Arquivo inválido' }, 400);
        await s3('DELETE', path);
        return json(request, { ok: true });
      }

      return json(request, { error: 'Não encontrado' }, 404);
    } catch (e) {
      return json(request, { error: 'Falha no envio: ' + (e && e.message ? e.message : 'erro') }, 502);
    }
  }
};

export default handler;
