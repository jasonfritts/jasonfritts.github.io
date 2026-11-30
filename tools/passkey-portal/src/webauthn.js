/*
 * Pure helpers that turn the credential management API's JSON into WebAuthn objects and back.
 * No DOM, no network: unit-tested in test/webauthn.test.mjs.
 */

export function base64urlToBuffer(value) {
  let b64 = String(value).replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) { b64 += '='; }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
  return bytes.buffer;
}

export function bufferToBase64url(buffer) {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) { bin += String.fromCharCode(bytes[i]); }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/*
 * Credential IDs in excludeCredentials can come in "URL token" form: base64url without padding,
 * plus one trailing digit (0-2) that says how many '=' were removed. Microsoft's passkey sample
 * strips that digit before decoding. Only strip when the digit is consistent with the length.
 */
export function normalizeCredentialId(id) {
  const s = String(id);
  const last = s.charAt(s.length - 1);
  if (s.length > 1 && last >= '0' && last <= '2' && (s.length - 1 + Number(last)) % 4 === 0) {
    return s.slice(0, -1);
  }
  return s;
}

/*
 * Builds the options for navigator.credentials.create() from the begin-registration response's
 * publicKey object.
 *  - rpId: the custom URL domain. The API returns the tenant's default *.ciamlogin.com host,
 *    which the browser would reject on customers.jasonfritts.me.
 *  - authenticatorAttachment is dropped: the API sends "cross-platform", which would hide
 *    Windows Hello, iCloud Keychain and Google Password Manager.
 */
export function toCreationOptions(publicKey, rpId, defaultTimeoutMs = 120000) {
  if (!publicKey || !publicKey.challenge || !publicKey.user || !publicKey.user.id) {
    throw new Error('The begin-registration response had no usable publicKey options.');
  }
  const options = {
    ...publicKey,
    rp: { ...publicKey.rp, id: rpId },
    user: { ...publicKey.user, id: base64urlToBuffer(publicKey.user.id) },
    challenge: base64urlToBuffer(publicKey.challenge),
    timeout: publicKey.timeout > 0 ? publicKey.timeout : defaultTimeoutMs,
    excludeCredentials: (publicKey.excludeCredentials || []).map((c) => ({
      ...c,
      id: base64urlToBuffer(normalizeCredentialId(c.id)),
      transports: c.transports && c.transports.length ? c.transports : undefined
    }))
  };
  if (options.authenticatorSelection) {
    options.authenticatorSelection = { ...options.authenticatorSelection };
    delete options.authenticatorSelection.authenticatorAttachment;
  }
  if (!options.hints || !options.hints.length) { delete options.hints; }
  if (publicKey.extensions) {
    options.extensions = fixCredProtect(publicKey.extensions);
  }
  return options;
}

/*
 * The API asks for credentialProtectionPolicy "userVerificationOptional" with
 * enforceCredentialProtectionPolicy true. That is the default policy, and Chromium rejects
 * enforcing it ("Requested protection policy is inconsistent or incongruent with other requested
 * parameters", PROTECTION_POLICY_INCONSISTENT in authenticator_common_impl.cc). Enforcing the
 * default changes nothing, so drop the enforce flag in that case and keep everything else.
 */
export function fixCredProtect(extensions) {
  const ext = { ...extensions };
  const policy = ext.credentialProtectionPolicy;
  if (ext.enforceCredentialProtectionPolicy && (!policy || policy === 'userVerificationOptional')) {
    delete ext.enforceCredentialProtectionPolicy;
  }
  return ext;
}

/* Builds the activate request body from the PublicKeyCredential the browser returned. */
export function toActivateBody(credential, continuationToken, displayName) {
  let extensionResults;
  try {
    const results = credential.getClientExtensionResults ? credential.getClientExtensionResults() : null;
    if (results && Object.keys(results).length) { extensionResults = JSON.stringify(results); }
  } catch (e) { /* optional; leave it out */ }

  const body = {
    continuationToken,
    publicKeyCredential: {
      id: credential.id,
      attestationObject: bufferToBase64url(credential.response.attestationObject),
      clientDataJSON: bufferToBase64url(credential.response.clientDataJSON)
    }
  };
  if (extensionResults) { body.publicKeyCredential.clientExtensionResults = extensionResults; }
  if (displayName) { body.displayName = displayName; }
  return body;
}

/*
 * HAL links come back as paths ("/{tenant}/api/v1.0/...") but could be absolute URLs on the
 * tenant's default host. The page and the API share an origin, so keep only path + query.
 */
export function toSameOriginPath(href) {
  const url = new URL(href, 'https://placeholder.invalid');
  return url.pathname + url.search;
}
