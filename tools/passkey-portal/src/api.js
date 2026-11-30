/*
 * Calls to the Entra External ID credential management API. The page is served from the same
 * origin as the API (customers.jasonfritts.me), so these are plain same-origin fetches.
 * Tokens are only ever sent in the Authorization header and are never logged.
 */
import { TENANT_ID } from './config.js';
import { toSameOriginPath } from './webauthn.js';

export class ApiError extends Error {
  constructor(status, envelope, fallback) {
    const e = (envelope && envelope.error) || {};
    super(e.message || fallback || 'The credential management API returned HTTP ' + status + '.');
    this.name = 'ApiError';
    this.status = status;
    this.code = e.code || '';
    this.innerCode = (e.innerError && e.innerError.code) || '';
    this.traceId = e.traceId || '';
    this.correlationId = e.correlationId || '';
  }
}

async function call(method, href, token, body) {
  const headers = { Authorization: 'Bearer ' + token };
  if (body !== undefined) { headers['Content-Type'] = 'application/json'; }

  let res;
  try {
    res = await fetch(toSameOriginPath(href), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store'
    });
  } catch (e) {
    throw new Error('Could not reach the credential management API. Check your connection and try again.');
  }

  if (res.status === 204) { return null; }

  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch (e) { /* not JSON */ }

  if (!res.ok) {
    throw new ApiError(res.status, json, json ? null : 'The credential management API returned HTTP ' + res.status + ' with a non-JSON body.');
  }
  return json;
}

export function listMethods(token) {
  return call('GET', '/' + TENANT_ID + '/api/v1.0/me/methods', token);
}

export function beginRegistration(enrollHref, token) {
  return call('POST', enrollHref, token);
}

export function activate(activateHref, token, body) {
  return call('POST', activateHref, token, body);
}

export function deleteMethod(deleteHref, token) {
  return call('DELETE', deleteHref, token);
}
