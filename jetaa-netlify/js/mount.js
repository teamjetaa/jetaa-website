/* Mounts every <canvas class="gl" data-shape="…"> on the page as a particle field.
   data-role names it for site.js (hero, close, page); data-view and data-opts are JSON. */
import { headShape, photoShape, globeShape, torusShape, waveShape, Field } from './particles.js';

const J = (window.JETAA = window.JETAA || { fields: {} });
const cache = {};
const shapeFor = name => cache[name] || (cache[name] = (
  name === 'head' ? headShape('assets/head.json') :
  name === 'head-dense' ? headShape('assets/head.json', innerWidth < 960 ? 60000 : 150000) :
  name === 'founder' ? photoShape('assets/founder.webp') :
  name === 'globe' ? Promise.resolve(globeShape()) :
  name === 'torus' ? Promise.resolve(torusShape()) :
  Promise.resolve(waveShape())
));

for (const c of document.querySelectorAll('canvas.gl[data-shape]')) {
  try {
    const shape = await shapeFor(c.dataset.shape);
    const view = c.dataset.view ? JSON.parse(c.dataset.view) : undefined;
    const opts = Object.assign({}, c.dataset.opts ? JSON.parse(c.dataset.opts) : {}, view ? { view } : {});
    const small = innerWidth < 960;
    if (small && c.dataset.viewSmall) opts.view = Object.assign({}, opts.view, JSON.parse(c.dataset.viewSmall));
    const f = new Field(c, shape, opts);
    const role = c.dataset.role;
    if (role) { J.fields[role] = f; J.fields[role + 'El'] = c.closest('section') || c; if (role === 'page') J.fields.pageBase = Object.assign({}, opts.view); }
  } catch (e) { console.warn('particles off:', e); c.classList.add('no-gl'); }
}
J.update && J.update();
