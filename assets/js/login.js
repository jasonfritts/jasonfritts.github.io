/*
 * Blog "Login" page: signs in with Entra External ID through MSAL.js and shows the
 * id_token decoded. Runs only in the reader's browser; nothing is sent to the blog.
 */
(function () {
  'use strict';

  var TENANT_ID = 'af3b7ac9-c9c4-456c-b59f-0c1cbc7fc98d';
  var CUSTOM_DOMAIN = 'customers.jasonfritts.me';
  var CLIENT_ID = '9f6b7c84-f3d5-428c-8e16-eff918bda5a6';
  var SITE = window.location.origin;

  var $ = function (id) { return document.getElementById(id); };
  var statusEl = $('login-status');

  function setStatus(text, isError) {
    statusEl.textContent = text;
    statusEl.className = isError ? 'text-danger' : 'text-muted';
  }

  if (!window.msal) {
    setStatus('Could not load the Microsoft sign-in library (MSAL.js). Check your connection or ad blocker and reload.', true);
    return;
  }

  var app = new msal.PublicClientApplication({
    auth: {
      clientId: CLIENT_ID,
      authority: 'https://' + CUSTOM_DOMAIN + '/' + TENANT_ID + '/',
      knownAuthorities: [CUSTOM_DOMAIN],
      redirectUri: SITE + '/login/',
      postLogoutRedirectUri: SITE + '/',
      navigateToLoginRequestUrl: false
    },
    cache: { cacheLocation: 'sessionStorage' }
  });

  var loginRequest = { scopes: ['openid', 'profile', 'email', 'offline_access'] };

  // ---- JWT helpers ------------------------------------------------------------

  function b64urlDecode(part) {
    var b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) { b64 += '='; }
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
    return new TextDecoder('utf-8').decode(bytes);
  }

  function decodeJwt(token) {
    var parts = token.split('.');
    return {
      parts: parts,
      header: JSON.parse(b64urlDecode(parts[0])),
      payload: JSON.parse(b64urlDecode(parts[1]))
    };
  }

  var TIME_CLAIMS = { exp: 1, iat: 1, nbf: 1, auth_time: 1 };

  function claimValue(name, value) {
    if (TIME_CLAIMS[name] && typeof value === 'number') {
      return value + '  (' + new Date(value * 1000).toLocaleString() + ')';
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }

  // ---- rendering ----------------------------------------------------------------

  function showSignedOut() {
    setStatus('You are not signed in.');
    $('login-actions').classList.remove('d-none');
    $('btn-signin').classList.remove('d-none');
    $('btn-signout').classList.add('d-none');
    $('btn-copy').classList.add('d-none');
    if ($('btn-passkeys')) { $('btn-passkeys').classList.add('d-none'); }
    $('token-view').classList.add('d-none');
  }

  function showToken(account, idToken) {
    var jwt = decodeJwt(idToken);
    var who = jwt.payload.name || jwt.payload.email || account.username || 'user';
    setStatus('Signed in as ' + who + '. This is the id_token Entra External ID returned:');

    $('login-actions').classList.remove('d-none');
    $('btn-signin').classList.add('d-none');
    $('btn-signout').classList.remove('d-none');
    $('btn-copy').classList.remove('d-none');
    if ($('btn-passkeys')) { $('btn-passkeys').classList.remove('d-none'); }

    var tbody = $('claims-table').querySelector('tbody');
    tbody.textContent = '';
    Object.keys(jwt.payload).forEach(function (name) {
      var tr = document.createElement('tr');
      var th = document.createElement('td');
      var td = document.createElement('td');
      th.textContent = name;
      td.textContent = claimValue(name, jwt.payload[name]);
      tr.appendChild(th);
      tr.appendChild(td);
      tbody.appendChild(tr);
    });

    $('jwt-header').textContent = JSON.stringify(jwt.header, null, 2);
    $('jwt-payload').textContent = JSON.stringify(jwt.payload, null, 2);

    var raw = $('jwt-raw');
    raw.textContent = '';
    ['h', 'p', 's'].forEach(function (cls, i) {
      if (i > 0) { raw.appendChild(document.createTextNode('.')); }
      var span = document.createElement('span');
      span.className = cls;
      span.textContent = jwt.parts[i] || '';
      raw.appendChild(span);
    });

    $('btn-copy').onclick = function () {
      navigator.clipboard.writeText(idToken).then(function () {
        $('btn-copy').innerHTML = '<i class="fas fa-check me-1"></i>Copied';
      });
    };

    $('token-view').classList.remove('d-none');
  }

  function signIn() {
    setStatus('Redirecting to sign-in…');
    app.loginRedirect(loginRequest).catch(function (e) {
      setStatus('Sign-in could not start: ' + (e.errorMessage || e.message), true);
    });
  }

  $('btn-signin').onclick = signIn;
  $('btn-signout').onclick = function () {
    app.logoutRedirect({ account: app.getActiveAccount() });
  };

  // ---- start --------------------------------------------------------------------

  app.initialize()
    .then(function () { return app.handleRedirectPromise(); })
    .then(function (result) {
      if (result && result.account) {
        app.setActiveAccount(result.account);
        showToken(result.account, result.idToken);
        return;
      }

      var account = app.getActiveAccount() || app.getAllAccounts()[0];
      if (account && account.idToken) {
        app.setActiveAccount(account);
        showToken(account, account.idToken);
        return;
      }

      // The top-bar "Login" link adds ?signin=1 so it goes straight to the sign-in page.
      if (new URLSearchParams(window.location.search).has('signin')) {
        signIn();
        return;
      }

      showSignedOut();
    })
    .catch(function (e) {
      showSignedOut();
      setStatus('Sign-in failed: ' + (e.errorMessage || e.message || e), true);
    });
})();
