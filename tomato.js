// Помидор, который печатается слоями снизу вверх. На экране 36 слоёв, точный номер пишем текстом.
const LAYERS = 36, BOX = { x: 16, y: 40, w: 168, h: 150 };
const X = (v) => BOX.x + v * BOX.w, Y = (v) => BOX.y + v * BOX.h;
const P = (x, y) => `${X(x).toFixed(1)} ${Y(y).toFixed(1)}`;
const BODY = `M${P(.5, .07)}C${P(.72, -.06)} ${P(1, .08)} ${P(1, .48)}C${P(1, .8)} ${P(.82, 1)} ${P(.62, 1)}L${P(.38, 1)}C${P(.18, 1)} ${P(0, .8)} ${P(0, .48)}C${P(0, .08)} ${P(.28, -.06)} ${P(.5, .07)}Z`;
const L = (x, y) => `${(100 + x * BOX.w).toFixed(1)} ${(49 + y * BOX.w).toFixed(1)}`;
const LEAVES = `M${L(-.025, -.02)}L${L(-.01, -.15)}L${L(.05, -.14)}L${L(.03, -.02)}Q${L(.17, -.06)} ${L(.27, .05)}Q${L(.18, .07)} ${L(.11, .06)}Q${L(.15, .12)} ${L(.13, .2)}Q${L(.05, .16)} ${L(0, .08)}Q${L(-.05, .16)} ${L(-.13, .2)}Q${L(-.15, .12)} ${L(-.11, .06)}Q${L(-.18, .07)} ${L(-.27, .05)}Q${L(-.17, -.06)} ${L(-.025, -.02)}Z`;

// Правый край силуэта на высоте y: по нему ездит сопло
const curve = (a, b, c, d, t) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
const edge = (y) => {
  const [xs, ys] = y < .48 ? [[.5, .72, 1, 1], [.07, -.06, .08, .48]] : [[1, 1, .82, .62], [.48, .8, 1, 1]];
  let best = .5, gap = Infinity;
  for (let t = 0; t <= 1; t += .02) {
    const d = Math.abs(curve(...ys, t) - y);
    if (d < gap) { gap = d; best = curve(...xs, t); }
  }
  return best;
};

let counter = 0;
/** nozzle: 'off' | 'still' | 'moving' */
export const tomato = (progress, nozzle = 'off') => {
  const id = `t${counter++}`, step = BOX.h / LAYERS;
  const done = progress <= 0 ? 0 : Math.max(1, Math.floor(progress * LAYERS));
  const top = Y(1) - done * step, ripe = progress >= 1;
  const lines = Array.from({ length: done }, (_, i) => `<path d="M${BOX.x} ${(Y(1) - (i + 1) * step + .6).toFixed(1)}h${BOX.w}"/>`).join('');
  const reach = (edge((top + step / 2 - BOX.y) / BOX.h) - .5) * BOX.w;
  const head = nozzle === 'off' || ripe ? '' : `<g transform="translate(100 ${top.toFixed(1)})"><g class="nozzle ${nozzle}" style="--reach:${reach.toFixed(1)}px">
    <path d="M-7.5-13.5h15L2 0h-4z" fill="#cc9940"/><rect x="-10.5" y="-31" width="21" height="19" rx="3" fill="currentColor" opacity=".8"/></g></g>`;
  return `<svg class="tomato" viewBox="0 0 200 200" aria-hidden="true"><clipPath id="${id}"><path d="${BODY}"/></clipPath>
    <rect y="190" width="200" height="6" rx="3" fill="currentColor" opacity=".25"/>
    <path d="${BODY}" class="ghost"/>
    <g clip-path="url(#${id})"><rect x="${BOX.x}" y="${top}" width="${BOX.w}" height="${done * step}" fill="var(--tomato)"/><g stroke="#fff" stroke-opacity=".22" stroke-width="1.2">${lines}</g></g>
    <path d="${LEAVES}" class="${ripe ? 'leaf' : 'leaf-ghost'}"/>${head}</svg>`;
};
