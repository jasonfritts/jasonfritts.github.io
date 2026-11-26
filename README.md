# AAD Support Notes

Source for <https://www.jasonfritts.me>, migrated from WordPress to a [Jekyll](https://jekyllrb.com) site
using the [Chirpy](https://github.com/cotes2020/jekyll-theme-chirpy) theme, hosted on GitHub Pages.

## Layout

| Path | What it is |
|---|---|
| `_posts/` | One Markdown file per post (`YYYY-MM-DD-slug.md`) |
| `wp-content/uploads/` | Images, kept at their old WordPress paths so existing image links still work |
| `_tabs/about.md` | The About page |
| `_config.yml` | Site settings (title, URL, permalinks, theme options) |
| `.github/workflows/pages-deploy.yml` | Builds and publishes the site on every push to `main` |
| `tools/wordpress-import/convert.ps1` | The one-time script that converted the WordPress posts |

Post URLs use the same pattern as WordPress (`/:year/:month/:day/:slug/`). Posts with very long slugs
have a shorter filename and a `slug:` line in their front matter that keeps the original URL.

## Writing a new post (VS Code)

Open this folder in VS Code (**File → Open Folder → `C:\Code\Blog`**), then:

1. **Terminal → Run Task… → New post**, and type the title. This creates
   `_posts/YYYY-MM-DD-your-title.md` with the header filled in and opens it.
   (**New draft** does the same in `_drafts/`; drafts are never published.
   To publish one, move it into `_posts/` and put the date in front of its file name.)
2. Write in Markdown. `Ctrl+K V` opens a live preview beside the editor.
3. **Screenshots:** copy and press `Ctrl+V` in the post (or drag an image file in). VS Code saves
   it to `assets/img/posts/<post file name>/` and inserts the link. Add a caption by putting
   `_Caption text_` on the line under the image.
4. **Snippets** — type the word and press `Tab`:
   `post` (header), `img` (image + caption), `code` (code block), `tip` (highlighted box),
   `youtube` (video embed).
5. **Publish:** Source Control panel (`Ctrl+Shift+G`) → type a message → **Commit**.
   It commits everything and pushes in one step. The site updates about a minute later;
   if a link or image is broken, the run in the repo's **Actions** tab turns red and the
   live site stays as it was until it's fixed.

Pasted images get links relative to the post (`../assets/...`) so the VS Code preview works;
`_plugins/relative-asset-links.rb` turns them into `/assets/...` links when the site is built.

### Writing by hand

Add `_posts/2026-12-01-my-post-title.md`:

```markdown
---
title: "My post title"
date: 2026-12-01 09:00:00 -0500
categories: [Azure]
tags: [EntraID, B2C]
---

Post text in Markdown.

![Screenshot](/assets/img/posts/my-screenshot.png)
_Optional caption_
```

Commit and push. GitHub builds and publishes the site in about a minute.

## Going live (one-time steps)

1. **Install Git or [GitHub Desktop](https://desktop.github.com)** and create a GitHub repository
   named `jasonfritts.github.io` (this exact name makes it the account's main Pages site, served
   from the root). Push this folder to its `main` branch.
2. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
   The first push triggers the "Build and Deploy" workflow (check the **Actions** tab).
3. Check the site at `https://jasonfritts.github.io` before switching the domain.
4. **Settings → Pages → Custom domain:** `www.jasonfritts.me`.
5. In **Cloudflare DNS** for jasonfritts.me:
   - `CNAME` `www` → `jasonfritts.github.io`
   - `A` records for `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - Set them to **DNS only** (grey cloud) until GitHub shows the certificate is issued, then tick
     **Enforce HTTPS** in the Pages settings.
6. **Cloudflare redirect rule** (Rules → Redirect Rules) so old RSS subscribers keep working:
   `/feed/` and `/feed` → `https://www.jasonfritts.me/feed.xml` (301).
7. Once everything checks out, cancel the WordPress hosting.

## Previewing locally (optional)

Install Ruby (<https://rubyinstaller.org>, the "with Devkit" version), then:

```powershell
bundle install
bundle exec jekyll serve
```

and open <http://127.0.0.1:4000>.
