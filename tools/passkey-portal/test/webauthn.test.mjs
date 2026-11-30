import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  base64urlToBuffer, bufferToBase64url, normalizeCredentialId, toCreationOptions, toActivateBody, toSameOriginPath,
  fixCredProtect
} from '../src/webauthn.js';

const bytes = (buf) => Array.from(new Uint8Array(buf));

test('base64url round-trips every padding length', () => {
  for (const input of [[1], [1, 2], [1, 2, 3], [251, 255, 191, 62, 63]]) {
    const encoded = bufferToBase64url(new Uint8Array(input).buffer);
    assert.doesNotMatch(encoded, /[+/=]/);
    assert.deepEqual(bytes(base64urlToBuffer(encoded)), input);
  }
});

test('normalizeCredentialId strips a URL-token padding digit only when it fits', () => {
  // 3 bytes -> "AQID" (no padding) -> URL token "AQID0"
  assert.equal(normalizeCredentialId('AQID0'), 'AQID');
  // 1 byte -> "AQ==" -> "AQ" + "2"
  assert.equal(normalizeCredentialId('AQ2'), 'AQ');
  // 2 bytes -> "AQI=" -> "AQI" + "1"
  assert.equal(normalizeCredentialId('AQI1'), 'AQI');
  // Plain base64url that doesn't fit the pattern is left alone
  assert.equal(normalizeCredentialId('AQIDBA'), 'AQIDBA');
  assert.equal(normalizeCredentialId('AQIDBAU'), 'AQIDBAU');
});

const beginPublicKey = {
  rp: { id: 'ciamjafritts.ciamlogin.com', name: 'Microsoft' },
  user: { id: 'AQID', name: 'u@example.com', displayName: 'U' },
  challenge: 'BAUG',
  pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
  timeout: 0,
  excludeCredentials: [{ type: 'public-key', id: 'BwgJ0', transports: [] }],
  authenticatorSelection: { authenticatorAttachment: 'cross-platform', requireResidentKey: true, userVerification: 'required' },
  attestation: 'direct',
  extensions: { hmacCreateSecret: true, enforceCredentialProtectionPolicy: true, credentialProtectionPolicy: 'userVerificationOptional' }
};

test('enforcing the default credProtect policy is dropped (Chromium rejects it)', () => {
  const o = toCreationOptions(beginPublicKey, 'customers.jasonfritts.me');
  assert.deepEqual(o.extensions, { hmacCreateSecret: true, credentialProtectionPolicy: 'userVerificationOptional' });
  assert.equal(beginPublicKey.extensions.enforceCredentialProtectionPolicy, true);
  // Stronger policies keep their enforce flag
  assert.deepEqual(
    fixCredProtect({ credentialProtectionPolicy: 'userVerificationRequired', enforceCredentialProtectionPolicy: true }),
    { credentialProtectionPolicy: 'userVerificationRequired', enforceCredentialProtectionPolicy: true }
  );
  assert.deepEqual(fixCredProtect({ enforceCredentialProtectionPolicy: true }), {});
});

test('toCreationOptions overrides the RP ID, decodes buffers and drops the attachment', () => {
  const o = toCreationOptions(beginPublicKey, 'customers.jasonfritts.me');
  assert.equal(o.rp.id, 'customers.jasonfritts.me');
  assert.equal(o.rp.name, 'Microsoft');
  assert.deepEqual(bytes(o.user.id), [1, 2, 3]);
  assert.deepEqual(bytes(o.challenge), [4, 5, 6]);
  assert.deepEqual(bytes(o.excludeCredentials[0].id), [7, 8, 9]);
  assert.equal(o.excludeCredentials[0].transports, undefined);
  assert.equal(o.timeout, 120000);
  assert.equal('authenticatorAttachment' in o.authenticatorSelection, false);
  assert.equal(o.authenticatorSelection.userVerification, 'required');
  assert.equal(o.attestation, 'direct');
  assert.equal(o.extensions.hmacCreateSecret, true);
  // The API response object is not mutated
  assert.equal(beginPublicKey.authenticatorSelection.authenticatorAttachment, 'cross-platform');
  assert.equal(beginPublicKey.rp.id, 'ciamjafritts.ciamlogin.com');
});

test('toCreationOptions rejects a response without a challenge', () => {
  assert.throws(() => toCreationOptions({ user: { id: 'AQ' } }, 'x'), /publicKey/);
});

test('toActivateBody flattens the credential', () => {
  const credential = {
    id: 'cred-id',
    response: { attestationObject: new Uint8Array([1, 2]).buffer, clientDataJSON: new Uint8Array([3]).buffer },
    getClientExtensionResults: () => ({ credProps: { rk: true } })
  };
  assert.deepEqual(toActivateBody(credential, 'ct', 'Laptop'), {
    continuationToken: 'ct',
    displayName: 'Laptop',
    publicKeyCredential: {
      id: 'cred-id',
      attestationObject: 'AQI',
      clientDataJSON: 'Aw',
      clientExtensionResults: '{"credProps":{"rk":true}}'
    }
  });
});

test('toSameOriginPath keeps only path and query', () => {
  assert.equal(toSameOriginPath('/t/api/v1.0/me/methods/fido'), '/t/api/v1.0/me/methods/fido');
  assert.equal(toSameOriginPath('https://ciamjafritts.ciamlogin.com/t/api/v1.0/me/methods/fido/x/activate?a=1'), '/t/api/v1.0/me/methods/fido/x/activate?a=1');
});
