# Passkey portal

Lets Entra External ID users (tenant `ciamjafritts`) list, add and delete their own passkeys, using the
[credential management API](https://learn.microsoft.com/en-us/entra/identity-platform/reference-credential-management-api).
Entra has no built-in passkey registration page for external tenants, so this is that page.

It is served at **https://customers.jasonfritts.me/passkeys/**:

```
Browser ──► customers.jasonfritts.me (Azure Front Door)
              ├─ /passkeys/*                  → Azure Storage static website ($web/passkeys/)
              └─ everything else (/<tenant>/…) → ciamjafritts.ciamlogin.com (Entra, unchanged)
```

Why that host:

- **Relying party ID.** Passkeys are registered for `customers.jasonfritts.me`. WebAuthn only lets a page
  register for its own host or a parent of it, so the page can't live on `www.jasonfritts.me` or a sibling
  subdomain.
- **Same origin as the API.** The page calls `/<tenant>/api/v1.0/me/methods` on its own origin, so no CORS
  rule or proxy is involved.

This folder is excluded from the Jekyll build (`tools` is in `_config.yml`'s `exclude`).

## Files

| Path | What it is |
|---|---|
| `src/index.html`, `src/portal.css` | Page and styles. No inline script or style, so a strict CSP works. |
| `src/portal.js` | MSAL sign-in, list, register, delete, MFA re-verification. |
| `src/api.js` | Calls to the credential management API. |
| `src/webauthn.js` | Converts API JSON to WebAuthn options and back (RP ID override, base64url). |
| `src/config.js` | Tenant, domain, client ID, scope. **Set `CLIENT_ID` before deploying.** |
| `build.mjs` | Bundles MSAL + the page into `dist/passkeys/` with content-hashed JS and CSS names. |
| `serve.mjs` | Local preview at `http://localhost:4321/passkeys/?demo` (sample data only). |
| `test/` | Unit tests for `webauthn.js`. |

```powershell
npm install
npm test
npm run build
npm run serve
```

Locally the page only shows a notice. Sign-in and passkeys work only on `https://customers.jasonfritts.me/passkeys/`.
Add `?demo` to preview the layout with sample data.

## How it behaves

1. **Sign in.** MSAL.js (redirect flow) uses the authority `https://customers.jasonfritts.me/<tenant>/`. It requests the scope
   `api://6bf38b3c-a70f-49aa-a1d9-10e4cc74dde9/Me.UserAuthenticationMethod.Passkey.ReadWrite`, plus a claims
   request (`acrs: urn:user:registersecurityinfo`, `amr: ngcmfa`) that asks for a token showing recent MFA. This follows
   [Microsoft's passkey sample](https://github.com/Azure-Samples/ms-identity-ciam-native-javascript-samples/tree/main/passkey-sample).
2. **List.** `GET /<tenant>/api/v1.0/me/methods` shows the `fido` methods. *Add a passkey* appears only when
   `_links.enroll` has a `fido` entry. Otherwise the account isn't eligible, for example an email-OTP or social account.
3. **Add.**
   - Registration needs MFA within the last 5 minutes. If the last interactive sign-in is older than 4 minutes, the page
     redirects to sign in again (`prompt=login`) and then continues where it left off.
   - The page then POSTs to the enroll link and rewrites `publicKey.rp.id` to `customers.jasonfritts.me`. It also drops
     `authenticatorAttachment`, which would otherwise hide Windows Hello and phone passkeys.
   - The user then selects **Create passkey**. That separate click is there because Safari only allows
     `navigator.credentials.create()` during a user gesture.
   - Finally the page POSTs the result to the activate link.
4. **Delete.** The user confirms, then the page sends `DELETE` to the passkey's `delete` link.

Errors show the API's message along with its `traceId` and `correlationId`. Tokens are never logged.

## Setup

### 1. Tenant (Entra admin center, external tenant)

1. **Authentication methods → Passkey (FIDO2):**
   - Enable it and target All users.
   - On the **Configure** tab, set *Allow self-service set up* to **Yes**.
   - In the profile, allow both **synced** and **device-bound** passkeys, and set *Enforce attestation* to **No**.
2. **Require MFA** for the portal app with a Conditional Access policy (email OTP or SMS). Users must complete MFA before
   they can register.
3. **Create the credential management API's service principal** (once). In Graph Explorer, signed in as an admin of the
   external tenant:
   ```http
   POST https://graph.microsoft.com/v1.0/servicePrincipals
   Content-Type: application/json

   { "appId": "6bf38b3c-a70f-49aa-a1d9-10e4cc74dde9" }
   ```
4. **App registration "Passkey portal":**
   - Platform **Single-page application**, redirect URI `https://customers.jasonfritts.me/passkeys/`.
   - API permissions → *APIs my organization uses* → `6bf38b3c-a70f-49aa-a1d9-10e4cc74dde9` →
     delegated `Me.UserAuthenticationMethod.Passkey.ReadWrite`. Grant admin consent.
   - Add the app to the sign-up/sign-in user flow.
   - Put its Application (client) ID in `src/config.js` as `CLIENT_ID`.

### 2. Storage (same subscription as Front Door)

```powershell
az storage account create -g <rg> -n <account> --sku Standard_LRS --kind StorageV2 --min-tls-version TLS1_2 --allow-blob-public-access false
```

```powershell
az storage blob service-properties update --account-name <account> --static-website --index-document index.html --auth-mode login
```

Note the static website endpoint, `<account>.<zone>.web.core.windows.net`. It's the Front Door origin.

### 3. Front Door (the profile that already serves customers.jasonfritts.me)

1. **Origin group** `passkey-portal`:
   - one origin of type *Storage (static website)*
   - origin host header set to the `web.core.windows.net` host
   - health probe `HEAD /passkeys/`
2. **Route** `passkey-portal` on the `customers.jasonfritts.me` domain:
   - patterns `/passkeys` and `/passkeys/*`
   - HTTPS only, redirect HTTP to HTTPS
   - forwards to the `passkey-portal` origin group
   - caching on, with query strings ignored

   Front Door picks the most specific pattern, so the existing Entra route (`/*`) keeps everything else. Don't attach
   the `NativeAuthCors` rule set to this route.
3. **Rule set** for this route only, which modifies the response headers:
   - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'; object-src 'none'`
   - `Referrer-Policy: no-referrer`
   - `X-Content-Type-Options: nosniff`

   Keep `frame-src` and `frame-ancestors` at `'self'`, not `'none'`. MSAL can renew tokens in a hidden iframe that loads
   this same page.
4. **Check nothing else broke:** `/login/`, `/native-login/`, `/msal-native-login/` and the Entra sign-in page.

### 4. Deploy

```powershell
npm run build
```

```powershell
az storage blob upload-batch --account-name <account> --auth-mode login -d '$web' -s dist --overwrite --content-cache-control "public, max-age=31536000, immutable" --pattern "passkeys/portal-*"
```

```powershell
az storage blob upload --account-name <account> --auth-mode login -c '$web' -n passkeys/index.html -f dist/passkeys/index.html --overwrite --content-cache-control "no-store" --content-type "text/html; charset=utf-8"
```

Upload the hashed assets first and `index.html` last, so the live page never points at files that don't exist yet.
Old `portal-*.js` and `portal-*.css` files can be deleted after a deploy.

Purge `/passkeys/*` in Front Door if a stale `index.html` is cached.

## Test checklist

| Case | Expected |
|---|---|
| Windows Hello, same device | Registers and appears in the list |
| iPhone through QR code from desktop Chrome | Registers as synced |
| FIDO2 security key | Registers as device-bound |
| Sign in through the blog's `/login/` with the new passkey | Offered and works. This proves the RP ID is right. |
| Add a passkey more than 5 minutes after signing in | Asked to sign in again, then registration continues |
| Email-OTP-only account | "Passkeys aren't available for this account" |
| Delete a passkey | Removed from the list. Sign-in falls back to password. |
