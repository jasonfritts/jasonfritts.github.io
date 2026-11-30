/*
 * Builds dist/passkeys/: index.html plus content-hashed portal-<hash>.js and portal-<hash>.css,
 * so the HTML can be served no-store while the assets are cached for a long time.
 * Upload dist/ to the storage account's $web container (see README.md).
 */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = 'dist/passkeys';
rmSync('dist', { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

const js = await build({
  entryPoints: ['src/portal.js'],
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  legalComments: 'inline',
  write: false
});
const jsText = js.outputFiles[0].text;
const jsName = `portal-${hash(jsText)}.js`;
writeFileSync(`${OUT}/${jsName}`, jsText);

const cssText = readFileSync('src/portal.css', 'utf8');
const cssName = `portal-${hash(cssText)}.css`;
writeFileSync(`${OUT}/${cssName}`, cssText);

const html = readFileSync('src/index.html', 'utf8')
  .replace('{{JS}}', jsName)
  .replace('{{CSS}}', cssName);
writeFileSync(`${OUT}/index.html`, html);

console.log(`Built ${OUT}/index.html, ${jsName} (${(jsText.length / 1024).toFixed(0)} KB), ${cssName}`);

// --publish: replace the blog's /passkeys/ folder with this build. GitHub Pages serves it at
// www.jasonfritts.me/passkeys/, and Azure Front Door uses that as the origin for
// customers.jasonfritts.me/passkeys/.
if (process.argv.includes('--publish')) {
  const target = fileURLToPath(new URL('../../passkeys', import.meta.url));
  rmSync(target, { recursive: true, force: true });
  cpSync(OUT, target, { recursive: true });
  console.log(`Published to ${target}`);
}
