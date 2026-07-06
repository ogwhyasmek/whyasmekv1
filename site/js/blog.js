/* blog.js — renders a feed (latest + list) from window.WHYASMEK_POSTS.
   Put on a page: a container with [data-feed="post"] or [data-feed="article"],
   optional [data-latest] for a featured newest item, and [data-list] for the rest. */
(function () {
  "use strict";
  function fmt(d) {
    // parse YYYY-MM-DD as LOCAL (avoid the UTC-midnight off-by-one in negative-offset zones)
    try { return new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T00:00:00" : d)
      .toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); }
    catch (e) { return d; }
  }
  function card(p) {
    var href = "/post.html?slug=" + encodeURIComponent(p.slug);
    var img = p.image ? '<img src="' + p.image + '" alt="" loading="lazy">' : "";
    return '<a class="card" href="' + href + '">' + img +
      '<div class="card-body"><div class="meta">' + (p.category || "") + " · " + fmt(p.date) +
      "</div><h3>" + p.title + "</h3><p>" + (p.excerpt || "") + "</p></div></a>";
  }
  document.addEventListener("DOMContentLoaded", function () {
    var root = document.querySelector("[data-feed]");
    if (!root) return;
    var type = root.getAttribute("data-feed") || "post";
    var items = (window.WHYASMEK_POSTS || [])
      .filter(function (p) { return (p.type || "post") === type; })
      .sort(function (a, b) { return new Date(b.date) - new Date(a.date); });

    var latestEl = root.querySelector("[data-latest]");
    var listEl = root.querySelector("[data-list]") || root;
    if (!items.length) { listEl.innerHTML = "<p>No entries yet.</p>"; return; }

    if (latestEl) {
      latestEl.innerHTML = '<span class="eyebrow">Latest</span>' + card(items[0]);
      listEl.innerHTML = items.slice(1).map(card).join("");
    } else {
      listEl.innerHTML = items.map(card).join("");
    }
  });
})();
