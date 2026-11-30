/*
 * Passkey portal for Entra External ID, served at https://customers.jasonfritts.me/passkeys/.
 *
 * Signs the user in with MSAL.js, then uses the credential management API to list, register and
 * delete their passkeys. The passkey's relying party ID is customers.jasonfritts.me, which is why
 * the page has to be served from that host (Azure Front Door routes /passkeys/* to static storage).
 *
 * Registering needs MFA within the last 5 minutes, so the page asks the user to sign in again
 * (prompt=login) when its last interactive sign-in is older than FRESH_MFA_MS.
 *
 * Creating the passkey is a separate click from starting registration: Safari only allows
 * navigator.credentials.create() during a user gesture, and the begin call happens before it.
 */
import { PublicClientApplication, InteractionRequiredAuthError } from '@azure/msal-browser';
import {
  TENANT_ID, DOMAIN, CLIENT_ID, PAGE_PATH, API_SCOPE, API_CLAIMS, FRESH_MFA_MS, BLOG_URL
} from './config.js';
import { listMethods, beginRegistration, activate, deleteMethod, ApiError } from './api.js';
import { toCreationOptions, toActivateBody } from './webauthn.js';

const VERIFIED_KEY = 'passkeyPortal.verifiedAt';
const PENDING_KEY = 'passkeyPortal.pending';

const $ = (id) => document.getElementById(id);
const onProductionHost = window.location.hostname === DOMAIN;
const demo = !onProductionHost && new URLSearchParams(window.location.search).has('demo');

let app = null;
let account = null;
let tokenCache = null;     // { accessToken, expiresOn } from the latest interactive or silent call
let methods = [];          // registered passkeys from the last list call
let enrollHref = null;     // _links.enroll entry for "fido", if the user may register
let prepared = null;       // begin-registration result waiting for the "Create passkey" click

// ---- UI helpers -----------------------------------------------------------------

const PANELS = ['loading', 'signed-out', 'verify', 'passkeys', 'add', 'not-eligible', 'unsupported'];

function show(...ids) {
  PANELS.forEach((id) => { $(id).hidden = !ids.includes(id); });
}

function banner(text, kind) {
  const el = $('banner');
  el.textContent = '';
  if (!text) { el.hidden = true; return; }
  if (typeof text === 'string') { el.textContent = text; } else { el.appendChild(text); }
  el.className = 'banner ' + (kind || 'info');
  el.hidden = false;
}

function busy(button, isBusy, label) {
  if (!button) { return; }
  if (isBusy) {
    button.dataset.label = button.textContent;
    button.textContent = label || 'Working…';
    button.disabled = true;
  } else {
    if (button.dataset.label) { button.textContent = button.dataset.label; }
    button.disabled = false;
  }
}

function describeError(e) {
  if (e instanceof ApiError) {
    const wrap = document.createElement('div');
    const msg = document.createElement('div');
    msg.textContent = e.message + (e.code ? ' (' + e.code + (e.innerCode ? ' / ' + e.innerCode : '') + ', HTTP ' + e.status + ')' : '');
    wrap.appendChild(msg);
    if (e.traceId || e.correlationId) {
      const ids = document.createElement('div');
      ids.className = 'ids';
      ids.textContent = 'Trace ID: ' + (e.traceId || '–') + ' · Correlation ID: ' + (e.correlationId || '–');
      wrap.appendChild(ids);
    }
    return wrap;
  }
  return (e && (e.errorMessage || e.message)) || String(e);
}

function formatDate(value) {
  if (!value) { return null; }
  const d = new Date(value);
  return isNaN(d) ? null : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function passkeyLabel(m) {
  return m.displayName || m.model || 'Passkey';
}

// ---- freshness and pending actions ------------------------------------------------

function markVerified() { sessionStorage.setItem(VERIFIED_KEY, String(Date.now())); }

function isFresh() {
  const at = Number(sessionStorage.getItem(VERIFIED_KEY) || 0);
  return Date.now() - at < FRESH_MFA_MS;
}

function takePending() {
  const raw = sessionStorage.getItem(PENDING_KEY);
  sessionStorage.removeItem(PENDING_KEY);
  try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

// ---- MSAL -------------------------------------------------------------------------

class NeedsVerification extends Error {}

function signIn() {
  banner(null);
  busy($('btn-signin'), true, 'Redirecting…');
  app.loginRedirect({ scopes: [API_SCOPE], claims: API_CLAIMS }).catch((e) => {
    busy($('btn-signin'), false);
    banner(describeError(e), 'error');
  });
}

// Sends the user back through sign-in (password + MFA) and returns to finish `pending`.
function verify(pending) {
  if (pending) { sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending)); }
  banner('Redirecting to verify it\'s you…');
  app.acquireTokenRedirect({
    scopes: [API_SCOPE],
    claims: API_CLAIMS,
    prompt: 'login',
    loginHint: account && account.username
  }).catch((e) => banner(describeError(e), 'error'));
}

async function getToken() {
  if (tokenCache && tokenCache.expiresOn && tokenCache.expiresOn.getTime() - Date.now() > 60000) {
    return tokenCache.accessToken;
  }
  try {
    const result = await app.acquireTokenSilent({ scopes: [API_SCOPE], claims: API_CLAIMS, account });
    tokenCache = { accessToken: result.accessToken, expiresOn: result.expiresOn };
    return result.accessToken;
  } catch (e) {
    if (e instanceof InteractionRequiredAuthError) { throw new NeedsVerification(); }
    throw e;
  }
}

// A 400/401 from a write call usually means the token is missing the recent-MFA claims.
function offerVerify(e, pending, text) {
  if (e instanceof NeedsVerification || (e instanceof ApiError && (e.status === 400 || e.status === 401))) {
    const wrap = document.createElement('div');
    wrap.appendChild(document.createTextNode(text + ' '));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'link';
    btn.textContent = 'Verify it\'s you and try again';
    btn.onclick = () => verify(pending);
    wrap.appendChild(btn);
    if (e instanceof ApiError) { wrap.appendChild(describeError(e)); }
    banner(wrap, 'error');
    return true;
  }
  return false;
}

// ---- rendering ------------------------------------------------------------------

function renderList() {
  const list = $('passkey-list');
  list.textContent = '';
  $('passkeys-empty').hidden = methods.length > 0;

  methods.forEach((m) => {
    const li = document.createElement('li');

    const info = document.createElement('div');
    info.className = 'info';
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = passkeyLabel(m);
    info.appendChild(name);

    const meta = document.createElement('div');
    meta.className = 'meta';
    const parts = [];
    if (m.model && m.model !== m.displayName) { parts.push(m.model); }
    if (m.passkeyType === 'synced') { parts.push('Synced'); }
    if (m.passkeyType === 'deviceBound') { parts.push('Device-bound'); }
    const created = formatDate(m.createdDateTime);
    if (created) { parts.push('Added ' + created); }
    const used = formatDate(m.lastUsedDateTime);
    parts.push(used ? 'Last used ' + used : 'Not used yet');
    meta.textContent = parts.join(' · ');
    info.appendChild(meta);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn danger';
    del.textContent = 'Delete';
    del.disabled = !(m._links && m._links.delete);
    del.onclick = () => confirmDelete(m, del);

    li.appendChild(info);
    li.appendChild(del);
    list.appendChild(li);
  });
}

function renderSignedIn() {
  $('who').hidden = false;
  $('who-name').textContent = (account && (account.name || account.username)) || '';

  const panels = ['passkeys'];
  if (!window.PublicKeyCredential) {
    panels.push('unsupported');
  } else if (enrollHref) {
    panels.push('add');
  } else {
    panels.push('not-eligible');
  }
  show(...panels);
  renderList();
}

async function refresh() {
  const token = await getToken();
  const result = await listMethods(token);
  const embedded = (result && result._embedded && result._embedded.methods) || [];
  methods = embedded.filter((m) => m.type === 'fido');
  const enroll = (result && result._links && result._links.enroll) || [];
  const fido = (Array.isArray(enroll) ? enroll : [enroll]).find((l) => l && l.name === 'fido');
  enrollHref = fido ? fido.href : null;
  renderSignedIn();
}

// ---- register -------------------------------------------------------------------

async function startRegistration(name) {
  banner(null);
  const button = $('btn-add');
  if (!isFresh()) {
    verify({ action: 'register', name });
    return;
  }
  busy(button, true, 'Preparing…');
  try {
    const token = await getToken();
    const begin = await beginRegistration(enrollHref, token);
    if (!begin || !begin.continuationToken || !begin._links || !begin._links.activate) {
      throw new Error('The begin-registration response was missing its continuation token or activate link.');
    }
    prepared = {
      name,
      options: toCreationOptions(begin.publicKey, DOMAIN),
      continuationToken: begin.continuationToken,
      activateHref: begin._links.activate.href
    };
    $('add-form').hidden = true;
    $('create-step').hidden = false;
    $('btn-create').focus();
  } catch (e) {
    if (!offerVerify(e, { action: 'register', name }, 'Couldn\'t start adding a passkey.')) {
      banner(describeError(e), 'error');
    }
  } finally {
    busy(button, false);
  }
}

function resetAddForm() {
  prepared = null;
  $('create-step').hidden = true;
  $('add-form').hidden = false;
}

async function createPasskey() {
  if (!prepared) { return; }
  const p = prepared;
  const button = $('btn-create');
  busy(button, true, 'Waiting for your device…');
  banner(null);

  let credential;
  try {
    // Called straight from the click handler so Safari treats it as a user gesture.
    credential = await navigator.credentials.create({ publicKey: p.options });
  } catch (e) {
    busy(button, false);
    if (e && e.name === 'NotAllowedError') {
      banner('The passkey wasn\'t created: the prompt was cancelled or timed out. Select Create passkey to try again.', 'error');
    } else if (e && e.name === 'InvalidStateError') {
      banner('This device or security key already has a passkey for your account.', 'error');
      resetAddForm();
    } else if (e && e.name === 'SecurityError') {
      banner('Your browser refused to create a passkey for ' + DOMAIN + ' from this page.', 'error');
      resetAddForm();
    } else {
      banner('The passkey wasn\'t created: ' + ((e && e.message) || e), 'error');
      resetAddForm();
    }
    return;
  }

  busy(button, true, 'Saving…');
  try {
    const token = await getToken();
    await activate(p.activateHref, token, toActivateBody(credential, p.continuationToken, p.name));
    resetAddForm();
    $('passkey-name').value = '';
    banner('Passkey "' + p.name + '" added. Choose it the next time you sign in.', 'success');
    await refresh();
  } catch (e) {
    resetAddForm();
    if (!offerVerify(e, { action: 'register', name: p.name }, 'The passkey was created on your device but couldn\'t be saved to your account. You can remove it from your device.')) {
      banner(describeError(e), 'error');
    }
  } finally {
    busy(button, false);
  }
}

// ---- delete ---------------------------------------------------------------------

function confirmDelete(m, button) {
  const ok = window.confirm(
    'Delete the passkey "' + passkeyLabel(m) + '"?\n\n' +
    'This can\'t be undone. If you signed in with this passkey, you\'ll be signed out. ' +
    'The passkey also stays on your device or in your password manager until you remove it there.'
  );
  if (ok) { removePasskey(m, button); }
}

async function removePasskey(m, button) {
  banner(null);
  busy(button, true, 'Deleting…');
  try {
    const token = await getToken();
    await deleteMethod(m._links.delete.href, token);
    banner('Passkey "' + passkeyLabel(m) + '" deleted.', 'success');
    await refresh();
  } catch (e) {
    busy(button, false);
    if (!offerVerify(e, { action: 'delete', id: m.id }, 'Couldn\'t delete the passkey.')) {
      banner(describeError(e), 'error');
    }
  }
}

// ---- pending action after a verify redirect -------------------------------------

async function resumePending(pending) {
  if (!pending) { return; }
  if (pending.action === 'register' && enrollHref) {
    $('passkey-name').value = pending.name || '';
    await startRegistration(pending.name || 'Passkey');
  } else if (pending.action === 'delete') {
    const m = methods.find((x) => x.id === pending.id);
    if (m) {
      const row = Array.from($('passkey-list').children)[methods.indexOf(m)];
      await removePasskey(m, row && row.querySelector('button'));
    }
  }
}

// ---- demo (local preview only) ----------------------------------------------------

function startDemo() {
  banner('Demo mode: sample data, nothing is sent anywhere.', 'info');
  account = { name: 'Demo User', username: 'demo@example.com' };
  methods = [
    { id: 'a', type: 'fido', displayName: 'Work laptop', model: 'Windows Hello VBS Hardware Authenticator', passkeyType: 'deviceBound', createdDateTime: '2026-11-02T15:04:00Z', lastUsedDateTime: '2026-11-28T09:12:00Z', _links: { delete: { href: '#' } } },
    { id: 'b', type: 'fido', displayName: 'iPhone', model: 'iCloud Keychain', passkeyType: 'synced', createdDateTime: '2026-11-20T18:30:00Z', _links: { delete: { href: '#' } } }
  ];
  enrollHref = '#';
  renderSignedIn();
  $('add-form').onsubmit = (ev) => { ev.preventDefault(); banner('Demo mode: registration is disabled.', 'info'); };
  $('btn-signout').onclick = () => banner('Demo mode: nothing to sign out of.', 'info');
  Array.from(document.querySelectorAll('#passkey-list .btn.danger')).forEach((b) => {
    b.onclick = () => banner('Demo mode: delete is disabled.', 'info');
  });
}

// ---- start ----------------------------------------------------------------------

async function start() {
  $('back-link').href = BLOG_URL;

  if (demo) { startDemo(); return; }

  // The blog (GitHub Pages) also serves this page at www.jasonfritts.me/passkeys/, because it is
  // Front Door's origin. Send anyone who lands there to the real address.
  if (!onProductionHost && /(^|\.)jasonfritts\.me$/.test(window.location.hostname)) {
    window.location.replace('https://' + DOMAIN + PAGE_PATH + window.location.search);
    return;
  }

  if (!onProductionHost) {
    show();
    banner('This page only works at https://' + DOMAIN + PAGE_PATH + ' because passkeys are tied to that domain. Add ?demo to the address to preview the layout.', 'error');
    return;
  }
  if (/^0{8}-/.test(CLIENT_ID)) {
    show();
    banner('The portal isn\'t configured yet: CLIENT_ID in config.js is still the placeholder.', 'error');
    return;
  }

  $('btn-signin').onclick = signIn;
  $('btn-verify').onclick = () => verify(null);
  $('btn-signout').onclick = () => {
    sessionStorage.removeItem(VERIFIED_KEY);
    app.logoutRedirect({ account, postLogoutRedirectUri: window.location.origin + PAGE_PATH });
  };
  $('add-form').onsubmit = (ev) => {
    ev.preventDefault();
    const name = $('passkey-name').value.trim();
    if (name) { startRegistration(name); }
  };
  $('btn-create').onclick = createPasskey;
  $('btn-cancel').onclick = () => { resetAddForm(); banner(null); };

  app = new PublicClientApplication({
    auth: {
      clientId: CLIENT_ID,
      authority: 'https://' + DOMAIN + '/' + TENANT_ID + '/',
      knownAuthorities: [DOMAIN],
      redirectUri: window.location.origin + PAGE_PATH,
      postLogoutRedirectUri: window.location.origin + PAGE_PATH
    },
    cache: { cacheLocation: 'sessionStorage' }
  });

  let pending = null;
  try {
    await app.initialize();
    const result = await app.handleRedirectPromise();
    if (result && result.account) {
      app.setActiveAccount(result.account);
      markVerified();
      if (result.accessToken) {
        tokenCache = { accessToken: result.accessToken, expiresOn: result.expiresOn };
      }
      pending = takePending();
    }
  } catch (e) {
    sessionStorage.removeItem(PENDING_KEY);
    show('signed-out');
    banner(describeError(e), 'error');
    return;
  }

  account = app.getActiveAccount() || app.getAllAccounts()[0] || null;
  if (!account) {
    show('signed-out');
    if (new URLSearchParams(window.location.search).has('signin')) { signIn(); }
    return;
  }
  app.setActiveAccount(account);

  try {
    await refresh();
  } catch (e) {
    $('who').hidden = false;
    $('who-name').textContent = account.name || account.username || '';
    if (e instanceof NeedsVerification) {
      show('verify');
      return;
    }
    show();
    banner(describeError(e), 'error');
    return;
  }

  await resumePending(pending);
}

start();
