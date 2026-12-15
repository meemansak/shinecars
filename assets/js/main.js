/* ============================================================================
   ShineCars — assets/js/main.js
   All page behaviour except the 3D hero (see scene3d.js).
     0. Setup + helpers          8. Process: pinned horizontal journey
     1. Preloader                9. Before / after slider
     2. Custom cursor           10. Reviews 3D carousel
     3. Nav, menu, progress     11. Booking wizard (WhatsApp / backend)
     4. Motion: Lenis + GSAP    12. Quick-book from service cards
     5. Text reveals, counters  13. Mobile quickbar
     6. Hero configurator       14. Magnetic buttons
     7. Services tabs + 3D tilt
   Libraries (local): GSAP 3.13 + ScrollTrigger, Lenis 1.3. Everything
   degrades gracefully: without them content is simply shown, never hidden.
   ========================================================================== */
(function () {
  'use strict';

  /* 0. Setup ------------------------------------------------------------ */
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var WA_NUMBER = '919811924347';
  var root = document.documentElement;
  root.classList.add('js');
  function $(s, c) { return (c || document).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); }
  function on(el, ev, fn, o) { if (el) el.addEventListener(ev, fn, o || false); }
  function clamp(v, a, b) { return Math.min(Math.max(v, a), b); }

  var gsap = window.gsap, ST = window.ScrollTrigger;
  var hasGsap = !!(gsap && ST);
  var motion = hasGsap && !reduceMotion;
  if (hasGsap) gsap.registerPlugin(ST);
  if (motion) root.classList.add('motion');

  var lenis = null;
  if (window.Lenis && !reduceMotion) {
    lenis = new window.Lenis({ duration: 1.15, smoothWheel: true, wheelMultiplier: 0.95 });
    if (hasGsap) {
      lenis.on('scroll', ST.update);
      gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      gsap.ticker.lagSmoothing(0);
    } else {
      (function raf(t) { lenis.raf(t); requestAnimationFrame(raf); })(0);
    }
  }
  function scrollToEl(el, offset) {
    if (!el) return;
    if (lenis) lenis.scrollTo(el, { offset: offset || -70, duration: 1.3 });
    else el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  /* 1. Preloader -------------------------------------------------------- */
  var loader = $('#loader'), loaderBar = $('#loaderBar'), loaderNum = $('#loaderNum');
  var ready = false;
  document.body.classList.add('is-loading');
  var pct = 0;
  var tick = setInterval(function () {
    pct = Math.min(pct + Math.random() * 14, ready ? 100 : 88);
    if (loaderBar) loaderBar.style.width = pct + '%';
    if (loaderNum) loaderNum.textContent = Math.round(pct);
    if (pct >= 100) { clearInterval(tick); setTimeout(finishLoad, 180); }
  }, 70);
  function markReady() { ready = true; }
  if (document.readyState === 'complete') markReady(); else on(window, 'load', markReady);
  setTimeout(markReady, 1400);
  setTimeout(finishLoad, 3200);
  var loaded = false;
  function finishLoad() {
    if (loaded) return;
    loaded = true;
    if (loader) loader.classList.add('done');
    document.body.classList.remove('is-loading');
    introHero();
    if (hasGsap) ST.refresh();
  }

  /* 2. Custom cursor ---------------------------------------------------- */
  var cursor = $('#cursor'), dot = $('#cursorDot'), cLabel = $('#cursorLabel');
  if (canHover && cursor && !reduceMotion) {
    var mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my;
    on(window, 'pointermove', function (e) {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = 'translate(' + mx + 'px,' + my + 'px)';
      document.body.classList.add('has-cursor');
    }, { passive: true });
    on(document, 'mouseleave', function () { document.body.classList.remove('has-cursor'); });
    on(window, 'pointerdown', function () { cursor.classList.add('is-down'); });
    on(window, 'pointerup', function () { cursor.classList.remove('is-down'); });
    (function follow() {
      cx += (mx - cx) * 0.18; cy += (my - cy) * 0.18;
      cursor.style.transform = 'translate(' + cx + 'px,' + cy + 'px)' + (cursor.classList.contains('is-down') ? ' scale(.85)' : '');
      requestAnimationFrame(follow);
    })();
    on(document, 'pointerover', function (e) {
      var lab = e.target.closest('[data-cursor]');
      var hov = e.target.closest('a,button,label,input,select,.card3d');
      if (lab && !hov) {
        cLabel.textContent = lab.getAttribute('data-cursor');
        cursor.classList.add('is-label'); cursor.classList.remove('is-hover');
      } else if (hov) {
        cursor.classList.add('is-hover'); cursor.classList.remove('is-label');
      } else {
        cursor.classList.remove('is-hover', 'is-label');
      }
    });
  }

  /* 3. Nav, menu, scroll progress -------------------------------------- */
  var nav = $('#nav'), burger = $('#burger'), links = $('#navLinks'), bar = $('#scrollBar');
  var lastY = 0;
  function onScroll() {
    var y = window.scrollY;
    nav.classList.toggle('is-solid', y > 30);
    var menuOpen = links.classList.contains('open');
    nav.classList.toggle('is-hidden', !menuOpen && y > 500 && y > lastY + 2);
    if (y < lastY - 2) nav.classList.remove('is-hidden');
    lastY = y;
    var max = document.documentElement.scrollHeight - innerHeight;
    if (bar) bar.style.transform = 'scaleX(' + (max > 0 ? y / max : 0) + ')';
  }
  on(window, 'scroll', onScroll, { passive: true });
  onScroll();
  on(burger, 'click', function () {
    var open = links.classList.toggle('open');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  $$('a[href^="#"]').forEach(function (a) {
    on(a, 'click', function (e) {
      var id = a.getAttribute('href');
      if (id.length < 2) return;
      var t = $(id);
      if (!t) return;
      e.preventDefault();
      links.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
      scrollToEl(t, id === '#home' ? 0 : -70);
    });
  });
  /* Scrollspy */
  var spyLinks = $$('nav.links a');
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) {
        if (!en.isIntersecting) return;
        spyLinks.forEach(function (l) { l.classList.toggle('active', l.getAttribute('href') === '#' + en.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    spyLinks.forEach(function (l) { var s = $(l.getAttribute('href')); if (s) spy.observe(s); });
  }

  /* 4/5. Text reveals, hero intro, counters ---------------------------- */
  /* Split headings into words (keeps <em> styling). */
  function splitWords(el) {
    var nodes = Array.prototype.slice.call(el.childNodes);
    nodes.forEach(function (n) {
      if (n.nodeType === 3) {
        var frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
          var s = document.createElement('span'); s.className = 'rw'; s.textContent = part; frag.appendChild(s);
        });
        el.replaceChild(frag, n);
      } else if (n.nodeType === 1) {
        splitWords(n);
      }
    });
  }
  $$('.reveal-words').forEach(splitWords);

  function introHero() {
    if (!motion) return;
    var tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.from('.hero-title .split', { yPercent: 115, rotate: 4, duration: 1.4, stagger: 0.12 })
      .from('.hero .eyebrow', { y: 20, opacity: 0, duration: 1 }, 0.2)
      .from('.hero .lede', { y: 30, opacity: 0, duration: 1.1 }, 0.45)
      .from('.hero-ctas .btn', { y: 30, opacity: 0, duration: 1, stagger: 0.1 }, 0.6)
      .from('.configurator', { y: 50, opacity: 0, rotateX: -20, transformPerspective: 800, duration: 1.3 }, 0.7)
      .from('.hero-foot > *', { y: 24, opacity: 0, duration: 0.9, stagger: 0.07 }, 0.9);
  }

  if (motion) {
    $$('.reveal-words').forEach(function (h) {
      gsap.to(h.querySelectorAll('.rw'), {
        opacity: 1, y: 0, yPercent: 0, rotateX: 0, duration: 1.1, ease: 'expo.out', stagger: 0.06,
        scrollTrigger: { trigger: h, start: 'top 85%' }
      });
    });
    $$('.reveal').forEach(function (el) {
      gsap.to(el, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
    });
    /* Service cards fly in with a 3D flip, staggered. */
    gsap.from('.svc-grid[data-panel="car"] .card3d', {
      y: 80, rotateX: -25, opacity: 0, duration: 1.2, ease: 'expo.out', stagger: 0.1, transformPerspective: 1200,
      scrollTrigger: { trigger: '.svc-grid', start: 'top 85%' }
    });
    /* Kafe image stack parallax. */
    gsap.to('.cafe-stack .c2', { yPercent: -18, rotate: -3, ease: 'none', scrollTrigger: { trigger: '.cafe', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.to('.cafe-stack .c1', { yPercent: 6, ease: 'none', scrollTrigger: { trigger: '.cafe', start: 'top bottom', end: 'bottom top', scrub: true } });
    /* Before/after box tilts up into view. */
    gsap.from('.ba', { rotateX: 24, scale: 0.9, transformPerspective: 1400, ease: 'none', scrollTrigger: { trigger: '.ba', start: 'top bottom', end: 'top 30%', scrub: true } });
    /* Wizard rises in. */
    gsap.from('.wizard', { y: 80, opacity: 0, rotateX: -12, transformPerspective: 1400, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: '.wizard', start: 'top 85%' } });
    /* Footer big word. */
    gsap.from('.foot-big', { yPercent: 40, opacity: 0, ease: 'none', scrollTrigger: { trigger: 'footer.site', start: 'top bottom', end: 'top 40%', scrub: true } });
    /* Marquee skews with scroll velocity. */
    var mq = $('#mqTrack');
    ST.create({ onUpdate: function (self) {
      var v = clamp(self.getVelocity() / -300, -8, 8);
      gsap.to(mq, { skewX: v, duration: 0.4, overwrite: true });
    } });
  }

  /* Counters */
  function count(el) {
    var end = +el.getAttribute('data-count'), t0 = null, dur = 1600;
    if (reduceMotion) return;
    el.textContent = '0';
    function step(t) {
      if (!t0) t0 = t;
      var p = Math.min((t - t0) / dur, 1);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  if ('IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) { count(en.target); cio.unobserve(en.target); } });
    }, { threshold: 0.6 });
    $$('[data-count]').forEach(function (el) { cio.observe(el); });
  }

  /* Marquee: duplicate content for a seamless loop. */
  var mqT = $('#mqTrack');
  if (mqT) mqT.innerHTML += mqT.innerHTML;

  /* 6. Hero configurator ------------------------------------------------ */
  function radioGroup(sel, attr, evName) {
    $$(sel).forEach(function (b) {
      on(b, 'click', function () {
        $$(sel).forEach(function (x) { x.classList.remove('is-on'); x.setAttribute('aria-checked', 'false'); });
        b.classList.add('is-on'); b.setAttribute('aria-checked', 'true');
        var d = {}; d[attr] = b.getAttribute('data-' + attr);
        document.dispatchEvent(new CustomEvent(evName, { detail: d }));
      });
    });
  }
  radioGroup('.sw', 'color', 'shine:paint');
  radioGroup('.fin', 'finish', 'shine:finish');
  setTimeout(function () {
    var h = $('.hero');
    if (h && !h.classList.contains('has-3d')) h.classList.add('no-3d');
  }, 6000);

  /* 7. Services: tabs + 3D tilt ---------------------------------------- */
  var tabs = $$('.tab'), ink = $('.tab-ink');
  function moveInk(t) {
    if (!ink || !t) return;
    ink.style.width = t.offsetWidth + 'px';
    ink.style.transform = 'translateX(' + (t.offsetLeft - 5) + 'px)';
  }
  tabs.forEach(function (t) {
    on(t, 'click', function () {
      tabs.forEach(function (x) { x.classList.toggle('is-on', x === t); x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      moveInk(t);
      var name = t.getAttribute('data-tab');
      $$('[data-panel]').forEach(function (p) {
        var show = p.getAttribute('data-panel') === name;
        p.hidden = !show;
        if (show && motion) gsap.fromTo(p.children, { y: 40, opacity: 0, rotateX: -15 }, { y: 0, opacity: 1, rotateX: 0, duration: 0.9, ease: 'expo.out', stagger: 0.06 });
      });
      if (hasGsap) ST.refresh();
    });
  });
  moveInk($('.tab.is-on'));
  on(window, 'resize', function () { moveInk($('.tab.is-on')); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveInk($('.tab.is-on')); });

  if (canHover && !reduceMotion) {
    $$('.card3d').forEach(function (card) {
      var inner = $('.card3d-in', card);
      on(card, 'pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        inner.style.transition = 'transform .15s ease-out, border-color .4s, box-shadow .6s';
        inner.style.transform = 'rotateY(' + ((x - 0.5) * 14) + 'deg) rotateX(' + ((0.5 - y) * 12) + 'deg) translateZ(10px)';
        inner.style.setProperty('--gx', x * 100 + '%');
        inner.style.setProperty('--gy', y * 100 + '%');
      });
      on(card, 'pointerleave', function () {
        inner.style.transition = '';
        inner.style.transform = '';
      });
    });
  }

  /* 8. Process: pinned horizontal journey ------------------------------- */
  var pinWrap = $('.pin-wrap'), track = $('#pinTrack'), pBar = $('#pinProgress');
  if (pinWrap && track) {
    var steps = $$('.step', track);
    var travel = function () { return Math.max(track.scrollWidth - innerWidth + 40, 0); };
    var desktop = function () { return innerWidth > 760 && !reduceMotion; };
    var setH = function () { pinWrap.style.height = desktop() ? (innerHeight + travel() * 1.1) + 'px' : ''; };
    var update = function () {
      if (!desktop()) return;
      var rect = pinWrap.getBoundingClientRect();
      var total = pinWrap.offsetHeight - innerHeight;
      var p = clamp(-rect.top / (total || 1), 0, 1);
      track.style.transform = 'translate3d(' + (-p * travel()) + 'px,0,0)';
      if (pBar) pBar.style.width = p * 100 + '%';
      var mid = innerWidth / 2;
      steps.forEach(function (s) {
        var r = s.getBoundingClientRect();
        var d = clamp((r.left + r.width / 2 - mid) / innerWidth, -1, 1);
        s.style.transform = 'rotateY(' + (-d * 28) + 'deg) scale(' + (1 - Math.abs(d) * 0.12) + ')';
        s.style.opacity = 1 - Math.abs(d) * 0.45;
      });
    };
    setH();
    on(window, 'resize', function () { setH(); update(); if (hasGsap) ST.refresh(); });
    on(window, 'scroll', update, { passive: true });
    if (lenis) lenis.on('scroll', update);
    update();
  }

  /* 9. Before / after --------------------------------------------------- */
  var range = $('#baRange'), after = $('#baAfter'), handle = $('#baHandle');
  function setBA(v) {
    after.style.clipPath = 'inset(0 0 0 ' + v + '%)';
    handle.style.left = v + '%';
  }
  if (range) {
    on(range, 'input', function () { setBA(range.value); });
    setBA(range.value);
    /* Gentle auto-demo once when it scrolls into view. */
    if (motion) {
      ST.create({ trigger: '#baBox', start: 'top 60%', once: true, onEnter: function () {
        var o = { v: 50 };
        gsap.timeline().to(o, { v: 82, duration: 0.9, ease: 'power2.inOut', onUpdate: function () { setBA(o.v); range.value = o.v; } })
          .to(o, { v: 22, duration: 1.1, ease: 'power2.inOut', onUpdate: function () { setBA(o.v); range.value = o.v; } })
          .to(o, { v: 50, duration: 0.8, ease: 'power2.inOut', onUpdate: function () { setBA(o.v); range.value = o.v; } });
      } });
    }
  }

  /* 10. Reviews 3D carousel -------------------------------------------- */
  var ring = $('#ring'), carEl = $('#carousel');
  if (ring && carEl) {
    var cards = $$('.rev', ring), N = cards.length, step = 360 / N;
    var dotsBox = $('#revDots');
    var rot = 0, targetRot = 0, idx = 0, drag = false, sx = 0, startRot = 0, hover = false;
    cards.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', 'Review ' + (i + 1));
      on(b, 'click', function () { go(i); });
      dotsBox.appendChild(b);
    });
    var dots = $$('button', dotsBox);
    function go(i) {
      var diff = ((i - idx) % N + N) % N;
      if (diff > N / 2) diff -= N;
      idx = ((i % N) + N) % N;
      targetRot -= diff * step;
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === idx); });
    }
    go(0);
    on($('#revPrev'), 'click', function () { go(idx - 1); });
    on($('#revNext'), 'click', function () { go(idx + 1); });
    on(carEl, 'pointerenter', function () { hover = true; });
    on(carEl, 'pointerleave', function () { hover = false; });
    on(carEl, 'pointerdown', function (e) { drag = true; sx = e.clientX; startRot = targetRot; carEl.setPointerCapture(e.pointerId); });
    on(carEl, 'pointermove', function (e) { if (drag) targetRot = startRot + (e.clientX - sx) * 0.35; });
    function endDrag() {
      if (!drag) return;
      drag = false;
      var nearest = Math.round(-targetRot / step);
      targetRot = -nearest * step;
      idx = ((nearest % N) + N) % N;
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === idx); });
    }
    on(carEl, 'pointerup', endDrag);
    on(carEl, 'pointercancel', endDrag);
    if (!reduceMotion) setInterval(function () { if (!hover && !drag && !document.hidden) go(idx + 1); }, 5200);
    (function spin() {
      rot += (targetRot - rot) * (reduceMotion ? 1 : 0.08);
      var cur = -rot / step;
      var spread = Math.min(cards[0].offsetWidth * 0.72, innerWidth * 0.34);
      cards.forEach(function (c, i) {
        var off = i - cur;
        off = ((off % N) + N + N / 2) % N - N / 2;
        var ab = Math.abs(off);
        c.style.transform = 'translateX(' + (off * spread) + 'px) translateZ(' + (-ab * 220) + 'px) rotateY(' + (-off * 32) + 'deg)';
        c.style.opacity = clamp(1 - ab * 0.38, 0, 1);
        c.style.zIndex = 10 - Math.round(ab * 2);
        c.style.pointerEvents = ab < 0.5 ? 'auto' : 'none';
      });
      requestAnimationFrame(spin);
    })();
  }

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
        address: $('#address').value.trim(), source: 'website-booking', submitted_at: new Date().toISOString()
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
    scrollToEl($('#book'), -40);
  }
  $$('[data-book]').forEach(function (b) {
    on(b, 'click', function (e) { e.stopPropagation(); quickBook(b.getAttribute('data-book')); });
  });
  $$('.card3d, .mini').forEach(function (c) {
    on(c, 'click', function () { quickBook(c.getAttribute('data-service')); });
  });

  /* 13. Mobile quickbar -------------------------------------------------- */
  var qb = $('.quickbar'), heroEl = $('.hero'), bookEl = $('#book');
  if (qb) {
    var qbUpdate = function () {
      var past = window.scrollY > heroEl.offsetHeight * 0.6;
      var br = bookEl.getBoundingClientRect();
      var inBook = br.top < innerHeight * 0.8 && br.bottom > innerHeight * 0.2;
      qb.classList.toggle('show', past && !inBook);
    };
    on(window, 'scroll', qbUpdate, { passive: true });
    qbUpdate();
  }

  /* 14. Magnetic buttons ------------------------------------------------- */
  if (motion && canHover) {
    $$('.btn, .round, .sw').forEach(function (b) {
      var xTo = gsap.quickTo(b, 'x', { duration: 0.5, ease: 'power3' });
      var yTo = gsap.quickTo(b, 'y', { duration: 0.5, ease: 'power3' });
      on(b, 'pointermove', function (e) {
        var r = b.getBoundingClientRect();
        xTo((e.clientX - r.left - r.width / 2) * 0.25);
        yTo((e.clientY - r.top - r.height / 2) * 0.35);
      });
      on(b, 'pointerleave', function () { xTo(0); yTo(0); });
    });
  }
})();
