/* Home: "inside the brain". A pinned section: the head in side profile, the camera pushes
   through the skin, then each scroll step flies to one brain region = one AI service. */
import { headShape, brainShape, BRAIN_ANCHORS, Field } from './particles.js';

const sec = document.querySelector('.journey');
if (sec) start();

async function start() {
  const stage = sec.querySelector('.journey__stage');
  const small = innerWidth < 960;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));
  const ease = t => t * t * (3 - 2 * t);

  const ox = small ? 0 : 0.3, oy = small ? 0.4 : 0, dz = small ? 2.1 : 0;
  let head, brain;
  try {
    head = new Field(sec.querySelector('#j-head'), await headShape('/assets/head.json', small ? 40000 : 90000), {
      quant: 3, size: 0.0032, spin: 0.04, follow: 0.12, dust: -0.75, assemble: false,
      view: { yaw: 0.95, pitch: 0.02, dist: 3.1 + dz, x: ox, y: oy - 0.02, zoom: 1 },
    });
    brain = new Field(sec.querySelector('#j-brain'), brainShape(), {
      quant: 2, size: 0.0036, spin: 0.05, follow: 0.18, dust: -9, assemble: false, cull: 1,
      view: { yaw: -0.9, pitch: 0.3, dist: 1.6, x: ox, y: oy, zoom: 1 },
    });
    brain.fade = 0;
  } catch (e) { console.warn('journey off:', e); sec.classList.add('no-gl'); return; }

  // camera per stop: look along dir at the origin; the label sits on the region
  const look = (dir, d) => ({ yaw: Math.atan2(-dir[0], dir[2]), pitch: Math.atan2(dir[1], Math.hypot(dir[0], dir[2])), dist: d + dz });
  const OVER = look([1, 0.3, 0.18], 3.4);
  const STOPS = [null,
    look([0.55, 0.3, 1], 3.05), look([1, 0.04, 0.22], 3.2), look([0.35, 0.25, -1], 3.05),
    look([0.4, 1, -0.2], 3.1), look([1, -0.28, -0.1], 2.7), look([0.4, -0.45, -1], 3.0)];
  const A0 = 0.2, BAND = 0.115, END = A0 + BAND * 6; // stops 1..6 between A0 and END

  const steps = [...sec.querySelectorAll('.jstep')];
  const rail = sec.querySelector('.jrail'), railBtns = [...rail.querySelectorAll('button')];
  const label = sec.querySelector('.jlabel'), labelText = label.querySelector('span');
  const names = railBtns.map(b => b.dataset.label);
  let lastYaw = brain.view.yaw, active = 0, step = -1, p = 0;

  const unwrap = y => y + Math.PI * 2 * Math.round((lastYaw - y) / (Math.PI * 2));
  const scrollLen = () => sec.offsetHeight - innerHeight;
  railBtns.forEach((b, i) => b.addEventListener('click', () => {
    const top = sec.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + (A0 + BAND * (i + 0.45)) * scrollLen(), behavior: reduce ? 'auto' : 'smooth' });
  }));

  const update = () => {
    const r = sec.getBoundingClientRect();
    p = clamp(-r.top / scrollLen());
    // 1. head: side profile, then the dive through the skin
    const k = ease(seg(p, 0.06, 0.17));
    head.set({ yaw: 0.95 - k * 0.6, dist: 3.1 + dz - (2.95 + dz) * Math.pow(k, 1.25), y: oy - 0.02 + k * 0.05 });
    head.fade = 1 - seg(p, 0.12, 0.165);
    // 2. brain: fades in as we pass the skin, then tours the regions
    brain.fade = seg(p, 0.125, 0.18);
    active = p >= A0 && p < END ? Math.min(6, Math.floor((p - A0) / BAND) + 1) : 0;
    let v = active ? STOPS[active] : p < A0 ? { ...OVER, dist: OVER.dist - (1 - ease(seg(p, 0.13, A0))) * 1.9 } : OVER;
    const yaw = unwrap(v.yaw); lastYaw = yaw;
    brain.set({ yaw, pitch: v.pitch, dist: v.dist });
    // 3. copy, rail and label
    const s = p < 0.075 ? 0 : active ? active : p >= END ? 7 : -1;
    if (s !== step) {
      step = s;
      steps.forEach(el => el.classList.toggle('is-on', Number(el.dataset.step) === s));
      railBtns.forEach((b, i) => b.toggleAttribute('aria-current', i + 1 === active));
      if (active) labelText.textContent = names[active - 1];
    }
    rail.classList.toggle('is-on', p > 0.17 && p < 0.97);
    stage.style.setProperty('--veil', String(1 - seg(p, 0.06, 0.1) * 0.6));
  };

  // region weights ease in and out every frame; the label follows its region on screen
  const tick = () => {
    for (let i = 1; i < 7; i++) {
      const t = step === 7 ? 0.45 : i === active ? 1 : 0;
      brain.weights[i] += (t - brain.weights[i]) * 0.08;
    }
    brain.focus += ((active ? 1 : 0) - brain.focus) * 0.08;
    const pt = active && brain.project(BRAIN_ANCHORS[active]);
    if (pt && brain.weights[active] > 0.5) {
      label.style.transform = `translate(${pt.x}px, ${pt.y}px)`;
      label.classList.add('is-on');
    } else label.classList.remove('is-on');
    requestAnimationFrame(tick);
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update(); requestAnimationFrame(tick);
}
