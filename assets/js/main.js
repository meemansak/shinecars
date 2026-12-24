/* ShineCars — interactions. Every effect listens to pointer events, so mouse and touch share one path. */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var on = function (el, ev, fn, o) { if (el) el.addEventListener(ev, fn, o); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var WA_NUMBER = '919811924347';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var phone = function () { return innerWidth < 761; };
  var gsap = window.gsap, ST = window.ScrollTrigger;
  var motion = !reduce && !!gsap && !!ST;
  var R = 'assets/render/';
  var saveData = navigator.connection && navigator.connection.saveData;
  if (gsap && ST) { gsap.registerPlugin(ST); ST.config({ ignoreMobileResize: true }); }

  /* 1. Anchors (native scroll speed, native cursor) ---------------------- */
  function scrollToEl(el, off) {
    if (!el) return;
    /* layout position, so half-finished entrance animations do not skew the target */
    var top = 0, n = el; while (n && n !== document.body) { top += n.offsetTop; n = n.offsetParent; }
    top = Math.max(0, top + (off || 0));
    window.scrollTo({ top: top, behavior: reduce ? 'auto' : 'smooth' });
  }
  on(document, 'click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || a.classList.contains('skip')) return;
    var id = a.getAttribute('href'), t = id === '#home' ? document.body : $(id);
    if (!t) return;
    e.preventDefault(); closeMenu();
    scrollToEl(id === '#book' && phone() ? $('#book') : t, 0);
  });

  /* 2. Nav, menu, dock --------------------------------------------------- */
  var nav = $('#nav'), menu = $('#menu'), burger = $('#burger'), lastY = 0;
  menu.hidden = false;
  function closeMenu() { if (!menu.classList.contains('open')) return; menu.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); document.documentElement.style.overflow = ''; }
  on(burger, 'click', function () {
    if (menu.classList.contains('open')) return closeMenu();
    menu.classList.add('open'); burger.setAttribute('aria-expanded', 'true'); document.documentElement.style.overflow = 'hidden';
  });
  on(document, 'keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
  var film = $('.film'), book = $('#book'), dock = $('#dock'), fab = $('.wafab');
  function onScroll() {
    var y = scrollY;
    nav.classList.toggle('solid', y > 40);
    nav.classList.toggle('away', y > lastY + 2 && y > innerHeight * 0.8 && !menu.classList.contains('open'));
    if (Math.abs(y - lastY) > 2) lastY = y;
    var past = y > innerHeight * 0.45, b = book.getBoundingClientRect(), inBook = b.top < innerHeight * 0.7 && b.bottom > innerHeight * 0.4;
    dock.classList.toggle('show', past && !inBook); film.classList.toggle('past', past);
    fab.classList.toggle('show', past && y + innerHeight < document.documentElement.scrollHeight - 160);
  }
  on(window, 'scroll', onScroll, { passive: true }); onScroll();
  /* Back to top: with a mouse it appears only while the pointer is near the right edge;
     on touch it appears for a moment when the visitor scrolls back up. */
  (function () {
    var b = $('#toTop'), py = scrollY, hide = 0, atEdge = false;
    function set(v) { b.classList.toggle('hi', scrollY + innerHeight > document.documentElement.scrollHeight - 240); b.classList.toggle('show', v && scrollY > innerHeight * 0.8); }
    on(window, 'pointermove', function (e) { if (e.pointerType === 'touch') return; atEdge = e.clientX > innerWidth - 150; set(atEdge); }, { passive: true });
    on(document.documentElement, 'mouseleave', function () { atEdge = false; set(false); });
    on(window, 'scroll', function () {
      var d = scrollY - py; py = scrollY;
      if (matchMedia('(hover: hover)').matches) { set(atEdge); return; }
      if (d < -3) { set(true); clearTimeout(hide); hide = setTimeout(function () { set(false); }, 1800); } else if (d > 3) { clearTimeout(hide); set(false); }
    }, { passive: true });
    on(b, 'click', function () { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); b.blur(); });
  })();
  if ('IntersectionObserver' in window) {
    var links = $$('.nav__links a');
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) links.forEach(function (l) { l.classList.toggle('on', l.getAttribute('href') === '#' + e.target.id); }); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    $$('main section[id]').forEach(function (s) { spy.observe(s); });
  }

  /* background downloads start once the hero has all its frames (or after 7 s) */
  var heroQ = [], heroOk = false;
  function heroDone() { heroOk = true; heroQ.splice(0).forEach(function (f) { f(); }); }
  function afterHero(f) { if (heroOk) f(); else heroQ.push(f); }
  setTimeout(heroDone, 7000);

  /* 3. Hero film: ray-traced 360° orbit, scrubbed by scroll and by drag ---
     96 rendered angles plus a motion map between each neighbouring pair. The GPU slides both
     neighbours along that map, so the car can stop at any angle instead of stepping through 96. */
  (function () {
    var cv = $('#film'), stick = $('.film__stick'), N = 96, small = phone(), pre = small ? 'm' : 'd';
    var gl = null, ctx = null, U = {}, texs = new Array(N), dark = null, flowT = null, ready = false, lite = saveData || reduce;
    var W = 0, H = 0, dpr = 1, scroll = 0, cur = 0, spd = 0, drag = 0, vel = 0, lit = reduce ? 1 : 0, visible = true, dirty = true, shown = -1, lastLit = -1, calm = 1;
    var blobs = new Array(N), bmps = {}, busy = {}, flying = 0, KEEP = small ? 7 : 8, COARSE = 12;
    var path = function (i) { return R + 'spin/' + pre + ('0' + i).slice(-2) + '.webp'; };
    var mod = function (i) { return ((i % N) + N) % N; };
    var canBmp = !!(window.createImageBitmap && window.fetch);

    function initGL() {
      if (lite || !canBmp) return false;
      var g = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!g || g.getParameter(g.MAX_TEXTURE_SIZE) < 2400) return false;
      var hp = g.getShaderPrecisionFormat(g.FRAGMENT_SHADER, g.HIGH_FLOAT); if (!hp || !hp.precision) return false;
      var sh = function (t, src) { var o = g.createShader(t); g.shaderSource(o, src); g.compileShader(o); return o; }, pr = g.createProgram();
      g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      g.attachShader(pr, sh(g.FRAGMENT_SHADER, [
        'precision highp float;uniform sampler2D A,B,D,F;uniform vec4 box;uniform float ch,t,i,lit,hasD,hasF,crop;',
        'float mv(vec2 q,float row){vec2 c=vec2(mod(i,12.),floor(i/12.)+row);vec2 s=clamp(q*vec2(200.,112.),vec2(.5),vec2(199.5,111.5));',
        ' float v=texture2D(F,(c*vec2(200.,112.)+s)/vec2(2400.,1792.)).r*2.-1.;v=abs(v)<.02?0.:v;return v*abs(v)*96.;}',
        'void main(){vec2 uv=(vec2(gl_FragCoord.x,ch-gl_FragCoord.y)-box.xy)/box.zw;',
        ' if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.){gl_FragColor=vec4(0.);return;}',
        ' vec2 q=crop>.5?vec2(.125+uv.x*.75,uv.y):uv;vec2 m=hasF>.5?vec2(mv(q,0.),mv(q,8.))/vec2(crop>.5?1200.:1600.,900.):vec2(0.);',
        ' float k=smoothstep(.2,.8,t);vec3 c=mix(texture2D(A,uv-m*t).rgb,texture2D(B,uv+m*(1.-t)).rgb,k);',
        ' if(hasD>.5)c=mix(texture2D(D,uv).rgb,c,lit);gl_FragColor=vec4(c,1.);}'].join('\n')));
      g.linkProgram(pr); if (!g.getProgramParameter(pr, g.LINK_STATUS)) return false;
      g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
      g.enableVertexAttribArray(0); g.bindAttribLocation(pr, 0, 'p'); var loc = g.getAttribLocation(pr, 'p'); g.enableVertexAttribArray(loc); g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
      ['A', 'B', 'D', 'F', 'box', 'ch', 't', 'i', 'lit', 'hasD', 'hasF', 'crop'].forEach(function (n) { U[n] = g.getUniformLocation(pr, n); });
      ['A', 'B', 'D', 'F'].forEach(function (n, k) { g.uniform1i(U[n], k); }); g.uniform1f(U.crop, small ? 1 : 0);
      gl = g; return true;
    }
    if (!initGL()) { gl = null; ctx = cv.getContext('2d'); if (!ctx) { var c2 = cv.cloneNode(); cv.replaceWith(c2); cv = c2; ctx = cv.getContext('2d'); } }
    on(cv, 'webglcontextlost', function (e) { e.preventDefault(); ready = false; film.classList.remove('live'); });
    on(cv, 'webglcontextrestored', function () { texs = new Array(N); dark = flowT = null; if (!initGL()) return; [0].concat(ring(0)).forEach(decode); extras(); ready = true; dirty = true; film.classList.add('live'); });
    function tex(src) {
      var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); return t;
    }

    /* Files stay compressed; only angles near the current one are decoded (off the main thread)
       and handed to the GPU one per tick, so no single frame of scrolling carries the cost. */
    function dist(i) { var d = Math.abs(i - mod(Math.round(cur))); return Math.min(d, N - d); }
    function near(i) { return i % COARSE === 0 || dist(i) <= KEEP; }
    /* further ahead in the direction of travel than behind it */
    function ring(c) { var o = [], s = spd < -1 ? -1 : 1; for (var d = 1; d <= KEEP; d++) { o.push(mod(c + d * s)); if (d <= 3 || Math.abs(spd) < 6) o.push(mod(c - d * s)); } return o; }
    function load(i, cb) {
      var done = function () { if (cb) cb(); };
      if (!canBmp) { var im = new Image(); im.onload = function () { texs[i] = im; dirty = true; done(); }; im.onerror = done; im.src = path(i); return; }
      fetch(path(i)).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { blobs[i] = b; if (near(i)) decode(i, done); else done(); }).catch(done);
    }
    function decode(i, cb) {
      if (texs[i] || bmps[i] || busy[i] || !blobs[i]) { if (typeof cb === 'function') cb(); return; }
      if (flying >= 3) { if (typeof cb === 'function') cb(); return; }
      busy[i] = 1; flying++; var end = function () { busy[i] = 0; flying--; if (typeof cb === 'function') cb(); };
      createImageBitmap(blobs[i]).then(function (b) { bmps[i] = b; end(); }).catch(end);
    }
    function upload(max) {
      var ks = Object.keys(bmps); if (!ks.length) return;
      ks.sort(function (a, b) { return dist(+a) - dist(+b); }).slice(0, max).forEach(function (k) {
        var b = bmps[k]; delete bmps[k]; if (gl) { texs[k] = tex(b); b.close(); } else texs[k] = b; dirty = true;
      });
    }
    function around() {
      if (!canBmp) return; var c = mod(Math.round(cur)); decode(c); ring(c).forEach(function (i) { decode(i); });
      for (var i = 0; i < N; i++) if (texs[i] && i % COARSE && dist(i) > KEEP + 4) { if (gl) gl.deleteTexture(texs[i]); else texs[i].close(); texs[i] = null; }
    }
    /* the opening angles first, in scroll order; a coarse ring early so nothing is ever missing */
    var order = [], seen = { 0: 1 }, left = 0;
    function want(i) { i = mod(i); if (!seen[i]) { seen[i] = 1; order.push(i); } }
    if (lite) { for (var q = 0; q < N; q += 4) want(q); }
    else { for (var q1 = 1; q1 <= 10; q1++) { want(q1); if (q1 < 4) want(-q1); } for (var q2 = 0; q2 < N; q2 += COARSE) want(q2); for (var q3 = 1; q3 < N; q3++) want(q3); }
    left = order.length;
    function pump() { if (!order.length) return; load(order.shift(), function () { if (!--left) heroDone(); pump(); }); }
    function bitmap(url, cb) { fetch(url).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { return createImageBitmap(b, { colorSpaceConversion: 'none' }); }).then(cb).catch(function () { cb(null); }); }
    function extras(cb) {
      if (gl) {
        bitmap(R + 'spin/flow.webp', function (b) { if (b && gl) { flowT = tex(b); b.close(); dirty = true; } });
        bitmap(R + 'spin/dark' + (small ? 'm' : '') + '.webp', function (b) { if (b && gl) { dark = tex(b); b.close(); dirty = true; } if (cb) cb(!!b); });
      } else { var d = new Image(); d.onload = function () { dark = d; if (cb) cb(true); }; d.onerror = function () { if (cb) cb(false); }; d.src = R + 'spin/dark' + (small ? 'm' : '') + '.webp'; }
    }
    load(0, function () {
      upload(1); ready = !!texs[0]; if (!ready) { heroDone(); return; }
      size(); draw(); film.classList.add('live');
      if (reduce) { heroDone(); return; }
      extras(function (ok) { if (ok) intro(); else { lit = 1; dirty = true; } });
      setTimeout(function () { if (lit === 0 && !started) { lit = 1; dirty = true; } }, 1600);
      for (var k = 0; k < (small ? 4 : 6); k++) pump();
    });
    /* studio lights strike: two flickers, then full */
    var started = false;
    function intro() { if (!motion || started) { if (!motion) lit = 1; return; } started = true; var o = { v: 0 };
      gsap.timeline({ onUpdate: function () { lit = o.v; } }).to(o, { v: 0.45, duration: 0.05, delay: 0.35 }).to(o, { v: 0.05, duration: 0.07 }).to(o, { v: 0.7, duration: 0.05, delay: 0.12 }).to(o, { v: 0.18, duration: 0.1 }).to(o, { v: 1, duration: 1.3, ease: 'power2.out' });
    }
    function size() { W = stick.clientWidth; H = stick.clientHeight; dpr = Math.min(devicePixelRatio || 1, small ? 1.8 : 1.25); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); dirty = true; }
    function box() {
      var r = small ? 4 / 3 : 16 / 9, w, h, x, y;
      if (W < 761) { w = Math.max(W * 1.3, H * 0.5 * r); h = w / r; x = (W - w) / 2; y = H * 0.335 - h * 0.5; }
      else { w = Math.min(W * 1.06, H * 0.92 * r); h = w / r; x = (W - w) / 2 + W * 0.045; y = H * 0.40 - h * 0.5; }
      return [x * dpr, y * dpr, w * dpr, h * dpr];
    }
    function nearest(i) { for (var d = 0; d <= N / 2; d++) { if (texs[mod(i + d)]) return mod(i + d); if (texs[mod(i - d)]) return mod(i - d); } return -1; }
    function draw() {
      var pos = mod(cur), lo = Math.floor(pos) % N, hi = (lo + 1) % N, t = pos - Math.floor(pos), b = box();
      if (!dirty && lit === lastLit && Math.abs(pos - shown) < 0.002) return;
      dirty = false; shown = pos; lastLit = lit;
      if (!gl) {
        var n = nearest(mod(Math.round(pos))); if (n < 0) return; ctx.globalAlpha = 1; ctx.clearRect(0, 0, cv.width, cv.height);
        if (lit < 1 && dark) { ctx.drawImage(dark, b[0], b[1], b[2], b[3]); ctx.globalAlpha = lit; }
        ctx.drawImage(texs[n], b[0], b[1], b[2], b[3]); return;
      }
      var pair = texs[lo] && texs[hi] && flowT;
      if (!pair) { lo = hi = nearest(mod(Math.round(pos))); if (lo < 0) return; t = 0; }
      gl.viewport(0, 0, cv.width, cv.height);
      [texs[lo], texs[hi], dark, flowT].forEach(function (x, k) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x || texs[lo]); });
      gl.uniform4f(U.box, b[0], b[1], b[2], b[3]); gl.uniform1f(U.ch, cv.height); gl.uniform1f(U.t, t); gl.uniform1f(U.i, lo); gl.uniform1f(U.lit, lit);
      gl.uniform1f(U.hasD, lit < 1 && dark ? 1 : 0); gl.uniform1f(U.hasF, pair ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (window.__film) window.__film(cur, pair ? 1 : 0);
    }
    on(window, 'resize', function () { if (stick.clientWidth !== W || Math.abs(stick.clientHeight - H) > 90) { size(); draw(); } });
    /* drag to spin; vertical swipes still scroll the page */
    var down = false, px = 0;
    on(stick, 'pointerdown', function (e) { if (e.target.closest('a,button')) return; down = true; px = e.clientX; vel = 0; });
    on(window, 'pointermove', function (e) { if (!down) return; var dx = e.clientX - px; px = e.clientX; vel = -dx * (small ? 0.2 : 0.09); drag += vel; });
    ['pointerup', 'pointercancel'].forEach(function (n) { on(window, n, function () { down = false; }); });
    if (!motion) return;
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(film);
    ST.create({ trigger: film, start: 'top top', end: 'bottom bottom', onUpdate: function (s) { scroll = s.progress; chapters(scroll); } });
    gsap.ticker.add(function (time, ms) {
      if (!visible || !ready) return;
      var dt = Math.min(ms, 50) / 1000, f = dt * 60;
      if (!down) { vel *= Math.pow(0.93, f); drag += vel * f; }
      /* a slow breathing sway while the visitor reads the headline; it fades, never cuts */
      calm += (clamp(1 - scroll / 0.05, 0, 1) - calm) * (1 - Math.exp(-dt * 3));
      var goal = scroll * N + drag + Math.sin(time / 2.6) * 1.6 * calm, was = Math.round(cur);
      /* critically damped spring: wheel notches come out as one continuous turn */
      for (var n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n, k = 0; k < n; k++) { spd += ((goal - cur) * 110 - spd * 21) * h; spd = clamp(spd, -84, 84); cur += spd * h; }
      /* never outrun the decoder: ease off for a moment instead of skipping */
      if (gl) { var lead = mod(Math.floor(cur) + (spd < 0 ? -1 : 2)); if (Math.abs(spd) > 14 && !texs[lead] && blobs[lead]) spd *= Math.pow(0.8, f); }
      upload(Object.keys(bmps).some(function (k) { return dist(+k) < 3; }) ? 2 : 1);
      if (Math.round(cur) !== was || flying < 2) around(); draw();
    });
    var hero = $('.hero'), chs = $$('[data-chap]'), bars = $$('#track b'), act = -2;
    function chapters(p) {
      var a = p < 0.13 ? -1 : p < 0.40 ? 0 : p < 0.68 ? 1 : 2;
      bars.forEach(function (b, i) { b.style.transform = 'scaleX(' + clamp(p * 4 - i, 0, 1) + ')'; });
      if (a === act) return; act = a;
      gsap.to(hero, { autoAlpha: a < 0 ? 1 : 0, y: a < 0 ? 0 : -50, duration: 0.5, ease: 'power3.out', overwrite: true });
      chs.forEach(function (c, i) {
        var ws = $$('.w>span', c);
        if (i === a) { gsap.set(c, { autoAlpha: 1 }); gsap.fromTo(ws, { yPercent: 110, rotate: 5 }, { yPercent: 0, rotate: 0, duration: 1, stagger: 0.05, ease: 'expo.out', overwrite: true }); gsap.fromTo($('p', c), { autoAlpha: 0, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.9, delay: 0.18, ease: 'expo.out', overwrite: true }); }
        else gsap.to(c, { autoAlpha: 0, duration: 0.3, overwrite: true });
      });
    }
    chs.forEach(function (c) { split($('h2', c)); });
    chapters(0);
  })();

  /* 4. Headings ---------------------------------------------------------- */
  function split(el) {
    if (!el || el.dataset.done) return; el.dataset.done = 1;
    (function walk(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var f = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(function (t) { if (!t) return; if (/^\s+$/.test(t)) { f.append(' '); return; } var w = document.createElement('span'), s = document.createElement('span'); w.className = 'w'; s.textContent = t; w.append(s); f.append(w); });
          c.replaceWith(f);
        } else if (c.nodeType === 1) walk(c);
      });
    })(el);
  }
  if (motion) {
    $$('[data-split]').forEach(function (h) {
      split(h);
      gsap.from($$('.w>span', h), { yPercent: 112, rotate: 6, duration: 1.15, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: h, start: 'top 88%' } });
    });
    $$('[data-up]').forEach(function (e) { gsap.from(e, { y: 34, autoAlpha: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: e, start: 'top 92%' } }); });
  }
  /* Headline and logo letters swell toward the pointer (or finger). */
  function elastic(el, base, max, reach) {
    if (!motion || !el) return [];
    var cs = [], mx = -9999, my = -9999, live = false;
    $$('.ln', el).concat(el.classList.contains('hero__t') ? [] : [el]).forEach(function (l) {
      (function walk(n) { Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) { var f = document.createDocumentFragment(); c.textContent.split('').forEach(function (ch) { if (ch === ' ') { f.append(' '); return; } var s = document.createElement('span'); s.className = 'c'; s.textContent = ch; f.append(s); cs.push(s); }); c.replaceWith(f); }
        else walk(c); }); })(l);
    });
    var st = cs.map(function () { return 0; });
    new IntersectionObserver(function (e) { live = e[0].isIntersecting; }).observe(el);
    var mv = function (e) { mx = e.clientX; my = e.clientY; };
    on(window, 'pointermove', mv, { passive: true }); on(window, 'pointerdown', mv, { passive: true });
    on(window, 'pointerup', function (e) { if (e.pointerType !== 'mouse') mx = -9999; });
    on(window, 'pointercancel', function () { mx = -9999; });
    gsap.ticker.add(function () {
      if (!live || (mx < -999 && !st.some(function (v) { return v > 0.004; }))) return;
      if (scrollY > innerHeight * 0.7) return;
      var rs = cs.map(function (c) { return c.getBoundingClientRect(); });
      cs.forEach(function (c, i) {
        var r = rs[i], d = Math.hypot(mx - r.left - r.width / 2, my - r.top - r.height / 2), k = Math.max(0, 1 - d / reach); k = k * k * (3 - 2 * k);
        var o = st[i]; st[i] = lerp(o, k, 0.13); if (Math.abs(st[i] - o) < 0.0005) return;
        c.style.fontVariationSettings = '"wght" ' + Math.round(lerp(base, 900, st[i])) + ', "wdth" ' + lerp(max[0], max[1], st[i]).toFixed(1);
        c.style.transform = 'translateY(' + (-st[i] * 5).toFixed(1) + 'px)';
      });
    });
    return cs;
  }
  var heroCs = elastic($('#heroT'), 760, phone() ? [82, 90] : [96, 106], 260);
  if (motion) {
    gsap.from('#heroT .ln', { yPercent: 60, autoAlpha: 0, duration: 1.4, stagger: 0.12, ease: 'expo.out', delay: 0.25 });
    gsap.from('.hero__side > *', { y: 30, autoAlpha: 0, duration: 1.1, stagger: 0.1, ease: 'expo.out', delay: 0.7 });
    gsap.from('.nav > *', { y: -24, autoAlpha: 0, duration: 1, stagger: 0.07, ease: 'expo.out', delay: 0.5, clearProps: 'all' });
    /* logo letters */
    var ls = $$('#logoWord i'), lx = -999, ly = -999, ll = [];
    var ml = function () { var pad = parseFloat(getComputedStyle(nav).paddingLeft); ll = ls.map(function (l) { return l.offsetLeft + pad; }); };
    ml(); on(window, 'resize', ml); if (document.fonts) document.fonts.ready.then(ml);
    on(window, 'pointermove', function (e) { lx = e.clientX; ly = e.clientY; }, { passive: true });
    gsap.ticker.add(function () {
      if (nav.classList.contains('away')) return; var t = performance.now() / 1000;
      ls.forEach(function (l, i) { var r = ll[i], k = Math.max(0, 1 - Math.hypot(lx - r - 8, ly - 32) / 110); l._k = lerp(l._k || 0, k, 0.14); l.style.transform = 'translateY(' + (Math.sin(t * 1.7 + i * 0.55) * 1.3 - l._k * 9).toFixed(2) + 'px) rotate(' + (l._k * (i % 2 ? 9 : -9)).toFixed(1) + 'deg)'; });
    });
  }

  /* 5. Finish studio ------------------------------------------------------ */
  var FIN = {
    dirty: ['Before wash', 'before wash', 'A few weeks of Delhi: dust film, dried water marks and mud along the sills.', 'foam-wash', 'Book a foam wash'],
    wash: ['After wash', 'after wash', 'Foam lifts the grit, water carries it off. Clean, wet and ready to protect.', 'foam-wash', 'Book a foam wash'],
    ceramic: ['Ceramic', 'Ceramic', 'Glass-like gloss and deeper colour. Reflections turn razor sharp.', 'ceramic-coating', 'Book ceramic coating'],
    graphene: ['Graphene', 'Graphene', 'Water pulls into beads and rolls off, taking the dust along.', 'graphene-coating', 'Book graphene coating'],
    ppf: ['PPF gloss', 'Gloss PPF', 'A clear film that takes the chips and scratches so your paint does not.', 'ppf', 'Book PPF'],
    matte: ['PPF matte', 'Matte PPF', 'A satin skin over your own colour, with full film protection underneath.', 'ppf', 'Book PPF']
  };
  (function () {
    var stage = $('#stage'), cv = $('#gl'), fxc = $('#fx'), fb = $('#stageFb'), grip = $('#grip'), tagL = $('#tagL'), tagR = $('#tagR');
    var state = { fin: 'ceramic', col: 'red', h: 0.3, s: -0.2, t: 0, mode: 0, act: 0, busy: false };
    var cache = {}, small = phone();
    var src = function (f, c) { return R + 'st-' + f + '-' + c + (small ? '-m' : '') + '.webp'; };
    function img(f, c) {
      var k = f + c; if (cache[k]) return cache[k];
      return (cache[k] = new Promise(function (ok, no) { var i = new Image(); i.onload = function () { (i.decode ? i.decode().catch(function () {}) : Promise.resolve()).then(function () { ok(i); }); }; i.onerror = no; i.src = src(f, c); }));
    }
    var gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' }), U = {}, tex = [];
    if (gl) {
      var VS = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0.,1.);}';
      var FS = 'precision highp float;varying vec2 v;uniform sampler2D D,C,N;uniform float h,s,t,m,a,asp;' +
        'float H(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}' +
        'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);}' +
        'float fb(vec2 p){return n(p)*.55+n(p*2.1)*.28+n(p*4.3)*.17;}' +
        'void main(){vec2 u=v;float e=s;' +
        /* 1 foam, 2 water, 3 film roll, 4 spray, 5 dust */
        'float wob=(fb(vec2(v.y*9.,t*.9))-.5);if(m==1.)e+=wob*.13;else if(m==2.)e+=wob*.06+sin(v.y*40.+t*9.)*.002;else if(m==4.)e+=wob*.05;else if(m==5.)e+=wob*.22;' +
        'float d=v.x-e;float body=smoothstep(.2,.3,v.y)*smoothstep(.93,.84,v.y);' +
        'if(m==2.){float q=exp(-d*d/.0016)*a;u+=vec2(n(v*vec2(60.,22.)+vec2(0.,-t*14.))-.5,n(v*vec2(52.,26.)+t*5.)-.5)*q*.045;}' +
        'float soft=m==4.?.06:m==5.?.09:m==1.?.006:.0015;float k=1.-smoothstep(-soft,soft,d);' +
        'vec3 c=mix(texture2D(C,u).rgb,texture2D(N,u).rgb,k);' +
        'if(m==2.){float q=exp(-d*d/.0009)*a*body;c+=vec3(.55,.75,.9)*q*(.18+.6*pow(n(v*vec2(150.,9.)+vec2(0.,-t*20.)),3.));}' +
        'if(m==3.&&a>0.){float w=.021;float z=d/w;float top=smoothstep(.17,.175,v.y)*smoothstep(.905,.9,v.y);' +
        'if(abs(z)<1.&&top>0.){float r=sqrt(1.-z*z);vec3 b=texture2D(N,vec2(e+z*.09,v.y)).rgb;float sp=pow(max(0.,1.-abs(z+.38)*2.2),6.)+.5*pow(max(0.,1.-abs(z-.55)*4.),4.);float ed=fract(z*3.+t*2.);c=mix(c,b*.55+vec3(.62,.68,.72)*(.16+.38*r)+vec3(1.)*sp*.75+ed*.02,top*a*.96);}' +
        'c*=1.-.45*exp(-abs(d-w)/.02)*step(w,d)*body*a;}' +
        'if(m==4.){float q=exp(-d*d/.003)*a*body;c+=vec3(1.,.42,.14)*q*(.12+.35*fb(v*vec2(34.,20.)+t*2.));}' +
        'if(m==6.){float q=exp(-d*d/.0011)*a*body;c+=vec3(.8,.9,1.)*q*.42;}' +
        'c=mix(texture2D(D,v).rgb,c,step(h,v.x));gl_FragColor=vec4(c,1.);}';
      var sh = function (ty, s) { var o = gl.createShader(ty); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; };
      var pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) gl = null;
      else {
        gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        var lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
        ['h', 's', 't', 'm', 'a', 'D', 'C', 'N'].forEach(function (k) { U[k] = gl.getUniformLocation(pr, k); });
        ['D', 'C', 'N'].forEach(function (k, i) { tex[i] = gl.createTexture(); gl.uniform1i(U[k], i); });
      }
    }
    var bound = [];
    function bind(i, im) { if (!gl || bound[i] === im) return; bound[i] = im; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(function (w) { gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); }
    /* the phone render is 5:4; the square stage crops it evenly with object-fit */
    if (small) { cv.style.objectFit = 'cover'; }
    function size() { cv.width = small ? 1200 : 1920; cv.height = small ? 960 : 1080; if (gl) gl.viewport(0, 0, cv.width, cv.height); fxc.width = stage.clientWidth; fxc.height = stage.clientHeight; }
    /* on the square phone stage, screen x ≠ image x */
    function toImg(x) { if (!small) return x; var r = 1.25 * stage.clientHeight / stage.clientWidth; return 0.5 + (x - 0.5) / r; }
    function toScr(x) { if (!small) return x; var r = 1.25 * stage.clientHeight / stage.clientWidth; return 0.5 + (x - 0.5) * r; }
    var visible = false, dirtyF = true;
    function render() {
      if (!gl) return; gl.uniform1f(U.h, toImg(state.h)); gl.uniform1f(U.s, state.s); gl.uniform1f(U.t, state.t); gl.uniform1f(U.m, state.mode); gl.uniform1f(U.a, state.act); gl.drawArrays(gl.TRIANGLES, 0, 3);
      grip.style.left = state.h * 100 + '%'; grip.setAttribute('aria-valuenow', Math.round(state.h * 100));
      tagL.style.opacity = state.h < 0.16 ? 0 : 1; tagR.style.opacity = state.h > 0.86 ? 0 : 1;
    }
    /* particles riding the edge */
    var P = [], fx = fxc.getContext('2d');
    /* one soap bubble, drawn once: thin rim, soft body, small highlight */
    var suds = document.createElement('canvas'); suds.width = suds.height = 48;
    (function (c) { var g = c.createRadialGradient(24, 24, 2, 24, 24, 20); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(0.72, 'rgba(240,248,255,.22)'); g.addColorStop(0.93, 'rgba(255,255,255,.72)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 48, 48); c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.ellipse(17, 16, 4, 2.4, -0.7, 0, 6.3); c.fill(); })(suds.getContext('2d'));
    function spawn(x) {
      if (x < 0.03 || x > 0.97) return;
      var m = state.mode, W = fxc.width, H = fxc.height, n = small ? 5 : 9, i, y;
      for (i = 0; i < n; i++) {
        y = H * (0.24 + Math.random() * 0.6); var px = x * W;
        if (m === 1) P.push({ x: px + Math.random() * 40 - 10, y: y, vx: 1 + Math.random() * 3, vy: -1 + Math.random() * 2.4, g: 0.09, r: 0.8 + Math.pow(Math.random(), 3) * 5.5, l: 1, d: 0.026, b: 1 });
        if (m === 2) P.push({ x: px, y: H * (0.1 + Math.random() * 0.62), vx: 2 + Math.random() * 7, vy: 1 + Math.random() * 6, g: 0.34, r: 0.8 + Math.random() * 1.7, l: 1, d: 0.026, c: '205,232,250', s: 1 });
        if (m === 4 && i % 2) P.push({ x: px + Math.random() * 60, y: y, vx: -0.6 + Math.random() * 2, vy: -0.6 + Math.random(), g: 0.01, r: 0.8 + Math.random() * 1.5, l: 1, d: 0.02, c: '255,150,86' });
        if (m === 5) P.push({ x: px + Math.random() * 120 - 40, y: y - 40, vx: 0.4 + Math.random() * 1.4, vy: 0.2 + Math.random(), g: 0.02, r: 0.7 + Math.random() * 1.9, l: 1, d: 0.012, c: '176,142,98' });
        if (m === 6 && i % 3 === 0) P.push({ x: px, y: y, vx: 0, vy: 0, g: 0, r: 5 + Math.random() * 12, l: 1, d: 0.03, c: '235,244,255', k: 1 });
      }
    }
    function drawFx() {
      fx.clearRect(0, 0, fxc.width, fxc.height); if (!P.length) return;
      P = P.filter(function (p) { p.x += p.vx; p.y += p.vy; p.vy += p.g; p.l -= p.d; if (p.l <= 0) return false; var o = Math.min(1, p.l * 1.6);
        if (p.k) { var r = p.r * Math.sin(p.l * 3.14); fx.fillStyle = 'rgba(' + p.c + ',' + o + ')'; fx.beginPath(); fx.moveTo(p.x, p.y - r); fx.quadraticCurveTo(p.x, p.y, p.x + r, p.y); fx.quadraticCurveTo(p.x, p.y, p.x, p.y + r); fx.quadraticCurveTo(p.x, p.y, p.x - r, p.y); fx.quadraticCurveTo(p.x, p.y, p.x, p.y - r); fx.fill(); }
        else if (p.s) { fx.strokeStyle = 'rgba(' + p.c + ',' + o * 0.75 + ')'; fx.lineWidth = p.r; fx.beginPath(); fx.moveTo(p.x, p.y); fx.lineTo(p.x - p.vx * 2.4, p.y - p.vy * 2.4); fx.stroke(); }
        else if (p.b) { fx.globalAlpha = o * 0.8; fx.drawImage(suds, p.x - p.r * 2, p.y - p.r * 2, p.r * 4, p.r * 4); fx.globalAlpha = 1; }
        else { fx.fillStyle = 'rgba(' + p.c + ',' + o * 0.85 + ')'; fx.beginPath(); fx.arc(p.x, p.y, p.r, 0, 6.3); fx.fill(); } return true; });
    }
    var raf = 0;
    function loop() { raf = 0; state.t += 0.016; if (state.busy) spawn(toScr(state.s)); if (state.busy || dirtyF) { render(); dirtyF = false; } var had = P.length; drawFx(); if (visible && (state.busy || P.length || had || dirtyF)) raf = requestAnimationFrame(loop); }
    function kick() { dirtyF = true; if (!raf) raf = requestAnimationFrame(loop); }
    var MODE = { foam: 1, wash: 2, ppf: 3, matte: 3, graphene: 4, dirty: 5, ceramic: 6 };
    function sweep(name, dur, col, id) {
      return img(name, col).then(function (im) { return new Promise(function (ok) {
        if (id !== job) return ok(false);
        bind(2, im); state.mode = MODE[name] || 6; state.s = -0.12; state.busy = true; kick();
        if (!motion) { state.s = 1.2; state.busy = false; bind(1, im); kick(); return ok(true); }
        gsap.to(state, { act: 1, duration: 0.25, overwrite: 'auto' });
        gsap.fromTo(state, { s: small ? 0.02 : 0 }, { s: 1.12, duration: dur, ease: 'sine.inOut', overwrite: 'auto', onComplete: function () { bind(1, im); state.s = -0.2; state.act = 0; ok(id === job); } });
      }); });
    }
    var job = 0;
    function note() { var f = FIN[state.fin], c = $('.sw.on').dataset.name.toLowerCase(); $('#noteT').textContent = f[0] + ' on ' + c; $('#noteD').textContent = f[2]; $('#noteB .btn__l').textContent = f[4]; $('#noteB').dataset.book = f[3]; tagR.textContent = f[0]; }
    function apply(name) {
      var id = ++job; state.fin = name; note();
      if (!gl) { fb.src = src(name, state.col); return; }
      gsap && gsap.killTweensOf(state);
      if (motion) gsap.to(state, { h: 0, duration: 0.45, ease: 'power3.out', onUpdate: kick });
      var col = state.col, run = name === 'wash'
        ? sweep('dirty', 0.01, col, id).then(function () { return sweep('foam', 1.5, col, id); }).then(function (k) { return k && sweep('wash', 1.7, col, id); })
        : sweep(name, name === 'ppf' || name === 'matte' ? 2.1 : 1.6, col, id);
      run.then(function (k) { if (!k || id !== job) return; state.busy = false; state.mode = 0; if (motion && name !== 'dirty') gsap.to(state, { h: 0.34, duration: 1.1, ease: 'expo.out', onUpdate: kick }); kick(); }).catch(function () { state.busy = false; });
    }
    function paint(col) {
      var id = ++job; state.col = col; note();
      if (!gl) { fb.src = src(state.fin, col); return; }
      if (gsap) gsap.killTweensOf(state); var keep = state.h > 0.02 ? state.h : 0.34;
      Promise.all([img(state.fin, col), img('dirty', col)]).then(function (r) {
        if (id !== job) return; state.mode = 6; state.busy = true; state.s = -0.1; bind(2, r[0]); kick();
        var fin = function () { bind(1, r[0]); bind(0, r[1]); state.s = -0.2; state.act = 0; state.busy = false; state.mode = 0; kick(); };
        if (!motion) return fin();
        gsap.to(state, { act: 1, duration: 0.2 }); gsap.to(state, { h: 0, duration: 0.3, ease: 'power3.out' });
        gsap.fromTo(state, { s: 0 }, { s: 1.12, duration: 1.05, ease: 'sine.inOut', onComplete: function () { if (id !== job) return; fin(); if (state.fin !== 'dirty') gsap.to(state, { h: keep, duration: 0.9, ease: 'expo.out', onUpdate: kick }); } });
      }).catch(function () {});
    }
    function group(sel, cb) {
      var bs = $$(sel); bs.forEach(function (b, i) {
        b.tabIndex = b.classList.contains('on') ? 0 : -1;
        on(b, 'click', function () { bs.forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); x.tabIndex = x === b ? 0 : -1; }); var p = b.parentNode; if (p.scrollWidth > p.clientWidth) p.scrollTo({ left: b.offsetLeft - (p.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); cb(b); });
        on(b, 'keydown', function (e) { var d = /Right|Down/.test(e.key) ? 1 : /Left|Up/.test(e.key) ? -1 : 0; if (d) { e.preventDefault(); var n = bs[(i + d + bs.length) % bs.length]; n.focus(); n.click(); } });
        on(b, 'pointerenter', function () { if (b.dataset.fin) img(b.dataset.fin, state.col).catch(function () {}); });
      });
    }
    group('.fin', function (b) { apply(b.dataset.fin); });
    group('.sw', function (b) { paint(b.dataset.col); });
    /* drag the divider anywhere on the stage */
    var dn = false;
    function to(e) { var r = stage.getBoundingClientRect(); if (gsap) gsap.killTweensOf(state, 'h'); state.h = clamp((e.clientX - r.left) / r.width, 0, 1); kick(); }
    on(stage, 'pointerdown', function (e) { if (state.busy) return; dn = true; if (e.pointerType === 'mouse') to(e); });
    on(window, 'pointermove', function (e) { if (dn && !state.busy) to(e); });
    ['pointerup', 'pointercancel'].forEach(function (n) { on(window, n, function () { dn = false; }); });
    on(grip, 'keydown', function (e) { var d = e.key === 'ArrowRight' ? 0.04 : e.key === 'ArrowLeft' ? -0.04 : 0; if (d) { e.preventDefault(); state.h = clamp(state.h + d, 0, 1); kick(); } });
    var begun = false;
    new IntersectionObserver(function (es) {
      visible = es[0].isIntersecting; if (!visible) return; if (begun) return kick(); begun = true; size();
      if (!gl) return; Promise.all([img('dirty', 'red'), img('ceramic', 'red')]).then(function (r) {
        bind(0, r[0]); bind(1, r[1]); bind(2, r[1]); fb.style.visibility = 'hidden';
        if (motion) { state.h = 1; gsap.to(state, { h: 0.34, duration: 2, delay: 0.25, ease: 'power3.inOut', onUpdate: kick }); } kick();
        if (!saveData) afterHero(function () { ['foam', 'wash', 'graphene', 'ppf', 'matte'].forEach(function (f, i) { setTimeout(function () { img(f, 'red').catch(function () {}); }, i * 350); }); });
      }).catch(function () { cv.style.display = 'none'; });
    }, { rootMargin: '25% 0px' }).observe(stage);
    on(window, 'resize', function () { if (!begun) return; fxc.width = stage.clientWidth; fxc.height = stage.clientHeight; kick(); });
    note();
  })();

  /* 5b. Paint layers: scroll drops each slab on to the stack, then they float apart */
  (function () {
    var sec = $('#layers'), S = $('#layS'), ply = $$('.ply', S), li = $$('#lays li'), box = $('#lay3d'), N = ply.length;
    var p = 0, q = 0, rz = 0, vz = 0, dn = false, px = 0, vis = false, cur = -1;
    function place(t) {
      var g = S.offsetWidth / 400, k = t * (N - 0.2) / 0.84, end = clamp((t - 0.84) / 0.16, 0, 1); end = end * end * (3 - 2 * end);
      ply.forEach(function (el, i) {
        var a = i ? clamp(k - i + 0.5, 0, 1) : 1, e = 1 - Math.pow(1 - a, 3), rest = i * 15 + end * i * 44;
        el.style.opacity = clamp(a * 2.4, 0, 1); el.style.transform = 'translateZ(' + ((rest + (1 - e) * 330 - (end * 118 + k * 5)) * g).toFixed(1) + 'px) rotateZ(' + ((1 - e) * 26).toFixed(1) + 'deg)';
      });
      var n = clamp(Math.floor(k + 0.35), 0, N - 1);
      if (n !== cur) { cur = n; li.forEach(function (l, i) { l.classList.toggle('on', i === n); l.classList.toggle('in', i < n); }); ply.forEach(function (l, i) { l.classList.toggle('on', i === n); }); }
      S.style.transform = 'rotateX(' + (60 - end * 5) + 'deg) rotateZ(' + (-42 + t * 34 + rz).toFixed(2) + 'deg)';
    }
    if (!motion) { li.forEach(function (l) { l.classList.add('on'); }); place(1); return; }
    place(0); ST.create({ trigger: sec, start: 'top top', end: 'bottom bottom', onUpdate: function (s) { p = s.progress; } });
    new IntersectionObserver(function (e) { vis = e[0].isIntersecting; }).observe(sec);
    on(box, 'pointerdown', function (e) { dn = true; px = e.clientX; }); on(window, 'pointermove', function (e) { if (!dn) return; vz = (e.clientX - px) * -0.35; px = e.clientX; rz += vz; }); ['pointerup', 'pointercancel'].forEach(function (n) { on(window, n, function () { dn = false; }); });
    gsap.ticker.add(function () { if (!vis) return; if (!dn) { vz *= 0.93; rz = (rz + vz) * 0.985; } q = lerp(q, p, 0.13); place(q); });
  })();

  /* 6. Polish the bonnet --------------------------------------------------- */
  (function () {
    var box = $('#rub'), cv = $('#rubCv'), pad = $('#pad'), ctx = cv.getContext('2d'), mask = document.createElement('canvas'), mx = mask.getContext('2d');
    var good = null, W = 0, H = 0, GX = 22, GY = 15, cells, done = false, lx = null, ly = null, rot = 0, touched = false;
    function reset() { cells = new Uint8Array(GX * GY); done = false; mx.clearRect(0, 0, W, H); ctx.clearRect(0, 0, W, H); $('#polPct').textContent = '0%'; $('#polMsg').textContent = 'corrected'; }
    function init() {
      var d = Math.min(devicePixelRatio || 1, 1.5); W = mask.width = cv.width = Math.round(box.clientWidth * d); H = mask.height = cv.height = Math.round(box.clientHeight * d); reset();
      good = new Image(); good.onload = function () { if (motion) demo(); }; good.src = R + 'm-fixed' + (phone() ? '-m' : '') + '.webp';
    }
    function paint() { ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H); ctx.drawImage(mask, 0, 0); ctx.globalCompositeOperation = 'source-in'; var r = good.naturalWidth / good.naturalHeight, w = Math.max(W, H * r), h = w / r; ctx.drawImage(good, (W - w) / 2, (H - h) / 2, w, h); }
    function dab(x, y) {
      if (!good || !good.naturalWidth) return; var r = box.getBoundingClientRect(), k = W / r.width, rad = (phone() ? 58 : 74) * k, X = x * k, Y = y * k;
      var n = lx === null ? 1 : Math.max(1, Math.ceil(Math.hypot(X - lx, Y - ly) / (rad * 0.3)));
      for (var i = 1; i <= n; i++) { var qx = lx === null ? X : lerp(lx, X, i / n), qy = ly === null ? Y : lerp(ly, Y, i / n), g = mx.createRadialGradient(qx, qy, rad * 0.35, qx, qy, rad); g.addColorStop(0, 'rgba(0,0,0,.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); mx.fillStyle = g; mx.beginPath(); mx.arc(qx, qy, rad, 0, 6.3); mx.fill();
        for (var a = 0; a < GX * GY; a++) if (!cells[a]) { var cx = (a % GX + 0.5) / GX * W, cy = ((a / GX | 0) + 0.5) / GY * H; if (Math.hypot(cx - qx, cy - qy) < rad * 0.72) cells[a] = 1; } }
      lx = X; ly = Y; paint(); rot += 34; pad.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + rot + 'deg)';
      var c = 0; for (var b = 0; b < cells.length; b++) c += cells[b]; var pc = Math.round(c / cells.length * 100);
      if (!done) $('#polPct').textContent = pc + '%';
      if (pc > 72 && !done) finish();
    }
    function finish() { done = true; $('#polMsg').textContent = 'corrected. Now do that to the whole car.'; var o = { v: 0 }, p0 = parseInt($('#polPct').textContent, 10); if (!motion) { mx.fillRect(0, 0, W, H); paint(); $('#polPct').textContent = '100%'; return; } gsap.to(o, { v: 1, duration: 1.1, ease: 'power2.out', onUpdate: function () { mx.fillStyle = 'rgba(0,0,0,' + o.v * 0.2 + ')'; mx.fillRect(0, 0, W, H); paint(); $('#polPct').textContent = Math.round(lerp(p0, 100, o.v)) + '%'; }, onComplete: function () { mx.fillStyle = '#000'; mx.fillRect(0, 0, W, H); paint(); } }); }
    /* the pad makes one pass by itself so the idea is obvious on a phone */
    function demo() { var o = { t: 0 }; ST.create({ trigger: box, start: 'top 62%', once: true, onEnter: function () { if (touched) return; pad.classList.add('on'); gsap.to(o, { t: 1, duration: 1.7, ease: 'sine.inOut', onUpdate: function () { if (touched) return; dab(box.clientWidth * (0.16 + 0.62 * o.t), box.clientHeight * (0.72 - 0.22 * Math.sin(o.t * 6.3) - 0.12 * o.t)); }, onComplete: function () { if (!touched) { pad.classList.remove('on'); lx = ly = null; } } }); } }); }
    var act = false, pt = function (e) { var r = box.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    on(box, 'pointerdown', function (e) { touched = true; act = true; lx = ly = null; pad.classList.add('on'); var p = pt(e); dab(p[0], p[1]); });
    on(box, 'pointermove', function (e) { if (e.pointerType !== 'mouse' && !act) return; if (!touched) { touched = true; lx = ly = null; } pad.classList.add('on'); var p = pt(e); dab(p[0], p[1]); });
    var end = function () { act = false; lx = ly = null; pad.classList.remove('on'); };
    on(box, 'pointerleave', end); on(box, 'pointerup', function (e) { if (e.pointerType !== 'mouse') end(); }); on(box, 'pointercancel', end);
    on($('#polReset'), 'click', reset);
    new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { o.disconnect(); init(); } }, { rootMargin: '60% 0px' }).observe(box);
  })();

  /* 7. Services reel: pinned on desktop, swipe on phones -------------------- */
  var reel = $('#reel'), bar = $('#reelBar');
  function depth(list, vw) { list.forEach(function (c) { var r = c.getBoundingClientRect(), d = clamp((r.left + r.width / 2 - vw / 2) / vw, -1, 1), im = $('img', c); if (im) im.style.translate = (d * -7).toFixed(2) + '% 0'; if (!fine) { c.classList.toggle('lit', Math.abs(d) < 0.3); c.style.setProperty('--mx', (50 - d * 120) + '%'); if (motion) c.style.transform = 'perspective(900px) rotateY(' + (d * -13).toFixed(2) + 'deg) scale(' + (1 - Math.abs(d) * 0.07).toFixed(3) + ')'; } }); }
  if (motion) {
    var mm = gsap.matchMedia(), cards = $$('.card'), hcards = $$('.hcard');
    mm.add('(min-width:761px) and (min-height:600px)', function () {
      var dist = function () { return Math.max(0, reel.scrollWidth - document.documentElement.clientWidth); };
      gsap.to(reel, { x: function () { return -dist(); }, ease: 'none', scrollTrigger: { trigger: '.services__pin', start: 'top top', end: function () { return '+=' + dist(); }, pin: true, scrub: 0.6, invalidateOnRefresh: true, anticipatePin: 1,
        onUpdate: function (s) { bar.style.transform = 'scaleX(' + lerp(0.14, 1, s.progress) + ')'; var v = clamp(s.getVelocity() / 900, -5, 5); gsap.to(cards, { skewX: -v * 0.7, duration: 0.5, overwrite: 'auto' }); depth(cards, innerWidth); } } });
    });
    mm.add('(max-width:760px), (max-height:599px)', function () {
      var f = function () { bar.style.transform = 'scaleX(' + lerp(0.14, 1, reel.scrollLeft / Math.max(1, reel.scrollWidth - reel.clientWidth)) + ')'; depth(cards, innerWidth); }, g = function () { depth(hcards, innerWidth); };
      reel.addEventListener('scroll', f, { passive: true }); $('#hgrid').addEventListener('scroll', g, { passive: true }); f(); g();
      gsap.from(reel, { x: 120, duration: 1.3, ease: 'expo.out', clearProps: 'transform', scrollTrigger: { trigger: reel, start: 'top 85%' } });
      gsap.from('#hgrid', { x: 120, duration: 1.3, ease: 'expo.out', clearProps: 'transform', scrollTrigger: { trigger: '#hgrid', start: 'top 85%' } });
      return function () { reel.removeEventListener('scroll', f); };
    });
    mm.add('(max-width:760px)', function () {
      /* process cards stack and recede as the next one lands */
      $$('.step').forEach(function (s, i, a) { s.style.setProperty('--k', i); if (a[i + 1]) gsap.fromTo(s, { scale: 1, filter: 'brightness(1)' }, { scale: 0.93, filter: 'brightness(0.6)', ease: 'none', scrollTrigger: { trigger: a[i + 1], start: 'top 85%', end: 'top 18%', scrub: true } }); });
    });
    mm.add('(min-width:761px)', function () { gsap.from(hcards, { y: 90, rotateX: -14, autoAlpha: 0, transformPerspective: 900, duration: 1.2, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger: '#hgrid', start: 'top 82%' } }); });
    /* light bands rise like a sheet; cafe photo drifts */
    gsap.from('.light:not(.light--2)', { scale: 0.955, transformOrigin: '50% 0', ease: 'none', scrollTrigger: { trigger: '#process', start: 'top bottom', end: 'top 25%', scrub: true } });
    gsap.fromTo('[data-par]', { yPercent: -7 }, { yPercent: 7, ease: 'none', scrollTrigger: { trigger: '.kafe', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.from('.kafe__meal', { y: 120, rotate: 7, ease: 'none', scrollTrigger: { trigger: '.kafe__meal', start: 'top bottom', end: 'top 40%', scrub: true } });
    gsap.from('.wiz', { y: 80, rotateX: -10, autoAlpha: 0, transformPerspective: 1200, transformOrigin: '50% 100%', duration: 1.3, ease: 'expo.out', clearProps: 'all', scrollTrigger: { trigger: '.wiz', start: 'top 88%' } });
  }
  /* process panels */
  var steps = $$('.step');
  function openStep(s) { steps.forEach(function (x) { x.classList.toggle('on', x === s); }); }
  steps.forEach(function (s) { on(s, 'pointerenter', function (e) { if (e.pointerType === 'mouse') openStep(s); }); on(s, 'click', function () { openStep(s); }); on(s, 'focus', function () { openStep(s); }); });
  if (motion && !phone()) { var auto = -1; ST.create({ trigger: '#steps', start: 'top 65%', end: 'bottom 35%', onUpdate: function (p) { var i = Math.min(3, Math.floor(p.progress * 4)); if (i !== auto) { auto = i; openStep(steps[i]); } } }); }

  /* 8. Tilt + light, magnetic buttons ---------------------------------------- */
  if (motion && fine) {
    $$('[data-tilt]').forEach(function (el) {
      var rx = gsap.quickTo(el, 'rotationX', { duration: 0.6, ease: 'power3' }), ry = gsap.quickTo(el, 'rotationY', { duration: 0.6, ease: 'power3' }); gsap.set(el, { transformPerspective: 1000 });
      on(el, 'pointermove', function (e) { var r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; ry((x - 0.5) * 11); rx((0.5 - y) * 9); el.style.setProperty('--mx', x * 100 + '%'); el.style.setProperty('--my', y * 100 + '%'); });
      on(el, 'pointerleave', function () { rx(0); ry(0); });
    });
    $$('.btn,.go,.sw').forEach(function (b) {
      var x = gsap.quickTo(b, 'x', { duration: 0.5, ease: 'power3' }), y = gsap.quickTo(b, 'y', { duration: 0.5, ease: 'power3' });
      on(b, 'pointermove', function (e) { var r = b.getBoundingClientRect(); x((e.clientX - r.left - r.width / 2) * 0.22); y((e.clientY - r.top - r.height / 2) * 0.3); }); on(b, 'pointerleave', function () { x(0); y(0); });
    });
  }
  $$('.btn').forEach(function (b) { on(b, 'pointerenter', function (e) { var r = b.getBoundingClientRect(); b.style.setProperty('--x', e.clientX - r.left + 'px'); b.style.setProperty('--y', e.clientY - r.top + 'px'); }); });

  /* 10. Reviews ---------------------------------------------------------------- */
  (function () {
    var data = (window.SHINE_REVIEWS || []).filter(function (r) { return r.stars >= 4.5; }), t = $('#revT'), box = $('#revs'); if (!data.length) { $('#reviews').hidden = true; return; }
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    var html = data.map(function (r) { return '<blockquote class="rev"><div class="stars" aria-label="' + r.stars + ' out of 5">★★★★★</div><p>' + esc(r.text) + '</p><footer><b>' + (r.url ? '<a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.name) + '</a>' : esc(r.name)) + '</b>' + (r.when ? ', ' + esc(r.when) : '') + '</footer></blockquote>'; }).join('');
    $('#revList').innerHTML = html; t.innerHTML = html;
    var dlg = $('#revDlg'); on($('#revAll'), 'click', function () { dlg.showModal(); }); on($('#revX'), 'click', function () { dlg.close(); }); on(dlg, 'click', function (e) { if (e.target === dlg) dlg.close(); }); on(dlg, 'close', function () { });
    if (!motion) { box.style.overflowX = 'auto'; return; }
    for (var n = 1; n < Math.max(2, Math.ceil(10 / data.length)); n++) { var w = document.createElement('div'); w.innerHTML = html; $$('.rev', w).forEach(function (b) { b.setAttribute('aria-hidden', 'true'); $$('a', b).forEach(function (a) { a.tabIndex = -1; }); t.append(b); }); }
    /* rolls on its own, page scroll pushes it, a drag or swipe takes over */
    var x = 0, v = 0, vis = false, dn = false, px = 0, set = 0, sy = scrollY, hov = false, mv = 0;
    var meas = function () { set = t.children[data.length].offsetLeft - t.children[0].offsetLeft; pos = $$('.rev', t).map(function (c) { return c.offsetLeft + c.offsetWidth / 2; }); }, pos = []; meas(); on(window, 'resize', meas); if (document.fonts) document.fonts.ready.then(meas);
    new IntersectionObserver(function (e) { vis = e[0].isIntersecting; }).observe(box);
    on(box, 'pointerdown', function (e) { dn = true; px = e.clientX; v = 0; mv = 0; }); on(window, 'pointermove', function (e) { if (!dn) return; v = e.clientX - px; mv += Math.abs(v); px = e.clientX; x += v; }); ['pointerup', 'pointercancel'].forEach(function (k) { on(window, k, function () { dn = false; }); });
    on(box, 'click', function (e) { if (mv > 6) e.preventDefault(); }, true); on(box, 'pointerenter', function (e) { hov = e.pointerType === 'mouse'; }); on(box, 'pointerleave', function () { hov = false; });
    gsap.ticker.add(function () { var ds = scrollY - sy; sy = scrollY; if (!vis || !set) return; if (!dn) { v *= 0.94; x += v - (hov ? 0.15 : 0.9) - clamp(ds, -60, 60) * 0.55; } x = ((x % set) - set) % set; t.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)';
      /* cards bend around the visitor like a curved wall */
      var bw = box.clientWidth;
      for (var i = 0; i < pos.length; i++) {
        var d = (pos[i] + x - bw / 2) / (bw / 2 + 200);
        if (d > 1.3 || d < -1.3) continue;
        var q = d * Math.abs(d);
        t.children[i].style.transform = 'translateZ(' + (Math.abs(q) * 90).toFixed(0) + 'px) rotateY(' + (-q * (bw < 761 ? 34 : 42)).toFixed(1) + 'deg)';
      }
    });
  })();

  /* 11. Booking wizard -------------------------------------------------- */
  var form = $('#booking-form');
  var LABELS = {
    'foam-wash': 'Premium Foam Wash & Car Spa', 'ppf': 'Paint Protection Film (PPF)',
    'ceramic-coating': 'Ceramic Coating', 'graphene-coating': 'Graphene Coating',
    'interior-detailing': 'Interior Detailing & Dry Cleaning', 'paint-correction': 'Rubbing, Polishing & Paint Correction',
    'complete-makeover': 'Complete Car Makeover Package', 'home-office-cleaning': 'Home / Office Deep Cleaning',
    'house-deep-cleaning': 'House Deep Cleaning', 'sofa-dry-cleaning': 'Sofa Dry Cleaning',
    'furniture-dry-cleaning': 'Furniture Dry Cleaning', 'office-deep-cleaning': 'Office Deep Cleaning',
    'disinfection-sanitisation': 'Disinfection & Sanitisation', 'pest-control': 'Pest Control Services'
  };
  var HOME_SUBS = ['house-deep-cleaning', 'sofa-dry-cleaning', 'furniture-dry-cleaning', 'office-deep-cleaning', 'disinfection-sanitisation', 'pest-control'];
  var wz = { step: 1 };
  if (form) {
    var panes = $$('.wz-pane', form), dotsW = $$('.wz-dot', form), line = $('#wzLine');
    var btnNext = $('#wzNext'), btnBack = $('#wzBack'), btnSubmit = $('#booking-submit');
    var status = $('#form-status'), detail = $('#service_detail');

    /* Date strip: next 14 days. */
    var strip = $('#dateStrip'), dateInput = $('#preferred_date');
    var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    function iso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
    for (var i = 0; i < 14; i++) {
      var d = new Date(); d.setDate(d.getDate() + i);
      var lab = document.createElement('label');
      var top = i === 0 ? 'Today' : i === 1 ? 'Tmrw' : DAYS[d.getDay()];
      lab.innerHTML = '<input type="radio" name="date_pick" value="' + iso(d) + '"><span><small>' + top + '</small><b>' + d.getDate() + '</b><em>' + MONTHS[d.getMonth()] + '</em></span>';
      strip.appendChild(lab);
    }
    on(strip, 'change', function (e) { dateInput.value = e.target.value; });

    /* Doorstep shows the address field. */
    $$('input[name="location"]', form).forEach(function (r) {
      on(r, 'change', function () { $('#addrField').hidden = form.location.value !== 'doorstep'; });
    });

    function val(name) { var el = form.querySelector('[name="' + name + '"]:checked') || form.querySelector('[name="' + name + '"]'); return el ? (el.type === 'radio' && !el.checked ? '' : el.value.trim()) : ''; }
    function isHome() { var s = val('service'); return s === 'home-office-cleaning'; }
    function stepFlow() { return isHome() ? [1, 3, 4] : [1, 2, 3, 4]; }

    function flag(msg, el) {
      status.className = 'form-status';
      status.textContent = msg;
      if (el) {
        el.classList && el.classList.add('is-bad');
        setTimeout(function () { el.classList && el.classList.remove('is-bad'); }, 600);
        if (el.focus) el.focus({ preventScroll: true });
      }
      if (motion) gsap.fromTo(status, { x: -8 }, { x: 0, duration: 0.5, ease: 'elastic.out(1,0.3)' });
      return false;
    }
    function validate(s) {
      status.textContent = '';
      if (s === 1 && !val('service')) return flag('Pick a service to continue.');
      if (s === 2 && !val('vehicle_type')) return flag('Choose your car type.');
      if (s === 3) {
        if (!dateInput.value) return flag('Pick a date.');
        if (!val('time_slot')) return flag('Pick a time of day.');
        if (val('location') === 'doorstep' && $('#address').value.trim().length < 3) return flag('Add your address or area for doorstep service.', $('#address'));
      }
      if (s === 4) {
        var n = $('#customer_name'), p = $('#phone');
        if (n.value.trim().length < 2) return flag('Please add your name.', n);
        var digits = p.value.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
        if (digits.length !== 10) return flag('Please enter a 10-digit mobile number.', p);
        var em = $('#email').value.trim();
        if (em && !/^\S+@\S+\.\S+$/.test(em)) return flag('That email looks incomplete.', $('#email'));
      }
      return true;
    }
    function serviceLabel() {
      var s = val('service');
      var dtl = detail.value;
      return s === 'home-office-cleaning' && dtl ? LABELS[dtl] : LABELS[s] || s;
    }
    function prettyDate(v) {
      if (!v) return '';
      var p = v.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2]);
      return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
    }
    function buildSummary() {
      var rows = [['Service', serviceLabel()]];
      if (!isHome()) rows.push(['Vehicle', [val('vehicle_type'), $('#car_model').value.trim()].filter(Boolean).join(' · ')]);
      rows.push(['When', prettyDate(dateInput.value) + ' · ' + val('time_slot')]);
      rows.push(['Where', val('location') === 'doorstep' ? 'Doorstep — ' + $('#address').value.trim() : 'At the studio (CR Park)']);
      $('#summary').innerHTML = rows.map(function (r) {
        return '<dt>' + r[0] + '</dt><dd>' + r[1].replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</dd>';
      }).join('');
    }
    function show(s, back) {
      wz.step = s;
      var flow = stepFlow(), pos = flow.indexOf(s);
      panes.forEach(function (p) {
        var on_ = +p.getAttribute('data-step') === s;
        p.classList.toggle('is-on', on_);
        p.classList.toggle('is-back', on_ && !!back);
      });
      dotsW.forEach(function (d, k) {
        var n = k + 1;
        d.classList.toggle('is-on', n === s);
        d.classList.toggle('is-done', n < s && (flow.indexOf(n) > -1));
        d.style.opacity = flow.indexOf(n) > -1 ? '' : '.35';
      });
      if (line) line.style.width = (pos / (flow.length - 1)) * 100 + '%';
      btnBack.hidden = pos === 0;
      var last = pos === flow.length - 1;
      btnNext.hidden = last;
      btnSubmit.hidden = !last;
      if (last) buildSummary();
    }
    function next() {
      if (!validate(wz.step)) return;
      var flow = stepFlow(), pos = flow.indexOf(wz.step);
      if (pos < flow.length - 1) show(flow[pos + 1]);
    }
    function back() {
      var flow = stepFlow(), pos = flow.indexOf(wz.step);
      if (pos > 0) show(flow[pos - 1], true);
      status.textContent = '';
    }
    on(btnNext, 'click', next);
    on(btnBack, 'click', back);
    /* Auto-advance after choosing a service / vehicle (feels instant). */
    on($('#serviceOpts'), 'change', function () { if (val('service') !== 'home-office-cleaning') detail.value = ''; setTimeout(next, 260); });
    on($('#vehicleOpts'), 'change', function () { if ($('#car_model').value.trim() === '') $('#car_model').focus({ preventScroll: true }); });
    on(form, 'keydown', function (e) {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && btnSubmit.hidden) { e.preventDefault(); next(); }
    });

    function waMessage() {
      var lines = ['Hi ShineCars! I would like to book:', '', '• Service: ' + serviceLabel()];
      if (!isHome()) {
        lines.push('• Vehicle: ' + val('vehicle_type') + ($('#car_model').value.trim() ? ' — ' + $('#car_model').value.trim() : ''));
      }
      lines.push('• Date: ' + prettyDate(dateInput.value));
      lines.push('• Time: ' + val('time_slot'));
      lines.push('• Where: ' + (val('location') === 'doorstep' ? 'Doorstep — ' + $('#address').value.trim() : 'At the studio (CR Park)'));
      lines.push('• Name: ' + $('#customer_name').value.trim());
      lines.push('• Phone: ' + $('#phone').value.trim());
      if ($('#email').value.trim()) lines.push('• Email: ' + $('#email').value.trim());
      lines.push('', 'Please confirm my slot. Thanks!');
      return lines.join('\n');
    }
    function openWA() {
      window.open('https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(waMessage()), '_blank', 'noopener');
    }
    var sending = false;
    on(form, 'submit', function (e) {
      e.preventDefault();
      if (sending || !validate(4)) return;
      sending = true;
      var backend = (form.getAttribute('data-backend-url') || '').trim();
      var done = function (msg) {
        status.className = 'form-status ok';
        status.textContent = msg;
        sending = false;
        if (motion) gsap.fromTo(btnSubmit, { scale: 0.92 }, { scale: 1, duration: 0.8, ease: 'elastic.out(1,0.4)' });
      };
      if (!backend) { openWA(); done('✓ WhatsApp opened with your booking — just hit send!'); return; }
      var payload = {
        customer_name: $('#customer_name').value.trim(), car_model: $('#car_model').value.trim() || val('vehicle_type') || 'N/A',
        service: val('service'), service_detail: detail.value, preferred_date: dateInput.value, location: val('location'),
        phone: $('#phone').value.trim(), vehicle_type: val('vehicle_type'), time_slot: val('time_slot'),
        address: $('#address').value.trim(), email: $('#email').value.trim(), source: 'website-booking', submitted_at: new Date().toISOString()
      };
      var ctrl = window.AbortController ? new AbortController() : null;
      var to = setTimeout(function () { if (ctrl) ctrl.abort(); }, 8000);
      fetch(backend, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok || !j.ok) throw new Error(j.message || 'fail'); return j; }); })
        .then(function () { clearTimeout(to); done('✓ Booking sent — we will confirm on WhatsApp shortly.'); })
        .catch(function () { clearTimeout(to); openWA(); done('✓ Opened WhatsApp with your booking — just hit send!'); });
    });
    wz.show = show; wz.next = next;
    show(1);
  }

  /* 12. Quick-book from service cards ---------------------------------- */
  function quickBook(service) {
    if (!form) return;
    var radioVal = HOME_SUBS.indexOf(service) > -1 ? 'home-office-cleaning' : service;
    var r = form.querySelector('input[name="service"][value="' + radioVal + '"]');
    if (r) r.checked = true;
    $('#service_detail').value = radioVal === 'home-office-cleaning' ? service : '';
    $('#form-status').textContent = '';
    wz.show(1);
    wz.next();
    scrollToEl(innerWidth < 761 ? form : $('#book'), innerWidth < 761 ? -86 : 0);
  }
  on(document, 'click', function (e) {
    var b = e.target.closest('[data-book]');
    if (b) { e.preventDefault(); quickBook(b.getAttribute('data-book')); }
  });

  on(window, 'load', function () { if (ST) ST.refresh(); });
  if (document.fonts && ST) document.fonts.ready.then(function () { ST.refresh(); });
})();
