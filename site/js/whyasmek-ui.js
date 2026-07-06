/* whyasmek-ui.js — shared UI (no build step). Loaded on every page.
   Injects the real brand header/footer, then wires:
   header scroll · mobile menu · custom cursor · [data-tabs] · magnetic CTAs · reading progress.
   Edit the nav in ONE place: NAV below. All paths are root-relative (/...). */
(function () {
  "use strict";

  var reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer  = matchMedia("(hover: hover) and (pointer: fine)").matches;

  // ---- Shared nav (edit here, applies everywhere) ----
  var NAV = [
    ["/index.html", "Home"], ["/about.html", "About"], ["/gaming.html", "Gaming"],
    ["/music.html", "Music"], ["/gallery.html", "Gallery"], ["/blog.html", "Blog"],
    ["/playlab.html", "PlayLab"],
    ["/resources.html", "Resources"], ["/contact.html", "Contact"]
  ];

  var SOCIAL = [
    ["https://discord.gg/8yQym9S", "Discord", "logo-discord"],
    ["https://www.twitch.tv/whyasmek", "Twitch", "logo-twitch"],
    ["https://www.youtube.com/@whyasmek", "YouTube", "logo-youtube"],
    ["https://instagram.com/whyasmek/", "Instagram", "logo-instagram"],
    ["https://soundcloud.com/why-asmek", "SoundCloud", "musical-notes"],
    ["https://www.tiktok.com/@whyasmek", "TikTok", "logo-tiktok"],
    ["https://x.com/whyasmek", "X (Twitter)", "logo-twitter"]
  ];

  function isActive(href, path) {
    if (href === "/index.html") return path === "/" || path === "/index.html";
    if (href === "/playlab.html") return path === "/playlab.html" || path.indexOf("/playlab/") === 0;
    if (href === "/blog.html") return path === "/blog.html" || path === "/post.html";
    return href === path;
  }

  function injectChrome() {
    var path = location.pathname.replace(/\/index\.html$/, "/");

    var header = document.querySelector("[data-site-header]");
    if (header) {
      header.classList.add("site-header");
      if (!header.id) header.id = "site-header";
      var items = NAV.map(function (n) {
        var on = isActive(n[0], path);
        return '<li><a href="' + n[0] + '" class="nav-link' + (on ? " active" : "") + '"' +
          (on ? ' aria-current="page"' : "") + ">" + n[1] + "</a></li>";
      }).join("");
      header.innerHTML =
        '<a href="/index.html" class="logo-link" aria-label="Whyasmek Home">' +
          '<img src="/images/whyasmek_logo.webp" alt="" width="38" height="38">' +
          '<span class="logo-wordmark">WHY<span class="accent-gold">A</span>SME<span class="accent-red">K</span></span>' +
        "</a>" +
        '<nav aria-label="Main navigation">' +
          '<button class="mobile-menu-toggle" aria-expanded="false" aria-label="Toggle navigation">' +
            '<span class="hamburger-line"></span><span class="hamburger-line"></span><span class="hamburger-line"></span>' +
          "</button>" +
          '<ul class="nav-menu">' + items + "</ul>" +
        "</nav>";
    }

    var footer = document.querySelector("[data-site-footer]");
    if (footer) {
      footer.classList.add("site-footer");
      var social = SOCIAL.map(function (s) {
        return '<li><a href="' + s[0] + '" class="social-link" target="_blank" rel="noopener" aria-label="' +
          s[1] + '"><ion-icon name="' + s[2] + '"></ion-icon></a></li>';
      }).join("");
      footer.innerHTML =
        '<div class="footer-inner">' +
          "<div>" +
            '<span class="footer-wordmark">WHY<span style="color:var(--gold)">A</span>SME<span style="color:var(--crimson-bright)">K</span></span>' +
            '<p class="footer-tagline">Play. Laugh. Repeat.<br>A digital space fueled by pure passion and creativity.</p>' +
          "</div>" +
          '<div class="footer-links"><h4>Find Me Online</h4><ul class="social-links">' + social + "</ul></div>" +
        "</div>" +
        '<div class="footer-bottom">' +
          '<p class="footer-copy">&copy; ' + new Date().getFullYear() + " WHYASMEK. ALL RIGHTS RESERVED.</p>" +
          '<p class="footer-copy" style="color:var(--gold);">PLAY. LAUGH. REPEAT.</p>' +
        "</div>";
    }
  }

  // ---- Header scroll + mobile menu ----
  function initHeader() {
    var header = document.getElementById("site-header");
    if (!header) return;
    var onScroll = function () { header.classList.toggle("scrolled", window.scrollY > 60); };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    var toggle = header.querySelector(".mobile-menu-toggle");
    var navMenu = header.querySelector(".nav-menu");
    if (!toggle || !navMenu) return;
    var close = function () {
      navMenu.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      document.body.style.overflow = "";
    };
    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      navMenu.classList.toggle("open");
      document.body.style.overflow = open ? "" : "hidden";
    });
    navMenu.querySelectorAll(".nav-link").forEach(function (l) { l.addEventListener("click", close); });
    document.addEventListener("click", function (e) {
      if (navMenu.classList.contains("open") && !navMenu.contains(e.target) && !toggle.contains(e.target)) close();
    });
  }

  // ---- Custom cursor ----
  function initCursor() {
    if (!finePointer || reduceMotion) return;
    // Defer to a page's own bespoke cursor (migrated pages ship #cursor/#cursorRing).
    if (document.getElementById("cursorRing") || document.getElementById("cursor")) return;
    document.body.classList.add("has-cursor");
    var dot = document.createElement("div"); dot.className = "ui-cur-dot";
    var ring = document.createElement("div"); ring.className = "ui-cur-ring";
    document.body.appendChild(dot); document.body.appendChild(ring);
    var rx = 0, ry = 0, x = 0, y = 0;
    document.addEventListener("mousemove", function (e) {
      x = e.clientX; y = e.clientY; dot.style.left = x + "px"; dot.style.top = y + "px";
    });
    (function loop() {
      rx += (x - rx) * 0.18; ry += (y - ry) * 0.18;
      ring.style.left = rx + "px"; ring.style.top = ry + "px";
      requestAnimationFrame(loop);
    })();
    document.addEventListener("mouseover", function (e) {
      if (e.target.closest("a,button,[role=tab],input,textarea")) ring.classList.add("is-hover");
    });
    document.addEventListener("mouseout", function (e) {
      if (e.target.closest("a,button,[role=tab],input,textarea")) ring.classList.remove("is-hover");
    });
  }

  // ---- Accessible lightweight tabs ([data-tabs]) ----
  function initTabs() {
    document.querySelectorAll("[data-tabs]").forEach(function (root) {
      var tabs = Array.prototype.slice.call(root.querySelectorAll("[role=tab]"));
      var panels = Array.prototype.slice.call(root.querySelectorAll("[role=tabpanel]"));
      function select(i) {
        tabs.forEach(function (t, j) {
          var on = j === i;
          t.setAttribute("aria-selected", on ? "true" : "false");
          t.tabIndex = on ? 0 : -1;
          if (panels[j]) panels[j].hidden = !on;
        });
      }
      tabs.forEach(function (t, i) {
        t.addEventListener("click", function () { select(i); });
        t.addEventListener("keydown", function (e) {
          if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            var n = (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
            tabs[n].focus(); select(n);
          }
        });
      });
      select(0);
    });
  }

  // ---- Magnetic primary CTAs (.btn-gold / .btn-crimson) ----
  function initMagnetic() {
    if (!finePointer || reduceMotion) return;
    var STRENGTH = 0.35, MAX = 10;
    var clamp = function (v) { return Math.max(-MAX, Math.min(MAX, v)); };
    document.querySelectorAll(".btn-gold, .btn-crimson").forEach(function (btn) {
      btn.addEventListener("pointermove", function (e) {
        var r = btn.getBoundingClientRect();
        btn.style.transform = "translate(" +
          clamp((e.clientX - (r.left + r.width / 2)) * STRENGTH) + "px," +
          clamp((e.clientY - (r.top + r.height / 2)) * STRENGTH) + "px)";
      });
      btn.addEventListener("pointerleave", function () { btn.style.transform = ""; });
    });
  }

  // ---- Blog reading-progress bar (only where #read-progress-bar exists) ----
  function initProgress() {
    var bar = document.getElementById("read-progress-bar");
    if (!bar) return;
    var update = function () {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      var p = max > 0 ? h.scrollTop / max : 0;
      bar.style.transform = "scaleX(" + Math.min(1, Math.max(0, p)) + ")";
    };
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update);
    update();
  }

  document.addEventListener("DOMContentLoaded", function () {
    injectChrome(); initHeader(); initCursor(); initTabs(); initMagnetic(); initProgress();
  });
})();
