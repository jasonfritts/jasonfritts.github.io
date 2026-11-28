/*
 * Cloudflare Worker: CORS proxy for Entra External ID Native Authentication API V2.
 *
 * The native auth endpoints on ciamjafritts.ciamlogin.com don't send
 * Access-Control-Allow-Origin, so the blog's /native-login/ page can't call them
 * directly from the browser. This Worker (deployed at https://nativeauth.jasonfritts.me)
 * forwards only the native auth routes to ciamjafritts.ciamlogin.com and adds CORS
 * headers for the blog's origin only. It stores nothing and drops upstream cookies.
 *
 * Deployed by pasting this file into the Cloudflare dashboard (Workers & Pages ->
 * nativeauth-proxy -> Edit code). This copy in the repo is for reference.
 */

const UPSTREAM = 'https://ciamjafritts.ciamlogin.com';
const TENANT_ID = 'af3b7ac9-c9c4-456c-b59f-0c1cbc7fc98d';
const ALLOWED_ORIGINS = ['https://www.jasonfritts.me'];

const ALLOWED_PATH = new RegExp(
  '^/' + TENANT_ID + '/(api/v2\\.0/[A-Za-z0-9/_.-]+|oauth2/v2\\.0/(authorize-challenge|token))$'
);
const FORWARD_REQUEST_HEADERS = ['content-type', 'accept', 'client-request-id'];
const FORWARD_RESPONSE_HEADERS = ['content-type', 'retry-after', 'client-request-id', 'x-ms-request-id'];

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const allowed = ALLOWED_ORIGINS.includes(origin);

    const cors = { Vary: 'Origin' };
    if (allowed) {
      Object.assign(cors, {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, PUT, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Accept, client-request-id',
        'Access-Control-Expose-Headers': 'Retry-After, client-request-id, x-ms-request-id',
        'Access-Control-Max-Age': '600'
      });
    }

    if (!ALLOWED_PATH.test(url.pathname)) {
      return new Response('Not found', { status: 404, headers: cors });
    }
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: allowed ? 204 : 403, headers: cors });
    }
    if (!allowed) {
      return new Response('Origin not allowed', { status: 403, headers: cors });
    }
    if (request.method !== 'POST' && request.method !== 'PUT') {
      return new Response('Method not allowed', { status: 405, headers: cors });
    }

    const headers = new Headers();
    for (const name of FORWARD_REQUEST_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }

    const upstream = await fetch(UPSTREAM + url.pathname + url.search, {
      method: request.method,
      headers,
      body: await request.arrayBuffer(),
      redirect: 'manual'
    });

    const out = new Headers({ 'Cache-Control': 'no-store' });
    for (const name of FORWARD_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) out.set(name, value);
    }
    for (const [name, value] of Object.entries(cors)) out.set(name, value);

    return new Response(upstream.body, { status: upstream.status, headers: out });
  }
};
