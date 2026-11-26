# frozen_string_literal: true
#
# VS Code inserts pasted images with a path relative to the post file, e.g.
#   ![](../assets/img/posts/2026-12-01-my-post/image.png)
# That works in the VS Code preview, but not on the site, where a post lives at
# /2026/12/01/my-post/. This rewrites such links to root-relative ones
# (/assets/..., /wp-content/...) before the post is converted to HTML.

Jekyll::Hooks.register :posts, :pre_render do |post|
  post.content = post.content.gsub(%r{(\]\(|<img\s[^>]*src=["'])(?:\.\./)+(assets|wp-content)/}) do
    "#{Regexp.last_match(1)}/#{Regexp.last_match(2)}/"
  end
end
