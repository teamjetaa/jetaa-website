/* Jetaa — shared page behaviour: nav, clock, dot-matrix words, home zoom scene, insights filter, contact form. */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  window.JETAA = window.JETAA || { fields: {} };

  /* clock (India time) */
  const clock = document.getElementById('clock');
  if (clock) {
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    const tick = () => { clock.textContent = fmt.format(new Date()); };
    tick(); setInterval(tick, 1000);
  }

  /* mobile menu */
  const btn = document.querySelector('.nav__menu'), menu = document.getElementById('mobile-menu');
  if (btn && menu) {
    const set = open => {
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      menu.hidden = !open; document.body.style.overflow = open ? 'hidden' : '';
    };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  }

  /* dot-matrix words */
  const pointer = { x: -9999, y: -9999 };
  addEventListener('pointermove', e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  class DotWord {
    constructor(c) { this.c = c; this.x = c.getContext('2d'); this.word = c.dataset.word; this.live = true; this.resize(); addEventListener('resize', () => this.resize()); new IntersectionObserver(([e]) => { this.live = e.isIntersecting; }).observe(c); }
    resize() {
      const r = this.c.getBoundingClientRect(); this.w = r.width; this.h = r.height;
      this.c.width = Math.round(r.width * DPR); this.c.height = Math.round(r.height * DPR); this.x.setTransform(DPR, 0, 0, DPR, 0, 0);
      const cell = Math.max(4, Math.round(this.h / 22)), cols = Math.floor(this.w / cell), rows = Math.floor(this.h / cell);
      const off = document.createElement('canvas'); off.width = cols; off.height = rows;
      const g = off.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let fs = rows * 1.08; g.font = `700 ${fs}px "Space Grotesk", sans-serif`;
      const fit = this.w < 600 ? 0.9 : 0.98, tw = g.measureText(this.word).width; if (tw > cols * fit) { fs *= (cols * fit) / tw; g.font = `700 ${fs}px "Space Grotesk", sans-serif`; }
      g.fillText(this.word, cols / 2, rows / 2 + fs * 0.05);
      const d = g.getImageData(0, 0, cols, rows).data; this.cells = []; this.cell = cell;
      const ox = (this.w - cols * cell) / 2, oy = (this.h - rows * cell) / 2;
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (d[(j * cols + i) * 4 + 3] > 110) this.cells.push([ox + i * cell, oy + j * cell, Math.random() * 6.28]);
    }
    draw(t) {
      if (!this.live) return;
      const { x, w, h, cell } = this; x.clearRect(0, 0, w, h);
      const r = this.c.getBoundingClientRect(), mx = pointer.x - r.left, my = pointer.y - r.top, s = cell * 0.8;
      for (const [cx, cy, ph] of this.cells) {
        const fl = reduce ? 0.5 : Math.sin(t * 0.0011 + ph) * 0.5 + 0.5;
        const dx = cx - mx, dy = cy - my, near = Math.max(0, 1 - Math.hypot(dx, dy) / 150);
        x.fillStyle = near > 0.02 ? `rgba(232,116,28,${0.5 + near * 0.5})` : `rgba(205,202,198,${0.42 + fl * 0.24})`;
        x.fillRect(cx, cy, s, s);
      }
    }
  }
  const words = [];
  const startWords = () => {
    document.querySelectorAll('canvas.dots').forEach(c => words.push(new DotWord(c)));
    const loop = t => { if (!document.hidden) words.forEach(w => w.draw(t)); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  };
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(startWords);

  /* scroll: home zoom scene and gentle turns for page heroes */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const scene = document.querySelector('.scene'), stage = document.querySelector('.scene__stage');
  let ticking = false;
  const update = () => {
    ticking = false;
    const F = window.JETAA.fields;
    if (scene && stage && !reduce) {
      const r = scene.getBoundingClientRect(), total = scene.offsetHeight - innerHeight, p = clamp(-r.top / total);
      const z = ease(seg(p, 0.12, 0.6)), small = innerWidth < 960, s = stage.style;
      s.setProperty('--it', z * innerHeight * (small ? 0.15 : 0.13) + 'px');
      s.setProperty('--il', z * (small ? 14 : innerWidth * 0.2) + 'px');
      s.setProperty('--fr', z * 28 + 'px');
      s.setProperty('--ho', String(1 - seg(p, 0.03, 0.2)));
      s.setProperty('--hy', -seg(p, 0.03, 0.2) * 30 + 'px');
      s.setProperty('--wo', String(1 - seg(p, 0.15, 0.4)));
      const c = ease(seg(p, 0.5, 0.68)); s.setProperty('--co', String(c)); s.setProperty('--cy', (1 - c) * 16 + 'px');
      const f = ease(seg(p, 0.55, 0.85)); s.setProperty('--fo', String(f)); s.setProperty('--fx', String(1 - f));
      const hero = stage.querySelector('.hero'); if (hero) hero.style.visibility = p > 0.22 ? 'hidden' : '';
      if (F.hero) F.hero.set({ yaw: -0.15 + p * 0.9, dist: (small ? 5.4 : 4.0) + z * (small ? 0.9 : 1.3), x: (small ? 0 : 0.16) * (1 - z), y: (small ? -0.04 : -0.16) - z * (small ? 0.42 : 0.26), pitch: -0.04 + z * 0.04 });
    }
    if (F.close && F.closeEl) {
      const r = F.closeEl.getBoundingClientRect(), p = clamp(1 - (r.top + r.height / 2) / (innerHeight + r.height / 2));
      F.close.set({ yaw: 0.75 + p * 0.5, dist: 3.2 - p * 0.5 });
    }
    if (F.page && F.pageEl) {
      const r = F.pageEl.getBoundingClientRect(), p = clamp(-r.top / r.height);
      F.page.set({ yaw: (F.pageBase?.yaw || 0) + p * 0.8, y: (F.pageBase?.y || 0) + p * 0.25 });
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  window.JETAA.update = update;

  /* insights filter */
  const filters = document.querySelector('.filters');
  if (filters) {
    const apply = cat => {
      if (!filters.querySelector(`[data-cat="${cat}"]`)) cat = 'all';
      filters.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cat === cat)));
      document.querySelectorAll('.posts .post').forEach(p => { p.closest('li').hidden = cat !== 'all' && p.dataset.cat !== cat; });
    };
    apply(new URLSearchParams(location.search).get('topic') || 'all');
    filters.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const cat = b.dataset.cat; apply(cat);
      const u = new URL(location.href); cat === 'all' ? u.searchParams.delete('topic') : u.searchParams.set('topic', cat);
      history.replaceState(null, '', u);
    });
  }

  /* contact form: opens the visitor's email app with the message filled in */
  const form = document.getElementById('contact-form');
  if (form) {
    const svc = new URLSearchParams(location.search).get('service');
    if (svc) { const o = [...form.service.options].find(o => o.value === svc); if (o) form.service.value = svc; }
    const msg = form.message, count = document.getElementById('msg-count');
    msg.addEventListener('input', () => { count.textContent = `${msg.value.length} / 500`; });
    form.addEventListener('submit', e => {
      e.preventDefault();
      let ok = true;
      const fail = (el, text) => { const err = document.getElementById(el.id + '-err'); err.textContent = text; el.setAttribute('aria-invalid', text ? 'true' : 'false'); if (text && ok) el.focus(); if (text) ok = false; };
      fail(form.name, form.name.value.trim() ? '' : 'Please enter your name.');
      fail(form.email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.value.trim()) ? '' : 'Please enter a valid email address.');
      fail(form.message, form.message.value.trim().length >= 10 ? '' : 'Please tell us a little about the project (10 characters or more).');
      if (!ok) return;
      const body = `Name: ${form.name.value}\nEmail: ${form.email.value}\nCompany: ${form.company.value || '-'}\nService: ${form.service.value || '-'}\n\n${form.message.value}`;
      location.href = `mailto:team.jetaa@gmail.com?subject=${encodeURIComponent('Project enquiry from ' + form.name.value)}&body=${encodeURIComponent(body)}`;
      document.getElementById('form-status').textContent = 'Your email app should now open with the message ready to send.';
    });
  }
})();
