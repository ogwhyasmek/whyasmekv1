/* post.js — renders a single post/article. Reads ?slug= from the URL, looks it up
   in window.WHYASMEK_POSTS, fetches its Markdown file, and renders with marked.js.
   Requires marked.js (loaded via CDN in post.html) and a served http origin (not file://). */
(function () {
  "use strict";
  function qs(k) { return new URLSearchParams(location.search).get(k); }
  function stripFrontmatter(t) { return t.replace(/^---[\s\S]*?---\s*/, ""); }
  function fmt(d) { try { return new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T00:00:00" : d).toLocaleDateString(undefined,{year:"numeric",month:"long",day:"numeric"}); } catch(e){ return d; } }

  document.addEventListener("DOMContentLoaded", function () {
    var slug = qs("slug");
    var posts = window.WHYASMEK_POSTS || [];
    var p = posts.filter(function (x) { return x.slug === slug; })[0];
    var titleEl = document.querySelector("[data-post-title]");
    var metaEl = document.querySelector("[data-post-meta]");
    var heroEl = document.querySelector("[data-post-image]");
    var bodyEl = document.querySelector("[data-post-body]");

    if (!p) {
      document.title = "Not found · whyasmek";
      if (titleEl) titleEl.textContent = "Post not found";
      if (bodyEl) bodyEl.innerHTML = '<p>That entry doesn\'t exist. <a href="/blog.html">Back to the blog</a>.</p>';
      return;
    }
    document.title = p.title + " · whyasmek";
    if (titleEl) titleEl.textContent = p.title;
    if (metaEl) metaEl.textContent = (p.category || "") + " · " + fmt(p.date);
    if (heroEl && p.image) { heroEl.src = p.image; heroEl.alt = p.title; heroEl.hidden = false; }

    fetch(p.file)
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (md) {
        var html = (window.marked ? window.marked.parse(stripFrontmatter(md)) : stripFrontmatter(md));
        if (bodyEl) bodyEl.innerHTML = html;
      })
      .catch(function () {
        if (bodyEl) bodyEl.innerHTML = '<p>Could not load this entry. If you opened the file directly, serve it over http (see the brand README).</p>';
      });
  });
})();
