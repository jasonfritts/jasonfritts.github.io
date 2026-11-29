/*
 * Blog "MSAL Native Sign-in" page: Native Authentication API V2 (preview) through MSAL.js,
 * following the Microsoft quickstart (CustomAuthPublicClientApplication, signInV2 / signUpV2 /
 * resetPasswordV2). Supports sign-in with password or email code, sign-up with attributes,
 * MFA verification, just-in-time MFA method registration and password reset, then shows the
 * id_token decoded.
 *
 * MSAL talks straight to https://customers.jasonfritts.me/<tenant GUID>. That custom URL domain
 * is on Azure Front Door, which adds the CORS headers this page needs (rule set NativeAuthCors).
 * window.msalCustomAuth comes from /assets/js/msal/msal-custom-auth.min.js
 * (@azure/msal-browser 5.30.0, built by tools/msal-custom-auth).
 * Passwords, codes and tokens are never logged.
 */
(function () {
  'use strict';

  var TENANT_ID = 'af3b7ac9-c9c4-456c-b59f-0c1cbc7fc98d';
  var CLIENT_ID = 'a4eeccb4-a001-4c66-9a99-f48cffa83fb4';
  var DOMAIN = 'customers.jasonfritts.me';
  var AUTHORITY = 'https://' + DOMAIN + '/' + TENANT_ID;
  var SCOPES = ['openid', 'profile', 'email', 'offline_access'];
  var PAGE = window.location.origin + '/msal-native-login/';

  var $ = function (id) { return document.getElementById(id); };
  var app = null;
  var current = null;      // the state object MSAL handed back last
  var who = '';

  // ---- UI helpers ---------------------------------------------------------------

  function setStatus(text, kind) {
    var el = $('mn-status');
    el.textContent = text;
    el.className = kind === 'error' ? 'text-danger' : kind === 'ok' ? 'text-success' : 'text-muted';
  }

  var STEPS = ['mn-start', 'mn-password', 'mn-code', 'mn-methods', 'mn-register', 'mn-attributes'];
  function showStep(id) {
    STEPS.forEach(function (s) { $(s).classList.toggle('d-none', s !== id); });
    document.querySelectorAll('.mn-who').forEach(function (el) { el.textContent = who; });
    if (id) {
      var input = $(id).querySelector('input:not([type=hidden])');
      if (input) { input.focus(); }
    }
  }

  function busy(on) {
    document.querySelectorAll('#mn-app .mn-step button, #mn-app .mn-step input, #mn-app .mn-step select')
      .forEach(function (el) { el.disabled = on; });
  }

  function log(text) {
    var li = document.createElement('li');
    li.textContent = text;
    $('mn-log').appendChild(li);
  }

  function label(method) {
    var names = { password: 'Password', email: 'Email code', oob: 'Email code', sms: 'Text message', phone: 'Text message' };
    var name = names[method.type] || method.type;
    return method.hint ? name + ' (' + method.hint + ')' : name;
  }

  // ---- errors ---------------------------------------------------------------------

  function errorText(err) {
    if (!err) { return 'Something went wrong.'; }
    if (err.isBrowserRequired && err.isBrowserRequired()) {
      return 'The service needs a browser redirect for this account, which native sign-in can\'t do. Use the regular Login page.';
    }
    if (err.isUserNotFound && err.isUserNotFound()) { return 'There is no account with that email. Choose "Create account" to sign up.'; }
    if (err.isInvalidCode && err.isInvalidCode()) { return 'That code is not correct.'; }
    if (err.isInvalidUsername && err.isInvalidUsername()) { return 'That email address isn\'t valid.'; }
    if (err.isInvalidAttributes && err.isInvalidAttributes()) {
      return 'Some details aren\'t valid: ' + (err.invalidAttributes || []).join(', ') + '.';
    }
    if (err.isInvalidPassword && err.isInvalidPassword()) {
      var inner = err.innerErrorCode;
      if (inner === 'invalidUserNameOrPassword') { return 'Wrong email or password.'; }
      return 'That password can\'t be used' + (inner ? ' (' + inner + ')' : '') + '. ' + (err.errorDescription || '');
    }
    return (err.errorDescription || 'Something went wrong.') + (err.innerErrorCode ? ' (' + err.innerErrorCode + ')' : '');
  }

  // ---- the state machine: MSAL returns a result; show whatever it asks for -----------

  function render(result) {
    if (!result) { return; }
    var state = result.state;
    current = state;
    log('state: ' + state.stateType + (result.scenario ? '  [' + result.scenario + ']' : ''));

    if (result.isFailed()) {
      setStatus(errorText(result.error), 'error');
      if (result.error && result.error.correlationId) { log('correlation id: ' + result.error.correlationId); }
      showStep('mn-start');
      return;
    }

    switch (state.stateType) {
      case 'passwordRequired':
      case 'existingAccountPasswordRequired':
        var creating = !!state.requestedPasswordAttribute;
        $('mn-password-label').textContent = creating ? 'Create a password' : 'Password';
        $('mn-password-input').autocomplete = creating ? 'new-password' : 'current-password';
        $('mn-password-input').value = '';
        setStatus(state.stateType === 'existingAccountPasswordRequired'
          ? 'You already have an account. Enter its password to sign in.'
          : creating ? 'Choose a password for your new account.' : 'Enter your password.');
        showStep('mn-password');
        return;

      case 'newPasswordRequired':
        $('mn-password-label').textContent = 'New password';
        $('mn-password-input').autocomplete = 'new-password';
        $('mn-password-input').value = '';
        setStatus('Code accepted. Choose a new password.');
        showStep('mn-password');
        return;

      case 'codeRequired':
      case 'existingAccountCodeRequired':
      case 'mfaVerificationRequired':
      case 'authMethodVerificationRequired':
        var to = state.sentTo ? ' sent to ' + state.sentTo : '';
        var len = state.codeLength ? state.codeLength + '-digit ' : '';
        $('mn-code-hint').textContent = 'Enter the ' + len + 'code' + to + '.';
        $('mn-code-input').value = '';
        setStatus({
          codeRequired: 'Check your email for a code.',
          existingAccountCodeRequired: 'You already have an account. Enter the code we sent to sign in.',
          mfaVerificationRequired: 'Second step: enter the verification code.',
          authMethodVerificationRequired: 'Enter the code to finish setting up this method.'
        }[state.stateType]);
        showStep('mn-code');
        return;

      case 'authMethodSelectionRequired':
        var list = $('mn-methods-list');
        list.textContent = '';
        state.methods.forEach(function (m) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn btn-outline-primary text-start';
          b.textContent = label(m);
          b.addEventListener('click', function () {
            log('chose method: ' + m.type);
            run(state.selectAuthMethod(m));
          });
          list.appendChild(b);
        });
        $('mn-methods-hint').textContent = result.scenario === 'signIn' && state.methods.every(function (m) { return m.type !== 'password'; })
          ? 'Second step: choose how to verify it\'s you.'
          : 'Choose how to verify.';
        setStatus('Choose a verification method.');
        showStep('mn-methods');
        return;

      case 'authMethodRegistrationRequired':
        var sel = $('mn-register-method');
        sel.textContent = '';
        state.methods.forEach(function (m, i) {
          var o = document.createElement('option');
          o.value = String(i);
          o.textContent = label(m) + (m.channels && m.channels.length ? ' via ' + m.channels.join(', ') : '');
          sel.appendChild(o);
        });
        var sync = function () {
          var m = state.methods[Number(sel.value)] || {};
          var phone = /sms|phone/i.test(m.type + ' ' + (m.channels || []).join(' '));
          $('mn-register-contact-label').textContent = phone ? 'Phone number (with country code, e.g. +15551234567)' : 'Email address';
          $('mn-register-contact').type = phone ? 'tel' : 'email';
          $('mn-register-contact').value = phone ? '' : who;
        };
        sel.onchange = sync;
        sync();
        setStatus('Set up a second verification method.');
        showStep('mn-register');
        return;

      case 'attributesRequired':
        var box = $('mn-attributes-fields');
        box.textContent = '';
        state.attributes.forEach(function (a) {
          var id = 'mn-attr-' + a.attributeId.replace(/[^A-Za-z0-9_-]/g, '_');
          var l = document.createElement('label');
          l.className = 'form-label';
          l.htmlFor = id;
          l.textContent = (a.label || a.attributeId) + (a.required ? '' : ' (optional)');
          var input = document.createElement('input');
          input.id = id;
          input.className = 'form-control mb-3';
          input.dataset.attr = a.attributeId;
          input.required = !!a.required;
          if (a.regex) { input.pattern = a.regex; }
          if (a.attributeId === 'displayName') { input.autocomplete = 'name'; }
          box.appendChild(l);
          box.appendChild(input);
        });
        setStatus('Almost done. Fill in your details.');
        showStep('mn-attributes');
        return;

      case 'signInContinuation':
        setStatus('Account ready. Signing you in…');
        return run(state.signIn({ scopes: SCOPES }));

      case 'completed':
        var account = result.data;
        if (!account) {
          var got = app.getCurrentAccount();
          account = got && got.isCompleted() ? got.data : null;
        }
        if (account && account.getIdToken()) {
          showToken(account);
        } else if (result.scenario === 'passwordReset') {
          setStatus('Password changed. Sign in with your new password.', 'ok');
          showStep('mn-start');
        } else {
          setStatus('Done, but no id_token was returned.', 'error');
          showStep('mn-start');
        }
        return;

      default:
        setStatus('MSAL returned a step this page doesn\'t handle yet: "' + state.stateType + '".', 'error');
        showStep('mn-start');
    }
  }

  function run(promise) {
    busy(true);
    return Promise.resolve(promise)
      .then(render)
      .catch(function (e) {
        setStatus(e && e.message ? e.message : String(e), 'error');
        log('error: ' + (e && (e.errorCode || e.name) || 'unknown'));
      })
      .then(function () { busy(false); });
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
  var signedIn = null;

  function showToken(account) {
    signedIn = account;
    var idToken = account.getIdToken();
    var parts = idToken.split('.');
    var header = JSON.parse(b64urlDecode(parts[0]));
    var payload = JSON.parse(b64urlDecode(parts[1]));

    showStep(null);
    setStatus('Signed in as ' + (payload.name || payload.email || payload.preferred_username || 'user') +
      ' with MSAL native authentication. This is your id_token:', 'ok');

    var tbody = $('mn-claims').querySelector('tbody');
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

    $('mn-jwt-header').textContent = JSON.stringify(header, null, 2);
    $('mn-jwt-payload').textContent = JSON.stringify(payload, null, 2);

    var raw = $('mn-jwt-raw');
    raw.textContent = '';
    ['h', 'p', 's'].forEach(function (cls, i) {
      if (i > 0) { raw.appendChild(document.createTextNode('.')); }
      var span = document.createElement('span');
      span.className = cls;
      span.textContent = parts[i] || '';
      raw.appendChild(span);
    });

    $('mn-copy').innerHTML = '<i class="far fa-copy me-1"></i>Copy raw token';
    $('mn-copy').onclick = function () {
      navigator.clipboard.writeText(idToken).then(function () {
        $('mn-copy').innerHTML = '<i class="fas fa-check me-1"></i>Copied';
      });
    };

    $('mn-actions').classList.remove('d-none');
    $('mn-token-view').classList.remove('d-none');
  }

  function hideToken() {
    $('mn-actions').classList.add('d-none');
    $('mn-token-view').classList.add('d-none');
  }

  // ---- wiring -----------------------------------------------------------------------

  function wire() {
    var flow = 'signIn';
    $('mn-start').querySelectorAll('button[data-flow]').forEach(function (b) {
      b.addEventListener('click', function () { flow = b.dataset.flow; });
    });
    $('mn-start').addEventListener('submit', function (e) {
      e.preventDefault();
      who = $('mn-email').value.trim();
      var inputs = { username: who, scopes: SCOPES };
      log('--- ' + flow + ' for ' + who);
      setStatus(flow === 'signUp' ? 'Starting sign-up…' : flow === 'reset' ? 'Starting password reset…' : 'Starting sign-in…');
      run(flow === 'signUp' ? app.signUpV2(inputs) : flow === 'reset' ? app.resetPasswordV2(inputs) : app.signInV2(inputs));
    });

    $('mn-password').addEventListener('submit', function (e) {
      e.preventDefault();
      var pw = $('mn-password-input').value;
      $('mn-password-input').value = '';
      run(current.stateType === 'newPasswordRequired' ? current.submitNewPassword(pw) : current.submitPassword(pw));
    });

    $('mn-code').addEventListener('submit', function (e) {
      e.preventDefault();
      var code = $('mn-code-input').value.trim();
      run(current.submitCode ? current.submitCode(code) : current.submitChallenge(code));
    });
    $('mn-resend').addEventListener('click', function () {
      log('resend code');
      run(current.resendCode ? current.resendCode() : current.resendChallenge());
    });

    $('mn-register').addEventListener('submit', function (e) {
      e.preventDefault();
      var m = current.methods[Number($('mn-register-method').value)];
      run(current.selectAuthMethod(m, $('mn-register-contact').value.trim()));
    });

    $('mn-attributes').addEventListener('submit', function (e) {
      e.preventDefault();
      var attrs = {};
      $('mn-attributes-fields').querySelectorAll('input[data-attr]').forEach(function (i) {
        if (i.value.trim()) { attrs[i.dataset.attr] = i.value.trim(); }
      });
      run(current.submitAttributes(attrs));
    });

    document.querySelectorAll('.mn-restart').forEach(function (b) {
      b.addEventListener('click', function () {
        current = null;
        setStatus('Sign in, or create an account, with your email.');
        showStep('mn-start');
      });
    });

    $('mn-signout').addEventListener('click', function () {
      var acct = signedIn;
      signedIn = null;
      Promise.resolve(acct && acct.signOut()).catch(function () {}).then(function () {
        hideToken();
        log('signed out');
        setStatus('Signed out. MSAL removed the tokens from this tab.');
        showStep('mn-start');
      });
    });
  }

  function init() {
    if (!window.msalCustomAuth) {
      setStatus('The MSAL library didn\'t load.', 'error');
      return;
    }
    var lib = window.msalCustomAuth;
    lib.CustomAuthPublicClientApplication.create({
      auth: {
        clientId: CLIENT_ID,
        authority: AUTHORITY,
        knownAuthorities: [DOMAIN],
        redirectUri: PAGE,
        postLogoutRedirectUri: PAGE
      },
      customAuth: {
        authApiProxyUrl: AUTHORITY,
        challengeTypes: ['password', 'oob', 'redirect'],
        // Only used to list the calls MSAL makes on this page; it adds no headers.
        requestInterceptor: {
          addAdditionalHeaderFields: function (url) {
            var u = new URL(url);
            log('POST ' + u.host + u.pathname.replace('/' + TENANT_ID, '/{tenant}'));
            return {};
          }
        }
      },
      cache: { cacheLocation: 'sessionStorage' }
    }).then(function (instance) {
      app = instance;
      wire();
      var got = app.getCurrentAccount();
      if (got && got.isCompleted() && got.data && got.data.getIdToken()) {
        showToken(got.data);
      } else {
        setStatus('Sign in, or create an account, with your email. This page uses MSAL.js and never leaves the blog.');
        showStep('mn-start');
      }
    }).catch(function (e) {
      setStatus('MSAL could not start: ' + (e && e.message ? e.message : e), 'error');
    });
  }

  init();
})();
