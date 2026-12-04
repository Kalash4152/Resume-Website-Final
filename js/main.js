/* Kalash Bheda — portfolio interactions
   Progressive enhancement only: the site is fully usable with JS disabled. */
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  // Signal JS is active so CSS can defer its own animations
  document.body.classList.add('js-enhanced');

  /* Native scroll — Lenis removed to keep trackpad/mousewheel responsive */
  if (typeof ScrollTrigger !== 'undefined') {
    ScrollTrigger.normalizeScroll(false);
  }

  /* ---------- Scroll detection — throttle heavy effects during scroll ---------- */
  var scrollTimer;
  window.addEventListener('scroll', function () {
    document.body.classList.add('is-scrolling');
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () {
      document.body.classList.remove('is-scrolling');
    }, 150);
  }, { passive: true });

  /* ---------- Cursor Spotlight ---------- */
  if (!reduceMotion) {
    window.addEventListener('mousemove', function (e) {
      document.documentElement.style.setProperty('--spotlight-x', e.clientX + 'px');
      document.documentElement.style.setProperty('--spotlight-y', e.clientY + 'px');
    }, { passive: true });
  }

  /* ---------- Word Split Utility ---------- */
  function splitWords(el) {
    if (!el || el.children.length > 0) return null;
    var words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map(function (w) {
      return '<span class="word-wrap"><span class="word-inner">' + w + '</span></span>';
    }).join(' ');
    return el.querySelectorAll('.word-inner');
  }

  /* ---------- Text Scramble Utility ---------- */
  class TextScramble {
    constructor(el) {
      this.el = el;
      this.chars = '!<>-_\\\\/[]{}—=+*^?#________';
      this.update = this.update.bind(this);
      this.frameRequest = null;
    }
    setText(newText) {
      var oldText = this.el.innerText;
      var length = Math.max(oldText.length, newText.length);
      var _this = this;
      var promise = new Promise(function(resolve) { _this.resolve = resolve; });
      this.queue = [];
      for (var i = 0; i < length; i++) {
        var from = oldText[i] || '';
        var to = newText[i] || '';
        var start = Math.floor(Math.random() * 20);
        var end = start + Math.floor(Math.random() * 20);
        this.queue.push({ from: from, to: to, start: start, end: end });
      }
      cancelAnimationFrame(this.frameRequest);
      this.frame = 0;
      this.update();
      return promise;
    }
    update() {
      var output = '';
      var complete = 0;
      for (var i = 0, n = this.queue.length; i < n; i++) {
        var q = this.queue[i];
        if (this.frame >= q.end) {
          complete++;
          output += q.to;
        } else if (this.frame >= q.start) {
          if (!q.char || Math.random() < 0.28) {
            q.char = this.randomChar();
          }
          output += '<span class="dud" style="opacity:0.5">' + q.char + '</span>';
        } else {
          output += q.from;
        }
      }
      this.el.innerHTML = output;
      if (complete === this.queue.length) {
        this.resolve();
      } else {
        this.frameRequest = requestAnimationFrame(this.update);
        this.frame++;
      }
    }
    randomChar() {
      return this.chars[Math.floor(Math.random() * this.chars.length)];
    }
  }

  /* ---------- Magnetic Buttons ---------- */
  if (!reduceMotion && finePointer) {
    document.querySelectorAll('.btn').forEach(function (magnet) {
      magnet.addEventListener('mousemove', function (e) {
        var pos = magnet.getBoundingClientRect();
        var x = (e.clientX - pos.left - pos.width / 2) * 0.25;
        var y = (e.clientY - pos.top  - pos.height / 2) * 0.4;
        magnet.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
      });
      magnet.addEventListener('mouseleave', function () {
        magnet.style.transition = 'transform 0.45s cubic-bezier(0.25,0.46,0.45,0.94)';
        magnet.style.transform  = '';
        setTimeout(function () { magnet.style.transition = ''; }, 450);
      });
      magnet.addEventListener('mouseenter', function () { magnet.style.transition = 'none'; });
    });
  }

  /* ---------- Mobile Navigation ---------- */
  var toggle = document.querySelector('.nav-toggle');
  var menu   = document.getElementById('nav-menu');
  if (toggle && menu) {
    toggle.addEventListener('click', function () {
      var open = menu.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    menu.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') {
        menu.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('open')) {
        menu.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus();
      }
    });
  }

  /* ---------- Scroll Progress ---------- */
  if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined' && !reduceMotion) {
    gsap.to('.scroll-progress-bar', {
      width: '100%', ease: 'none',
      scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 0.05 }
    });
  }

  /* ================================================================
     SCROLL ANIMATIONS
  ================================================================ */
  if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined' && !reduceMotion) {

    /* -- All H2 Headings: word-by-word with blur -------------------------------- */
    document.querySelectorAll('h2').forEach(function (heading) {
      var words = splitWords(heading);
      if (words && words.length) {
        gsap.set(words, { y: '80%', opacity: 0, filter: 'blur(6px)' });
        gsap.to(words, {
          y: '0%', opacity: 1, filter: 'blur(0px)',
          duration: 0.7, stagger: 0.05, ease: 'power3.out',
          scrollTrigger: { trigger: heading, start: 'top 90%', toggleActions: 'play none none none' }
        });
      }
    });

    /* -- Section eyebrows: scramble decode --------------------------------- */
    document.querySelectorAll('.section-head .eyebrow').forEach(function (el) {
      var originalText = el.innerText;
      el.innerText = '';
      var fx = new TextScramble(el);
      
      ScrollTrigger.create({
        trigger: el,
        start: 'top 92%',
        once: true,
        onEnter: function () {
          fx.setText(originalText);
        }
      });
    });

    /* -- Section paragraphs --------------------------------- */
    document.querySelectorAll('.section-head p').forEach(function (el) {
      gsap.fromTo(el,
        { y: 20, opacity: 0, filter: 'blur(4px)' },
        { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.55, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none none' }
        }
      );
    });

    /* -- General .reveal (articles, about, etc. excluding specifically handled) -- */
    document.querySelectorAll('.reveal').forEach(function (el) {
      if (el.classList.contains('section-head') || el.classList.contains('card') || el.classList.contains('flagship') || el.classList.contains('xp') || el.classList.contains('skills-acc') || el.classList.contains('site-footer')) {
        gsap.set(el, { opacity: 1, y: 0 }); // handled separately
        return;
      }
      el.style.transition = 'none';
      var siblings = el.parentElement
        ? Array.prototype.filter.call(el.parentElement.children, function (c) {
            return c.classList && c.classList.contains('reveal');
          }) : [el];
      var idx = siblings.indexOf(el);

      gsap.fromTo(el,
        { y: 36, opacity: 0, filter: 'blur(3px)' },
        { y: 0, opacity: 1, filter: 'blur(0px)',
          duration: 0.6, delay: idx * 0.08, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 88%', toggleActions: 'play none none none' },
          onComplete: function () { gsap.set(el, { clearProps: 'filter,transition' }); }
        }
      );
    });

    /* -- Project Cards (Card Cascade) ---------------------------------- */
    document.querySelectorAll('.card.reveal, .flagship.reveal').forEach(function (card) {
      card.style.transition = 'none';
      var siblings = Array.prototype.filter.call(card.parentElement.children, function(c) { 
        return c.classList.contains('card') || c.classList.contains('flagship'); 
      });
      var idx = siblings.indexOf(card);
      var tl = gsap.timeline({
        scrollTrigger: { trigger: card, start: 'top 88%', toggleActions: 'play none none none' },
        delay: idx * 0.08
      });
      tl.fromTo(card, { y: 36, opacity: 0, filter: 'blur(3px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.5, ease: 'power2.out' });
      var img = card.querySelector('.flagship-visual, .card-image');
      if (img) tl.fromTo(img, { opacity: 0 }, { opacity: 1, duration: 0.4 }, '-=0.2');
      var title = card.querySelector('h3, h4');
      if (title) tl.fromTo(title, { y: 15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4, ease: 'power2.out' }, '-=0.2');
      var tags = card.querySelectorAll('.tag');
      if (tags.length) tl.fromTo(tags, { scale: 0.8, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25, stagger: 0.04, ease: 'back.out(1.4)' }, '-=0.2');
      var btns = card.querySelectorAll('.btn, .card-links, .result');
      if (btns.length) tl.fromTo(btns, { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3 }, '-=0.1');
    });

    /* -- Skills Headings ----------------------------------------------- */
    var skillsAcc = document.querySelector('.skills-acc.reveal');
    if (skillsAcc) {
      var doms = skillsAcc.querySelectorAll('.skill-dom-head');
      if (doms.length) {
        var stl = gsap.timeline({ scrollTrigger: { trigger: skillsAcc, start: 'top 90%', toggleActions: 'play none none none' } });
        doms.forEach(function(domHead, i) {
          stl.fromTo(domHead.querySelector('.idx'), { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3 }, i * 0.1);
          stl.fromTo(domHead.querySelector('.dom-title'), { y: 15, opacity: 0 }, { y: 0, opacity: 1, duration: 0.4 }, i * 0.1 + 0.1);
          stl.fromTo(domHead.querySelector('.dom-sum'), { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3 }, i * 0.1 + 0.2);
          stl.fromTo(domHead.querySelector('.dom-chev'), { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: 'back.out(1.5)' }, i * 0.1 + 0.3);
        });
      }
    }

    /* -- Timeline: node → card → title → description → tags ----------- */
    document.querySelectorAll('.xp').forEach(function (entry) {
      var tl = gsap.timeline({
        scrollTrigger: { trigger: entry, start: 'top 86%', toggleActions: 'play none none none' }
      });
      tl.fromTo(entry,
          { x: -28, opacity: 0 },
          { x: 0, opacity: 1, duration: 0.5, ease: 'power3.out' }
        )
        .fromTo(entry.querySelector('h3') || {},
          { y: 15, opacity: 0, filter: 'blur(4px)' },
          { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.4, ease: 'power2.out' }, '-=0.2'
        )
        .fromTo(entry.querySelector('.role') || {},
          { y: 10, opacity: 0, filter: 'blur(3px)' },
          { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.35, ease: 'power2.out' }, '-=0.25'
        )
        .fromTo(entry.querySelector('p') || {},
          { y: 8, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.35, ease: 'power2.out' }, '-=0.15'
        );
      var tags = entry.querySelectorAll('.tag');
      if (tags.length) {
        tl.fromTo(tags,
          { scale: 0.82, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.28, stagger: 0.04, ease: 'back.out(1.4)' }, '-=0.1'
        );
      }
    });

    /* -- Flagship pipeline diagram: the signal chain builds itself, then a
       single pulse traverses antenna → covariance → MVDR → beamformer →
       clean GPS. One pass, once — it explains the architecture, then gets
       out of the way. -------------------------------------------------- */
    (function () {
      var fig = document.querySelector('.flagship-diagram');
      if (!fig) return;
      var nodes = fig.querySelectorAll('.fd-node');
      var lines = fig.querySelectorAll('.fd-line');
      var pulse = fig.querySelector('.fd-pulse');
      var captions = fig.querySelectorAll('.fd-caption');
      if (!nodes.length) return;

      gsap.set(nodes, { opacity: 0, y: 8 });
      gsap.set(lines, { scaleX: 0, opacity: 0, transformOrigin: 'left center' });
      gsap.set(captions, { opacity: 0 });

      var tl = gsap.timeline({
        scrollTrigger: { trigger: fig, start: 'top 82%', once: true },
        defaults: { ease: 'power2.out' }
      });
      tl.to(nodes[0], { opacity: 1, y: 0, duration: 0.4 });
      for (var fi = 0; fi < lines.length; fi++) {
        tl.to(lines[fi], { scaleX: 1, opacity: 1, duration: 0.22, ease: 'power1.inOut' }, '-=0.12')
          .to(nodes[fi + 1], { opacity: 1, y: 0, duration: 0.4 }, '-=0.08');
      }
      tl.to(captions, { opacity: 1, duration: 0.4, stagger: 0.1 }, '-=0.2');
      if (pulse) {
        tl.set(pulse, { attr: { cx: 132 } })
          .to(pulse, { opacity: 0.95, duration: 0.12 })
          .to(pulse, { attr: { cx: 630 }, duration: 1.5, ease: 'power1.inOut' }, '<')
          .to(pulse, { opacity: 0, duration: 0.25 }, '-=0.2');
      }
    }());

    /* -- Count-up for [data-count] elements ----------------------------
       (.metric-num excluded: the metrics strip has its own suffix-aware
       handler; two tweens writing one element is a race) */
    document.querySelectorAll('[data-count]:not(.metric-num)').forEach(function (el) {
      var target  = parseFloat(el.getAttribute('data-count'));
      var isFloat = String(el.getAttribute('data-count')).indexOf('.') !== -1;
      var obj     = { val: 0 };
      gsap.to(obj, {
        val: target, duration: 1.4, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 90%', toggleActions: 'play none none none' },
        onUpdate: function () {
          el.textContent = isFloat ? obj.val.toFixed(1) : Math.round(obj.val).toString();
        }
      });
    });

    /* -- Footer stagger ------------------------------------------------ */
    var footerItems = document.querySelectorAll('.footer-inner > *');
    if (footerItems.length) {
      gsap.fromTo(footerItems,
        { y: 18, opacity: 0, filter: 'blur(3px)' },
        { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.5, stagger: 0.1, ease: 'power2.out',
          scrollTrigger: { trigger: '.site-footer', start: 'top 95%', toggleActions: 'play none none none' }
        }
      );
    }

  } else {
    // Fallback: IntersectionObserver
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
      document.querySelectorAll('.reveal').forEach(function (el) { io.observe(el); });
    } else {
      document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('visible'); });
    }
  }

  /* ---------- Signal-trace section transitions ---------- */
  if ('IntersectionObserver' in window) {
    var traceObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('trace-in');
          traceObs.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -25% 0px' });
    document.querySelectorAll('.section').forEach(function (s) { traceObs.observe(s); });
  } else {
    document.querySelectorAll('.section').forEach(function (s) { s.classList.add('trace-in'); });
  }

  /* ---------- Pause idle CSS animations when off-screen ---------- */
  if ('IntersectionObserver' in window) {
    var idleObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        entry.target.style.animationPlayState = entry.isIntersecting ? 'running' : 'paused';
      });
    }, { rootMargin: '120px' });
    document.querySelectorAll('.aurora, .grid-blueprint').forEach(function (el) {
      idleObserver.observe(el);
    });
  }

  /* ---------- Scroll Spy ---------- */
  var navAnchors = Array.prototype.slice.call(
    document.querySelectorAll('.nav-links a[href^="#"], .cs-toc a[href^="#"]')
  );
  if (navAnchors.length && 'IntersectionObserver' in window) {
    var map = {}, sections = [];
    navAnchors.forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      var sec = document.getElementById(id);
      if (sec) { map[id] = a; sections.push(sec); }
    });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          navAnchors.forEach(function (a) { a.classList.remove('active'); });
          if (map[entry.target.id]) map[entry.target.id].classList.add('active');
        }
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    sections.forEach(function (s) { spy.observe(s); });
  }

  /* ---------- 3D Tilt on flagship cards ---------- */
  var tiltTargets = document.querySelectorAll('[data-tilt]');
  if (!reduceMotion && finePointer && tiltTargets.length) {
    tiltTargets.forEach(function (card) {
      var raf = null;
      card.addEventListener('mousemove', function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          var r  = card.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width  - 0.5;
          var py = (e.clientY - r.top)  / r.height - 0.5;
          card.style.transform =
            'perspective(1200px) rotateX(' + (-py * 2.2).toFixed(2) + 'deg) rotateY(' + (px * 2.2).toFixed(2) + 'deg)';
          raf = null;
        });
      });
      card.addEventListener('mouseleave', function () { card.style.transform = ''; });
    });
  }

  /* ---------- Card Spotlight ---------- */
  if (!reduceMotion && finePointer) {
    document.querySelectorAll('.card, .flagship').forEach(function (card) {
      card.addEventListener('mousemove', function (e) {
        var rect = card.getBoundingClientRect();
        card.style.setProperty('--mouse-x', (e.clientX - rect.left) + 'px');
        card.style.setProperty('--mouse-y', (e.clientY - rect.top)  + 'px');
      });
    });
  }

  /* ================================================================
     NEW PREMIUM FEATURES
  ================================================================ */

  /* ---------- 1. Skills Accordion — engineering domains ---------- */
  (function () {
    var heads = document.querySelectorAll('.skill-dom-head');
    if (!heads.length) return;

    function setOpen(btn, open) {
      var panel = document.getElementById(btn.getAttribute('aria-controls'));
      if (!panel) return;
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) {
        panel.hidden = false;
        // measure, then animate max-height for a smooth reveal
        panel.style.maxHeight = panel.scrollHeight + 'px';
        panel.classList.add('open');
      } else {
        panel.style.maxHeight = '0px';
        panel.classList.remove('open');
        panel.addEventListener('transitionend', function onEnd() {
          if (!panel.classList.contains('open')) panel.hidden = true;
          panel.removeEventListener('transitionend', onEnd);
        });
        if (reduceMotion) panel.hidden = true;
      }
    }

    heads.forEach(function (btn) {
      var panel = document.getElementById(btn.getAttribute('aria-controls'));
      if (panel) { panel.style.maxHeight = '0px'; }
      btn.addEventListener('click', function () {
        var isOpen = btn.getAttribute('aria-expanded') === 'true';
        // close others so one domain holds attention at a time
        heads.forEach(function (other) {
          if (other !== btn && other.getAttribute('aria-expanded') === 'true') setOpen(other, false);
        });
        setOpen(btn, !isOpen);
      });
    });

    // keep open panel sized correctly on resize
    window.addEventListener('resize', function () {
      document.querySelectorAll('.skill-dom-panel.open').forEach(function (panel) {
        panel.style.maxHeight = panel.scrollHeight + 'px';
      });
    });

    // First domain opens by default: a skimming recruiter sees real content
    // without having to interact.
    setOpen(heads[0], true);
  }());

  /* ---------- 2. Smart Navigation — hide on scroll down, show on scroll up ---------- */
  (function () {
    var nav = document.querySelector('.site-nav');
    if (!nav) return;
    var lastY = 0, ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var y = window.scrollY;
        if (y > 80) {
          nav.classList.toggle('nav-hidden', y > lastY);
          nav.classList.add('nav-scrolled');
        } else {
          nav.classList.remove('nav-hidden', 'nav-scrolled');
        }
        lastY = y;
        ticking = false;
      });
    }, { passive: true });
  }());

  /* ---------- 4. Command Palette (Ctrl+K / Cmd+K) ---------- */
  (function () {
    var palette  = document.getElementById('cmd-palette');
    var input    = document.getElementById('cmd-input');
    var results  = document.getElementById('cmd-results');
    var backdrop = palette ? palette.querySelector('.cmd-backdrop') : null;
    if (!palette || !input || !results) return;

    var isSubpage = window.location.pathname.includes('/projects/');
    var basePath = isSubpage ? '../index.html' : '';
    var assetPath = isSubpage ? '../' : '';

    var items = [
      { label: 'About',            hint: 'section', icon: '01', href: basePath + '#about' },
      { label: 'Projects',         hint: 'section', icon: '02', href: basePath + '#work' },
      { label: 'Research',         hint: 'section', icon: '03', href: basePath + '#research' },
      { label: 'Experience',       hint: 'section', icon: '04', href: basePath + '#experience' },
      { label: 'Skills',           hint: 'section', icon: '05', href: basePath + '#skills' },
      { label: 'Education',        hint: 'section', icon: '06', href: basePath + '#education' },
      { label: 'Contact',          hint: 'section', icon: '07', href: basePath + '#contact' },
      { label: 'Download Resume', hint: 'PDF',     icon: 'CV', href: assetPath + 'assets/Kalash-Bheda-Resume.pdf', blank: true },
      { label: 'GitHub',          hint: 'external',icon: 'GH', href: 'https://github.com/Kalash4152', blank: true },
      { label: 'LinkedIn',        hint: 'external',icon: 'LI', href: 'https://www.linkedin.com/in/kalash-bheda/', blank: true },
    ];

    var active = -1;
    var typeInterval = null;

    function open() {
      palette.removeAttribute('hidden');
      input.value = '';
      active = -1;
      render('');
      setTimeout(function () { input.focus(); }, 30);
      
      var placeholderText = "Search sections, projects, or type 'resume'...";
      input.setAttribute('placeholder', '');
      var i = 0;
      clearInterval(typeInterval);
      typeInterval = setInterval(function() {
        if (i < placeholderText.length) {
          input.setAttribute('placeholder', input.getAttribute('placeholder') + placeholderText.charAt(i));
          i++;
        } else {
          clearInterval(typeInterval);
        }
      }, 25);
    }
    function close() {
      palette.setAttribute('hidden', '');
      active = -1;
    }
    function render(q) {
      q = q.toLowerCase();
      var filtered = q
        ? items.filter(function (it) { return it.label.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q); })
        : items;
      results.innerHTML = filtered.map(function (it, i) {
        return '<li role="option" data-href="' + it.href + '" data-blank="' + (it.blank || '') + '">' +
          '<span class="cmd-item-icon">' + it.icon + '</span>' +
          '<span class="cmd-item-label">' + it.label + '</span>' +
          '<span class="cmd-item-hint">' + it.hint + '</span></li>';
      }).join('');
      active = -1;
    }
    function pick(li) {
      var href  = li.getAttribute('data-href');
      var blank = li.getAttribute('data-blank');
      close();
      if (blank) { window.open(href, '_blank', 'noopener'); return; }
      var target = document.querySelector(href);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function setActive(idx) {
      var lis = results.querySelectorAll('li');
      if (!lis.length) return;
      active = (idx + lis.length) % lis.length;
      lis.forEach(function (li, i) { li.classList.toggle('cmd-active', i === active); });
      lis[active].scrollIntoView({ block: 'nearest' });
    }

    input.addEventListener('input', function () { render(input.value); });
    results.addEventListener('click', function (e) {
      var li = e.target.closest('li');
      if (li) pick(li);
    });
    if (backdrop) backdrop.addEventListener('click', close);

    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') { e.preventDefault(); palette.hasAttribute('hidden') ? open() : close(); return; }
      if (palette.hasAttribute('hidden')) return;
      if (e.key === 'Escape')    { close(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); return; }
      if (e.key === 'ArrowUp')   { e.preventDefault(); setActive(active - 1); return; }
      if (e.key === 'Enter') {
        var lis = results.querySelectorAll('li');
        if (active >= 0 && lis[active]) pick(lis[active]);
      }
    });
  }());

  /* ---------- 5. Metrics Strip count-up with suffix ---------- */
  (function () {
    if (reduceMotion || typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') return;
    document.querySelectorAll('.metric-num[data-count]').forEach(function (el) {
      var target  = parseFloat(el.getAttribute('data-count'));
      var suffix  = el.getAttribute('data-suffix') || '';
      var isFloat = String(el.getAttribute('data-count')).indexOf('.') !== -1;
      var obj     = { val: 0 };
      gsap.to(obj, {
        val: target, duration: 1.6, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 92%', toggleActions: 'play none none none' },
        onUpdate: function () {
          el.textContent = (isFloat ? obj.val.toFixed(1) : Math.round(obj.val)) + suffix;
        }
      });
    });
  }());

  /* ---------- 6. Timeline scroll-fill + node illumination ---------- */
  (function () {
    var xpList = document.querySelector('.xp-list');
    if (!xpList) return;
    // Insert fill element
    var fill = document.createElement('div');
    fill.className = 'timeline-fill';
    xpList.insertBefore(fill, xpList.firstChild);

    if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined' && !reduceMotion) {
      gsap.to(fill, {
        height: '100%',
        ease: 'none',
        scrollTrigger: {
          trigger: xpList,
          start: 'top 80%',
          end: 'bottom 60%',
          scrub: 0.5
        }
      });
    }
    // Illuminate nodes
    if ('IntersectionObserver' in window) {
      var nodeObs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          entry.target.classList.toggle('xp-in-view', entry.isIntersecting);
        });
      }, { rootMargin: '-10% 0px -50% 0px' });
      xpList.querySelectorAll('.xp').forEach(function (xp) { nodeObs.observe(xp); });
    }
  }());

  /* ---------- 7. Section aurora lighting shifts ---------- */
  (function () {
    if (reduceMotion || typeof ScrollTrigger === 'undefined') return;
    var shifts = [
      { id: 'about',      x: '15%',  y: '-5%'  },
      { id: 'work',       x: '20%',  y: '-10%' },
      { id: 'experience', x: '-10%', y: '5%'   },
      { id: 'skills',     x: '50%',  y: '-15%' },
      { id: 'education',  x: '10%',  y: '20%'  },
      { id: 'contact',    x: '60%',  y: '30%'  },
    ];
    var a1 = document.querySelector('.aurora-1');
    if (!a1) return;
    shifts.forEach(function (s) {
      var sec = document.getElementById(s.id);
      if (!sec) return;
      ScrollTrigger.create({
        trigger: sec,
        start: 'top 60%',
        end: 'bottom 40%',
        onEnter: function () {
          a1.style.transition = 'left 1.5s ease, top 1.5s ease';
          a1.style.left = s.x;
          a1.style.top  = s.y;
        }
      });
    });
  }());

  /* ---------- 8. Text Scramble Animation on Brand ---------- */
  // Removed as per request to reserve scramble for engineering moments

  /* ---------- Code Block Copy functionality ---------- */
  document.querySelectorAll('.copy-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var wrapper = btn.closest('.code-block-wrapper');
      var code = wrapper ? wrapper.querySelector('code') : null;
      if (code) {
        navigator.clipboard.writeText(code.innerText).then(function() {
          var origText = btn.innerHTML;
          btn.innerHTML = 'Copied!';
          setTimeout(function() { btn.innerHTML = origText; }, 2000);
        });
      }
    });
  });

})();
