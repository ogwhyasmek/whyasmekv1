/* ═══════════════════════════════════════════════════════════════════
   toolkit.js — Whyasmek Toolkit Framework
   Powers every tabbed guide: two-row tab nav, hash routing (+ back/forward
   + remember-last), prev/next pager, ARIA tabs + arrow keys, a realistic
   piano sound engine, a docked live keyboard with large hit areas,
   data-play delegation, and the reference-table "notes-below" transform.

   A page provides:
     <div id="tk-tabs"></div>                            (nav mount point)
     <section class="tk-panel" id="x" data-cat="basics" data-label="…">…
     <script>window.TOOLKIT_CONFIG = {
        categories:[{id:'basics',label:'Basics'}, …],
        start:'x',                       // optional
        dock:{type:'keyboard', range:[48,84]}  // optional (C3–C6)
     };</script>
   ═══════════════════════════════════════════════════════════════════ */
(function (global) {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var T = {};

  /* ───────── Sound engine (shared, real grand piano via Tone.js + Salamander samples) ───────── */
  var muted = false, sampler = null, vol = null, RELEASE = 1.15, started = false, ready = false, toneLoading = false, toneCbs = [];
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function withTone(cb) {
    if (global.Tone) { cb(); return; }
    if (cb) toneCbs.push(cb);
    if (toneLoading) return;
    toneLoading = true;
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/tone/14.8.49/Tone.js';
    s.onload = function () { var q = toneCbs.slice(); toneCbs = []; q.forEach(function (f) { f(); }); };
    (document.head || document.body).appendChild(s);
  }
  function ensure(start) {
    if (!global.Tone) { withTone(function () { ensure(start); }); return null; }
    if (!started) {
      started = true;
      vol = new global.Tone.Volume(-5).toDestination();
      sampler = new global.Tone.Sampler({
        urls: { A0:'A0.mp3', C1:'C1.mp3','D#1':'Ds1.mp3','F#1':'Fs1.mp3', A1:'A1.mp3',
          C2:'C2.mp3','D#2':'Ds2.mp3','F#2':'Fs2.mp3', A2:'A2.mp3', C3:'C3.mp3','D#3':'Ds3.mp3','F#3':'Fs3.mp3', A3:'A3.mp3',
          C4:'C4.mp3','D#4':'Ds4.mp3','F#4':'Fs4.mp3', A4:'A4.mp3', C5:'C5.mp3','D#5':'Ds5.mp3','F#5':'Fs5.mp3', A5:'A5.mp3',
          C6:'C6.mp3','D#6':'Ds6.mp3','F#6':'Fs6.mp3', A6:'A6.mp3', C7:'C7.mp3','D#7':'Ds7.mp3','F#7':'Fs7.mp3', A7:'A7.mp3', C8:'C8.mp3' },
        baseUrl: 'https://tonejs.github.io/audio/salamander/',
        release: RELEASE,
        onload: function () { ready = true; }
      }).connect(vol);
    }
    if (start !== false && global.Tone.context.state !== 'running') global.Tone.start();
    return sampler;
  }
  function playMidi(m, when, dur, peak) {
    if (muted) return;
    var s = ensure(); if (!s || !ready || !global.Tone) return;
    var vel = Math.max(0.3, Math.min(1, (peak || 0.16) * 3.4 + 0.28));
    try { s.triggerAttackRelease(midiToFreq(m), (dur || 1.0), global.Tone.now() + (when || 0), vel); } catch (e) {}
  }
  function playChordMidi(arr, when, dur) { var w = (when || 0); arr.forEach(function (m) { playMidi(m, w, dur || 2.2, 0.12); }); }
  T.audio = { play: playMidi, chord: playChordMidi, midiToFreq: midiToFreq,
    mute: function (v) { muted = (v == null) ? !muted : !!v; return muted; }, ctx: ensure, ready: function () { return ready; } };
  withTone(function () { ensure(false); });

  /* ───────── Note-name parsing ───────── */
  var PC = { C:0,'C#':1,DB:1,D:2,'D#':3,EB:3,E:4,F:5,'F#':6,GB:6,G:7,'G#':8,AB:8,A:9,'A#':10,BB:10,B:11 };
  var SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  function pcOf(n) { var k = n.toUpperCase().replace('♯','#').replace('♭','B').replace('FLAT',''); return PC[k] != null ? PC[k] : 0; }
  function nameToMidi(n, oct) { return (oct + 1) * 12 + pcOf(n); }
  function midiName(m) { return SHARP[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

  // parse data-play element -> { midis:[], seq:bool }
  function parsePlay(el) {
    var type = el.getAttribute('data-play') || 'chord';
    var oct = parseInt(el.getAttribute('data-oct') || '4', 10);
    var raw = (el.getAttribute('data-notes') || '').trim();
    if (!raw) return { midis: [], seq: false };
    var names = raw.split(/[\s,|]+/).filter(Boolean);
    var midis = [], prevPc = -1, o = oct, root = nameToMidi(names[0], oct);
    names.forEach(function (n, i) {
      var pc = pcOf(n), m;
      if (type === 'seq' || type === 'scale') { if (i > 0 && pc <= prevPc) o++; m = nameToMidi(n, o); prevPc = pc; }
      else { m = nameToMidi(n, oct); if (i > 0 && m < root) m += 12; }   // stack chord above root
      midis.push(m);
    });
    return { midis: midis, seq: (type === 'seq' || type === 'scale'), single: type === 'note' };
  }

  /* ───────── Tool dock (live keyboard) ───────── */
  var WHITE = [0,2,4,5,7,9,11], keyByMidi = {}, dockEl = null, dockKbLabels = true;
  function buildDock(cfg) {
    var lo = cfg.range ? cfg.range[0] : 48, hi = cfg.range ? cfg.range[1] : 84; // C3–C6
    dockEl = document.createElement('div'); dockEl.className = 'tk-dock'; dockEl.id = 'tk-dock';
    dockEl.innerHTML =
      '<div class="tk-dock__bar"><span class="tk-dock__title">Live Keyboard</span>' +
      '<span class="tk-dock__label" id="tk-dock-label">Tap a key, or play anything above</span>' +
      '<button class="tk-dock__btn is-on" id="tk-dock-labels" type="button">Notes</button>' +
      '<button class="tk-dock__btn" id="tk-dock-sound" type="button">Sound</button>' +
      '<button class="tk-dock__btn" id="tk-dock-min" type="button">Hide</button></div>' +
      '<div class="tk-dock__body"><div class="tk-dock__scroll"><div class="tk-kb" id="tk-kb"></div></div></div>';
    document.body.appendChild(dockEl);
    document.body.classList.add('tk-has-dock');
    var kb = dockEl.querySelector('#tk-kb'), i;
    for (i = lo; i <= hi; i++) {
      var isW = WHITE.indexOf(i % 12) > -1;
      var k = document.createElement('div'); k.className = 'tk-key ' + (isW ? 'w' : 'b'); k.dataset.midi = i;
      if (i % 12 === 0) { var lb = document.createElement('span'); lb.className = 'lbl'; lb.textContent = 'C' + (Math.floor(i/12)-1); k.appendChild(lb); }
      (function (mid) { k.addEventListener('pointerdown', function () { playMidi(mid, 0, 0.9); flashKey(mid); }); })(i);
      kb.appendChild(k); keyByMidi[i] = k;
    }
    // controls
    dockEl.querySelector('#tk-dock-labels').addEventListener('click', function () {
      dockKbLabels = !dockKbLabels; dockEl.classList.toggle('nolabels', !dockKbLabels); this.classList.toggle('is-on', dockKbLabels);
    });
    dockEl.querySelector('#tk-dock-sound').addEventListener('click', function () {
      var m = T.audio.mute(); this.classList.toggle('is-on', !m); this.textContent = m ? 'Muted' : 'Sound';
    });
    dockEl.querySelector('#tk-dock-min').addEventListener('click', function () {
      var min = dockEl.classList.toggle('is-min');
      document.body.classList.toggle('tk-dock-min', min); document.body.classList.toggle('tk-has-dock', !min);
      this.textContent = min ? 'Show' : 'Hide';
    });
  }
  function clearKeys() { for (var m in keyByMidi) keyByMidi[m].classList.remove('lit','lit-root'); }
  function lightKeys(midis, root) {
    clearKeys();
    midis.forEach(function (m) { if (keyByMidi[m]) keyByMidi[m].classList.add(m === root ? 'lit-root' : 'lit'); });
    var lbl = document.getElementById('tk-dock-label');
    if (lbl && midis.length) lbl.textContent = midis.map(midiName).join('  ');
    scrollDockTo(midis[0]);
  }
  function flashKey(m) {
    var k = keyByMidi[m]; if (!k) return; k.classList.add('down'); setTimeout(function () { k.classList.remove('down'); }, 150);
    var lbl = document.getElementById('tk-dock-label'); if (lbl) lbl.textContent = midiName(m);
  }
  function scrollDockTo(m) {
    if (!dockEl) return; var k = keyByMidi[m], sc = dockEl.querySelector('.tk-dock__scroll'); if (!k || !sc) return;
    var target = k.offsetLeft - sc.clientWidth / 2; sc.scrollTo({ left: Math.max(0, target), behavior: reduce ? 'auto' : 'smooth' });
  }
  T.dock = { light: lightKeys, clear: clearKeys };

  /* ───────── data-play delegation ───────── */
  function wirePlay() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest('[data-play]'); if (!el) return;
      var p = parsePlay(el); if (!p.midis.length) return;
      el.classList.add('is-playing'); setTimeout(function () { el.classList.remove('is-playing'); }, 420);
      if (p.single) { playMidi(p.midis[0], 0, 0.9); if (dockEl) lightKeys([p.midis[0]], p.midis[0]); }
      else if (p.seq) {
        p.midis.forEach(function (m, i) { playMidi(m, i * 0.22, 0.34); });
        if (dockEl) { var step = function (i) { if (i >= p.midis.length) return; lightKeys([p.midis[i]], p.midis[i]); setTimeout(function () { step(i + 1); }, 220); }; step(0); }
      } else {
        playChordMidi(p.midis); if (dockEl) lightKeys(p.midis, p.midis[0]);
      }
    });
  }

  /* ───────── Reference-table transform (notes below + mobile labels) ───────── */
  function transformTables() {
    document.querySelectorAll('table.tk-table').forEach(function (tbl) {
      if (!tbl.closest('.tk-table-wrap')) {
        var w = document.createElement('div'); w.className = 'tk-table-wrap'; tbl.parentNode.insertBefore(w, tbl); w.appendChild(tbl);
      }
      var heads = Array.prototype.slice.call(tbl.querySelectorAll('thead th'));
      var headTxt = heads.map(function (h) { return h.textContent.trim(); });
      var tip = tbl.querySelector('tbody td.tk-note'), noteIdx = tip ? tip.cellIndex : -1, noteLabel = noteIdx > -1 ? headTxt[noteIdx] : '';
      if (noteIdx > -1 && heads[noteIdx]) heads[noteIdx].remove();
      var colspan = tbl.querySelectorAll('thead th').length || 1;
      Array.prototype.slice.call(tbl.querySelectorAll('tbody tr')).forEach(function (tr) {
        if (tr.classList.contains('tk-note-row')) return;
        // mobile data-labels
        Array.prototype.slice.call(tr.cells).forEach(function (td, i) { if (i !== noteIdx && headTxt[i]) td.setAttribute('data-label', headTxt[i]); });
        if (noteIdx < 0) return;
        var t = tr.cells[noteIdx]; if (!t) return;
        Array.prototype.slice.call(tr.cells).forEach(function (td) { td.style.borderBottom = 'none'; });
        var nr = document.createElement('tr'); nr.className = 'tk-note-row';
        var td = document.createElement('td'); td.colSpan = colspan; td.className = 'tk-note';
        td.innerHTML = '<span class="tk-note-lbl">' + (noteLabel || 'Notes') + '</span>' + t.innerHTML;
        nr.appendChild(td); t.remove(); tr.parentNode.insertBefore(nr, tr.nextSibling);
      });
    });
  }

  /* ───────── Tab system ───────── */
  var cats = [], order = [], panels = {}, current = null, mount = null;
  function panelCat(id) { var p = panels[id]; return p ? p.dataset.cat : null; }
  function panelLabel(id) { var p = panels[id]; return p ? (p.dataset.label || id) : id; }

  function buildNav() {
    mount = document.getElementById('tk-tabs'); if (!mount) return;
    mount.className = 'tk-tabs'; mount.setAttribute('role', 'tablist');
    mount.innerHTML = '<div class="tk-tabs__inner"><div class="tk-tabs__cats" id="tk-cats"></div><div class="tk-tabs__secs" id="tk-secs"></div></div>';
    var catWrap = mount.querySelector('#tk-cats');
    cats.forEach(function (c) {
      var b = document.createElement('button'); b.className = 'tk-cat'; b.type = 'button'; b.textContent = c.label; b.dataset.cat = c.id;
      b.addEventListener('click', function () { var first = order.find(function (id) { return panelCat(id) === c.id; }); if (first) go(first, true); });
      catWrap.appendChild(b);
    });
  }
  function renderSecs(catId) {
    var wrap = mount.querySelector('#tk-secs'); wrap.innerHTML = '';
    order.filter(function (id) { return panelCat(id) === catId; }).forEach(function (id) {
      var p = document.createElement('button'); p.className = 'tk-sec-pill'; p.type = 'button'; p.textContent = panelLabel(id);
      p.dataset.target = id; p.setAttribute('role', 'tab'); p.setAttribute('aria-selected', id === current);
      p.tabIndex = id === current ? 0 : -1;
      p.addEventListener('click', function () { go(id, true); });
      p.addEventListener('keydown', function (e) {
        var pills = Array.prototype.slice.call(wrap.querySelectorAll('.tk-sec-pill')), i = pills.indexOf(p);
        if (e.key === 'ArrowRight' && pills[i + 1]) { pills[i + 1].focus(); go(pills[i + 1].dataset.target, true); }
        if (e.key === 'ArrowLeft' && pills[i - 1]) { pills[i - 1].focus(); go(pills[i - 1].dataset.target, true); }
      });
      wrap.appendChild(p);
    });
  }
  function injectPagers() {
    order.forEach(function (id, i) {
      var p = panels[id], inner = p.querySelector('.tk-panel__inner') || p;
      if (inner.querySelector('.tk-pager')) return;
      var prev = order[i - 1], next = order[i + 1];
      var pg = document.createElement('nav'); pg.className = 'tk-pager'; pg.setAttribute('aria-label', 'Section pager');
      pg.innerHTML =
        (prev ? '<button type="button" data-target="' + prev + '"><span class="dir">← Prev</span><span class="lbl">' + panelLabel(prev) + '</span></button>'
              : '<span class="ghost"></span>') +
        (next ? '<button type="button" class="next" data-target="' + next + '"><span class="dir">Next →</span><span class="lbl">' + panelLabel(next) + '</span></button>'
              : '<span class="ghost"></span>');
      pg.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { go(b.dataset.target, true); }); });
      inner.appendChild(pg);
    });
  }
  function go(id, push) {
    if (!panels[id]) id = order[0]; if (!id) return;
    current = id;
    Object.keys(panels).forEach(function (k) { panels[k].classList.toggle('is-active', k === id); panels[k].setAttribute('aria-hidden', k !== id); });
    var cat = panelCat(id);
    mount.querySelectorAll('.tk-cat').forEach(function (b) { b.classList.toggle('is-active', b.dataset.cat === cat); });
    renderSecs(cat);
    // scroll so the sticky tabs sit at the top of the viewport
    var y = mount.getBoundingClientRect().top + scrollY - 1;
    if (push !== 'initial') scrollTo({ top: Math.max(0, y), behavior: reduce ? 'auto' : 'smooth' });
    revealIn(panels[id]);
    try { sessionStorage.setItem('tk-last:' + location.pathname, id); } catch (e) {}
    if (push === true) history.pushState({ tk: id }, '', '#' + id);
    else if (push !== 'initial') history.replaceState({ tk: id }, '', '#' + id);
  }
  T.go = go;

  /* ───────── Reveals ───────── */
  var ro = null;
  function revealIn(panel) {
    var els = panel.querySelectorAll('.tk-reveal:not(.is-in)');
    if (reduce || !('IntersectionObserver' in global)) { els.forEach(function (e) { e.classList.add('is-in'); }); return; }
    if (!ro) ro = new IntersectionObserver(function (ents, obs) { ents.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); obs.unobserve(e.target); } }); }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (e) { ro.observe(e); });
  }

  /* ───────── Scroll-top ───────── */
  function scrollTop() {
    var b = document.createElement('button'); b.className = 'tk-top'; b.type = 'button'; b.setAttribute('aria-label', 'Back to top'); b.textContent = '↑';
    document.body.appendChild(b);
    b.addEventListener('click', function () { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); });
    addEventListener('scroll', function () { b.classList.toggle('show', scrollY > 500); }, { passive: true });
  }

  /* ───────── Init ───────── */
  /* ── Custom cursor (matches the main-site cursor) ── */
  function initCursor() {
    if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (document.getElementById('cursor') || document.querySelector('.ui-cur-dot')) return;
    document.body.classList.add('tk-has-cursor');
    var dot=document.createElement('div'); dot.className='ui-cur-dot';
    var ring=document.createElement('div'); ring.className='ui-cur-ring';
    document.body.appendChild(dot); document.body.appendChild(ring);
    var rx=0,ry=0,x=0,y=0;
    document.addEventListener('mousemove',function(e){ x=e.clientX; y=e.clientY; dot.style.left=x+'px'; dot.style.top=y+'px'; });
    (function loop(){ rx+=(x-rx)*0.18; ry+=(y-ry)*0.18; ring.style.left=rx+'px'; ring.style.top=ry+'px'; requestAnimationFrame(loop); })();
    var SEL='a,button,[role=tab],input,textarea,select,.tk-key,.clickable';
    document.addEventListener('mouseover',function(e){ if(e.target.closest(SEL)) ring.classList.add('is-hover'); });
    document.addEventListener('mouseout',function(e){ if(e.target.closest(SEL)) ring.classList.remove('is-hover'); });
  }

  function init(cfg) {
    cfg = cfg || global.TOOLKIT_CONFIG || {};
    cats = cfg.categories || [];
    Array.prototype.slice.call(document.querySelectorAll('.tk-panel[id]')).forEach(function (p) {
      panels[p.id] = p; p.setAttribute('role', 'tabpanel');
    });
    // section order = category order, then DOM order within a category
    cats.forEach(function (c) {
      Array.prototype.slice.call(document.querySelectorAll('.tk-panel[data-cat="' + c.id + '"]')).forEach(function (p) { order.push(p.id); });
    });
    Object.keys(panels).forEach(function (id) { if (order.indexOf(id) < 0) order.push(id); });

    buildNav(); injectPagers(); transformTables(); wirePlay(); scrollTop();
    if (cfg.dock) buildDock(cfg.dock);
    initCursor();

    var syncFromUrl = function () { var id = (location.hash || '').slice(1); if (panels[id] && id !== current) go(id, 'pop'); };
    addEventListener('popstate', syncFromUrl);
    addEventListener('hashchange', syncFromUrl);

    var startId = (location.hash || '').slice(1);
    if (!panels[startId]) { try { startId = sessionStorage.getItem('tk-last:' + location.pathname); } catch (e) {} }
    if (!panels[startId]) startId = cfg.start || order[0];
    go(startId, 'initial');
    history.replaceState({ tk: startId }, '', '#' + startId);
  }
  T.init = init;
  global.Toolkit = T;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
})(window);
