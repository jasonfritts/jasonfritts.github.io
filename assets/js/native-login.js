/*
 * Blog "Native Sign-in" page: embedded sign-in with the Entra External ID
 * Native Authentication API V2 (preview), then shows the id_token decoded.
 *
 * Flow (all links come back as relative paths and are resolved against PROXY):
 *   1. POST /{tenant}/oauth2/v2.0/authorize-challenge   (form)  -> 401 + continuation_token + sign_in link
 *   2. POST sign_in link {continuationToken, username}  (JSON)  -> methods to challenge
 *   3. POST method challenge link {continuationToken}            -> action "verify"
 *   4. POST verify link {continuationToken, password | otp}      -> state "continue"
 *   5. POST continue link (form continuation_token)              -> {code}
 *   6. POST /{tenant}/oauth2/v2.0/token (form, authorization_code) -> id_token
 *
 * The browser can't call ciamjafritts.ciamlogin.com directly (no CORS), so every call
 * goes through https://nativeauth.jasonfritts.me, a Cloudflare Worker that forwards to it
 * (source: tools/nativeauth-proxy/worker.js). Passwords and tokens are never logged.
 */
(function () {
  'use strict';

  var TENANT_ID = 'af3b7ac9-c9c4-456c-b59f-0c1cbc7fc98d';
  var CLIENT_ID = 'a4eeccb4-a001-4c66-9a99-f48cffa83fb4';
  var PROXY = 'https://nativeauth.jasonfritts.me';
  var SCOPES = 'openid profile email offline_access';
  var AUTHZ_PATH = '/' + TENANT_ID + '/oauth2/v2.0/authorize-challenge';
  var TOKEN_PATH = '/' + TENANT_ID + '/oauth2/v2.0/token';
  var STORE_KEY = 'nativeAuth.idToken';

  var $ = function (id) { return document.getElementById(id); };
  var flow = { ct: null, username: '', verifyHref: null, methodType: null };

  // ---- UI helpers ---------------------------------------------------------------

  function setStatus(text, kind) {
    var el = $('native-status');
    el.textContent = text;
    el.className = kind === 'error' ? 'text-danger' : kind === 'ok' ? 'text-success' : 'text-muted';
  }

  function showStep(id) {
    ['step-username', 'step-password', 'step-code'].forEach(function (s) {
      $(s).classList.toggle('d-none', s !== id);
    });
    if (id) {
      var input = $(id).querySelector('input');
      if (input) { input.focus(); }
    }
  }

  function busy(on) {
    document.querySelectorAll('#native-app form button, #native-app form input').forEach(function (el) {
      el.disabled = on;
    });
  }

  function log(method, path, status) {
    var li = document.createElement('li');
    li.textContent = method + ' ' + path + ' → ' + status;
    $('native-log').appendChild(li);
  }

  // ---- HTTP -----------------------------------------------------------------------

  // Links usually come back as "/{tenant}/...", but some (like "continue") can be full
  // URLs on ciamjafritts.ciamlogin.com. Either way, send only the path to the proxy.
  function toPath(href) {
    if (/^https?:\/\//i.test(href)) {
      var u = new URL(href);
      return u.pathname + u.search;
    }
    return href;
  }

  function send(path, opts) {
    path = toPath(path);
    return fetch(PROXY + path, opts).then(function (res) {
      log(opts.method, path, res.status);
      return res.text().then(function (text) {
        var body = {};
        if (text) {
          try { body = JSON.parse(text); } catch (e) { body = { error: text }; }
        }
        body._status = res.status;
        return body;
      });
    }, function () {
      log(opts.method, path, 'network/CORS error');
      throw new Error('Could not reach the sign-in proxy (' + PROXY + ') for ' + path + '.');
    });
  }

  function postForm(path, fields) {
    return send(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(fields).toString()
    });
  }

  function postJson(path, obj) {
    return send(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/hal+json' },
      body: JSON.stringify(obj)
    });
  }

  function link(res, name) {
    var l = res && res._links && res._links[name];
    return l && l.href;
  }

  function errorText(res) {
    var e = res.error;
    if (!e) { return null; }
    if (typeof e === 'string') { return res.error_description || e; }
    var inner = e.innerError && e.innerError.code;
    if (inner === 'invalidUserNameOrPassword') { return 'Wrong email or password.'; }
    if (inner === 'invalidOneTimeCode') { return 'That code is not correct.'; }
    if (e.code === 'expiredToken') { return 'This sign-in attempt expired. Start over.'; }
    return (e.message || e.code || 'Unknown error') + (inner ? ' (' + inner + ')' : '');
  }

  // ---- the native auth flow ---------------------------------------------------------

  function start(username) {
    flow = { ct: null, username: username, verifyHref: null, methodType: null };
    setStatus('Starting sign-in…');
    return postForm(AUTHZ_PATH, { client_id: CLIENT_ID, scope: SCOPES, response_type: 'code' })
      .then(function (res) {
        if (!res.continuation_token || !res.sign_in) {
          throw new Error(errorText(res) || 'The service did not offer a sign-in journey.');
        }
        return postJson(res.sign_in, { continuationToken: res.continuation_token, username: username });
      })
      .then(handle);
  }

  function handle(res) {
    var err = errorText(res);
    if (err) {
      setStatus(err, 'error');
      if (res.error && res.error.code === 'expiredToken') { showStep('step-username'); }
      return;
    }
    if (res.continuationToken) { flow.ct = res.continuationToken; }
    if (res.continuation_token) { flow.ct = res.continuation_token; }

    if (res.code) { return redeem(res.code); }

    switch (res.state) {
      case 'redirect':
        setStatus('The service asked for a browser redirect, so native sign-in can\'t continue. ' +
          'Usually this means there is no email-and-password account for that address in this tenant. ' +
          'Check the email, or use the regular Login page.', 'error');
        showStep('step-username');
        return;

      case 'continue':
        setStatus('Finishing sign-in…');
        log('(next)', 'continue link: ' + (link(res, 'continue') || '(none, using authorize-challenge)'), '');
        return postForm(link(res, 'continue') || AUTHZ_PATH, { continuation_token: flow.ct }).then(handle);

      case 'interactionRequired':
        if (res.action === 'challenge') { return challenge(res); }
        if (res.action === 'verify') { return askToVerify(res); }
        setStatus('The service asked for a step this demo doesn\'t support yet: "' + res.action + '".', 'error');
        return;

      default:
        setStatus('Unexpected response from the service (state "' + res.state + '").', 'error');
    }
  }

  function challenge(res) {
    var methods = (res._embedded && res._embedded.methods) || [];
    var pick = methods.filter(function (m) { return m.type === 'password'; })[0] ||
      methods.filter(function (m) { return m.type === 'email'; })[0] ||
      methods[0];
    if (!pick) {
      setStatus('No sign-in method is available for this account.', 'error');
      return;
    }
    flow.methodType = pick.type;
    return postJson(pick._links.challenge.href, { continuationToken: flow.ct }).then(handle);
  }

  function askToVerify(res) {
    flow.verifyHref = link(res, 'verify');
    var type = res.type || flow.methodType;
    document.querySelectorAll('.native-who').forEach(function (el) { el.textContent = flow.username; });
    if (type === 'password') {
      setStatus('Enter your password.');
      $('native-password').value = '';
      showStep('step-password');
    } else {
      var hint = res.hint ? ' sent to ' + res.hint : '';
      var len = res.codeLength ? res.codeLength + '-digit ' : '';
      $('native-code-hint').textContent = 'Enter the ' + len + 'code' + hint + '.';
      setStatus('Check your ' + (type || 'email') + ' for a code.');
      $('native-code').value = '';
      showStep('step-code');
    }
  }

  function verify(fields) {
    fields.continuationToken = flow.ct;
    return postJson(flow.verifyHref, fields).then(handle);
  }

  function redeem(code) {
    setStatus('Getting your tokens…');
    return postForm(TOKEN_PATH, { client_id: CLIENT_ID, grant_type: 'authorization_code', code: code, scope: SCOPES })
      .then(function (res) {
        if (!res.id_token) { throw new Error(errorText(res) || 'No id_token was returned.'); }
        sessionStorage.setItem(STORE_KEY, res.id_token);
        showToken(res.id_token);
      });
  }

  // ---- token display -------------------------------------------------------------

  function b64urlDecode(part) {
    var b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) { b64 += '='; }
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
    return new TextDecoder('utf-8').decode(bytes);
  }

  var TIME_CLAIMS = { exp: 1, iat: 1, nbf: 1, auth_time: 1 };

  function showToken(idToken) {
    var parts = idToken.split('.');
    var header = JSON.parse(b64urlDecode(parts[0]));
    var payload = JSON.parse(b64urlDecode(parts[1]));

    showStep(null);
    setStatus('Signed in as ' + (payload.name || payload.email || payload.preferred_username || 'user') +
      ' with native authentication. This is your id_token:', 'ok');

    var tbody = $('native-claims').querySelector('tbody');
    tbody.textContent = '';
    Object.keys(payload).forEach(function (name) {
      var v = payload[name];
      var tr = document.createElement('tr');
      var a = document.createElement('td');
      var b = document.createElement('td');
      a.textContent = name;
      b.textContent = TIME_CLAIMS[name] && typeof v === 'number'
        ? v + '  (' + new Date(v * 1000).toLocaleString() + ')'
        : typeof v === 'object' ? JSON.stringify(v) : String(v);
      tr.appendChild(a);
      tr.appendChild(b);
      tbody.appendChild(tr);
    });

    $('native-jwt-header').textContent = JSON.stringify(header, null, 2);
    $('native-jwt-payload').textContent = JSON.stringify(payload, null, 2);

    var raw = $('native-jwt-raw');
    raw.textContent = '';
    ['h', 'p', 's'].forEach(function (cls, i) {
      if (i > 0) { raw.appendChild(document.createTextNode('.')); }
      var span = document.createElement('span');
      span.className = cls;
      span.textContent = parts[i] || '';
      raw.appendChild(span);
    });

    $('native-copy').onclick = function () {
      navigator.clipboard.writeText(idToken).then(function () {
        $('native-copy').innerHTML = '<i class="fas fa-check me-1"></i>Copied';
      });
    };

    $('native-actions').classList.remove('d-none');
    $('native-token-view').classList.remove('d-none');
  }

  function signOut() {
    sessionStorage.removeItem(STORE_KEY);
    $('native-actions').classList.add('d-none');
    $('native-token-view').classList.add('d-none');
    $('native-copy').innerHTML = '<i class="far fa-copy me-1"></i>Copy raw token';
    setStatus('Signed out. The tokens were removed from this tab.');
    showStep('step-username');
  }

  // ---- wiring -----------------------------------------------------------------------

  function run(promise) {
    busy(true);
    return Promise.resolve(promise)
      .catch(function (e) { setStatus(e.message || String(e), 'error'); })
      .then(function () { busy(false); });
  }

  $('step-username').addEventListener('submit', function (e) {
    e.preventDefault();
    run(start($('native-username').value.trim()));
  });
  $('step-password').addEventListener('submit', function (e) {
    e.preventDefault();
    run(verify({ password: $('native-password').value }).then(function () {
      $('native-password').value = '';
    }));
  });
  $('step-code').addEventListener('submit', function (e) {
    e.preventDefault();
    run(verify({ otp: $('native-code').value.trim() }));
  });
  document.querySelectorAll('.native-restart').forEach(function (b) {
    b.addEventListener('click', function () {
      setStatus('Sign in with your email account.');
      showStep('step-username');
    });
  });
  $('native-signout').addEventListener('click', signOut);

  var saved = sessionStorage.getItem(STORE_KEY);
  if (saved) {
    try { showToken(saved); } catch (e) { sessionStorage.removeItem(STORE_KEY); showStep('step-username'); }
  } else {
    showStep('step-username');
  }
})();
