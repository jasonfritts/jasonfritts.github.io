/*
 * Settings for the passkey portal. Fill in CLIENT_ID once the "Passkey portal" app registration
 * exists (SPA platform, redirect URI https://customers.jasonfritts.me/passkeys/).
 */
export const TENANT_ID = 'af3b7ac9-c9c4-456c-b59f-0c1cbc7fc98d';

// Entra custom URL domain. Also the passkey relying party ID, so the page must be served from it.
export const DOMAIN = 'customers.jasonfritts.me';

// Application (client) ID of the "Passkey portal" app registration.
export const CLIENT_ID = '34a276bd-243f-4cf8-8e87-384b33295d21';

// Path the page is served at; also the MSAL redirect URI.
export const PAGE_PATH = '/passkeys/';

// Credential management API (appId 6bf38b3c-...), least-privileged scope that can register and delete.
export const API_SCOPE = 'api://6bf38b3c-a70f-49aa-a1d9-10e4cc74dde9/Me.UserAuthenticationMethod.Passkey.ReadWrite';

// Asks Entra for a token that shows a recent MFA, as Microsoft's passkey sample does.
export const API_CLAIMS = JSON.stringify({
  access_token: {
    acrs: { essential: true, values: ['urn:user:registersecurityinfo'] },
    amr: { essential: true, values: ['ngcmfa'] }
  }
});

// Registration needs MFA within the last 5 minutes. Re-verify a little before that.
export const FRESH_MFA_MS = 4 * 60 * 1000;

// Where "Back to the blog" points.
export const BLOG_URL = 'https://www.jasonfritts.me/';
