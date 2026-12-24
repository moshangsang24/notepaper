// 画纸引擎：page(设置) 得到一页的图层，toSVG 用来预览，makePDF 用来导出。
// 两者用的是同一份坐标（毫米，左上角为原点），所以看到的就是导出的。
const SIZES = {
  A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148],
  'B4 国际': [250, 353], 'B5 国际': [176, 250], 'B4 日本': [257, 364], 'B5 日本': [182, 257],
  '16 开': [184, 260], Letter: [215.9, 279.4],
  'iPad 11 寸': [160.5, 229.8], 'iPad 13 寸': [197, 262.9], '安卓平板 16:10': [148.1, 237], '墨水屏 10.3 寸': [157.8, 210.4],
};
const DEFAULTS = {
  type: 'grid', size: 'A4', w: 210, h: 297, land: 0, gap: 5, margin: 0, line: '#5b7fa6', paper: '#ffffff', ink: 55, lw: .2, pages: 1, num: 0,
  major: 0, dot: .5, head: 0, rule: 0, cue: 60, top: 25, sum: 50, fill: 'lines', label: 1, iso: 'lines', staff: 2, sgap: 12, cell: 15, zi: 'tian', pinyin: 0, from: 6, to: 22,
};
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { a = hex(a); b = hex(b); return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const r3 = v => Math.round(v * 1000) / 1000;

class Sheet {
  constructor(o) {
    let [w, h] = o.size === 'custom' ? [o.w, o.h] : SIZES[o.size];
    if (o.land ? w < h : w > h) [w, h] = [h, w];
    Object.assign(this, { w, h, o, layers: [] });
    this.soft = mix(o.paper, o.line, o.ink / 100); this.hard = mix(o.paper, o.line, Math.min(1, o.ink / 100 + .35));
  }
  layer(kind, color, width = 0, dash = 0) {
    let l = this.layers.find(l => l.kind === kind && l.color === color && l.width === width && l.dash === dash);
    if (!l) this.layers.push(l = { kind, color, width, dash, ops: [] });
    return l.ops;
  }
  line(x1, y1, x2, y2, bold = 0, dash = 0) { this.layer('stroke', bold ? this.hard : this.soft, r3(this.o.lw * (bold ? 1.7 : 1)), dash).push('M', x1, y1, 'L', x2, y2); }
  box(x, y, w, h, bold = 0) { this.layer('stroke', bold ? this.hard : this.soft, r3(this.o.lw * (bold ? 1.7 : 1))).push('M', x, y, 'L', x + w, y, 'L', x + w, y + h, 'L', x, y + h, 'Z'); }
  dot(x, y, d) {
    const r = d / 2, k = r * .5523;
    this.layer('fill', this.hard).push('M', x + r, y, 'C', x + r, y + k, x + k, y + r, x, y + r, 'C', x - k, y + r, x - r, y + k, x - r, y, 'C', x - r, y - k, x - k, y - r, x, y - r, 'C', x + k, y - r, x + r, y - k, x + r, y, 'Z');
  }
  text(s, x, y, size, align = 0) {
    const k = size / 1000, ops = this.layer('fill', this.hard); x -= [...s].reduce((a, c) => a + GLYPHS[c][0], 0) * k * align;
    for (const c of s) { let i = 0; for (const v of GLYPHS[c][1]) typeof v === 'string' ? ops.push(v) : ops.push(i++ % 2 ? y - v * k : x + v * k); x += GLYPHS[c][0] * k; }
  }
}

// 从 a 到 b 每隔 s 一个位置。留白为 0 时线会画到纸边，两侧多出的部分对称
const steps = (a, b, s) => { const n = Math.floor((b - a) / s + 1e-6), o = a + (b - a - n * s) / 2; return Array.from({ length: n + 1 }, (_, i) => o + i * s); };
const from = (a, b, s) => Array.from({ length: Math.max(0, Math.floor((b - a) / s + 1e-6)) }, (_, i) => a + (i + 1) * s);

// 在一块区域里从左上角开始铺底纹
function pave(p, kind, x, y, w, h, s) {
  if (kind === 'dots') { const e = s * .4, X = steps(x + e, x + w - e, s), Y = steps(y + e, y + h - e, s); return Y.forEach(v => X.forEach(u => p.dot(u, v, p.o.dot))); }
  const xs = from(x, x + w - s * .3, s), ys = from(y, y + h - s * .3, s); // 离边太近的那条不画
  if (kind === 'lines' || kind === 'grid') ys.forEach(v => p.line(x, v, x + w, v));
  if (kind === 'grid') xs.forEach(v => p.line(v, y, v, y + h));
}
function lattice(p, x, y, w, h, s, major) {
  const xs = steps(x, x + w, s), ys = steps(y, y + h, s), bleed = !p.o.margin && !p.o.head;
  const [l, r, t, b] = bleed ? [x, x + w, y, y + h] : [xs[0], xs.at(-1), ys[0], ys.at(-1)];
  const big = i => major && i % major === 0;
  for (const m of [false, true]) {
    xs.forEach((v, i) => !!big(i) === m && p.line(v, t, v, b, m)); ys.forEach((v, i) => !!big(i) === m && p.line(l, v, r, v, m));
  }
}

const TYPES = {
  grid: ['方格', ['gap', 'major'], (p, x, y, w, h) => lattice(p, x, y, w, h, p.o.gap, p.o.major)],
  dots: ['点阵', ['gap', 'dot'], (p, x, y, w, h) => { const xs = steps(x, x + w, p.o.gap), ys = steps(y, y + h, p.o.gap), e = p.o.dot; ys.forEach(v => xs.forEach(u => u > e && v > e && u < p.w - e && v < p.h - e && p.dot(u, v, e))); }],
  lines: ['横线', ['gap', 'rule'], (p, x, y, w, h) => { from(y, y + h - (p.o.margin ? 0 : 1), p.o.gap).forEach(v => p.line(x, v, x + w, v)); if (p.o.rule) p.line(x + 25, y, x + 25, y + h, 1); }],
  cornell: ['康奈尔', ['fill', 'gap', 'cue', 'top', 'sum', 'label'], (p, x, y, w, h) => {
    const { top, gap, fill, label } = p.o, cue = Math.min(p.o.cue, w * .6), sum = Math.min(p.o.sum, h * .5), y1 = y + top, y2 = y + h - sum, x1 = x + cue;
    if (fill !== 'blank') { pave(p, fill, x1, y1, x + w - x1, y2 - y1, gap); pave(p, fill, x, y2, w, sum, gap); }
    if (top) p.line(x, y1, x + w, y1, 1);
    p.line(x1, y1, x1, y2, 1); if (sum) p.line(x, y2, x + w, y2, 1); if (p.o.margin) p.box(x, y, w, h, 1);
    if (label) { const a = 4; if (top >= 9) { p.text('主题', x + a, y + 7, 3.6); p.text('日期', x + w - 42, y + 7, 3.6); } p.text('线索', x + a, y1 + 6, 3.6); if (fill === 'blank') p.text('笔记', x1 + a, y1 + 6, 3.6); if (sum >= 9) p.text('总结', x + a, y2 + Math.min(6, Math.max(4.6, gap - 1.2)), 3.6); }
  }],
  graph: ['坐标纸', [], (p, x, y, w, h) => {
    const X = steps(x, x + w, 10), Y = steps(y, y + h, 10), [l, r, t, b] = [X[0], X.at(-1), Y[0], Y.at(-1)], lw = p.o.lw, soft = p.soft;
    for (const [s, k, col] of [[1, .45, mix(p.o.paper, soft, .55)], [5, .9, soft], [10, 1.5, p.hard]]) {
      const ops = p.layer('stroke', col, r3(lw * k)), skip = v => s < 10 && v % (s * (s === 1 ? 5 : 2)) === 0;
      for (let i = 0; i * s <= r - l + 1e-6; i++) if (!skip(i * s)) ops.push('M', l + i * s, t, 'L', l + i * s, b);
      for (let i = 0; i * s <= b - t + 1e-6; i++) if (!skip(i * s)) ops.push('M', l, t + i * s, 'L', r, t + i * s);
    }
  }],
  iso: ['等距', ['gap', 'iso'], (p, x, y, w, h) => {
    const s = p.o.gap, dx = s * Math.sqrt(3) / 2, xs = steps(x, x + w, dx), n = Math.floor(h / s), t = y + (h - n * s) / 2, b = t + n * s, l = xs[0], r = xs.at(-1);
    if (p.o.iso === 'dots') return xs.forEach((u, i) => { for (let v = t + (i % 2) * s / 2; v <= b + 1e-6; v += s) if (u > .3 && v > .3 && u < p.w - .3 && v < p.h - .3) p.dot(u, v, p.o.dot); });
    xs.forEach(u => p.line(u, t, u, b));
    const k = 1 / Math.sqrt(3), W = r - l;
    for (let c = t - Math.ceil(W * k / s) * s; c <= b + 1e-6; c += s) { // y = c + k(x-l)，裁到边框内；另一方向镜像
      const u0 = Math.max(0, (t - c) / k), u1 = Math.min(W, (b - c) / k); if (u1 - u0 < 1e-6) continue;
      p.line(l + u0, c + k * u0, l + u1, c + k * u1);
    }
    for (let c = t; c <= b + Math.ceil(W * k / s) * s + 1e-6; c += s) { const u0 = Math.max(0, (c - b) / k), u1 = Math.min(W, (c - t) / k); if (u1 - u0 < 1e-6) continue; p.line(l + u0, c - k * u0, l + u1, c - k * u1); }
  }],
  hex: ['蜂窝', ['gap'], (p, x, y, w, h) => { // gap 是两条对边的距离
    const s = p.o.gap, a = s / Math.sqrt(3), cols = Math.floor(w / s - .5), rows = Math.floor((h - a / 2) / (1.5 * a)); if (cols < 1 || rows < 1) return;
    const X = x + (w - (cols + .5) * s) / 2 + s / 2, Y = y + (h - rows * 1.5 * a - a / 2) / 2 + a, done = new Set(), ops = p.layer('stroke', p.soft, p.o.lw);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const cx = X + i * s + (j % 2) * s / 2, cy = Y + j * 1.5 * a, v = Array.from({ length: 6 }, (_, k) => [r3(cx + a * Math.sin(k * Math.PI / 3)), r3(cy - a * Math.cos(k * Math.PI / 3))]);
      v.forEach((q, k) => { const z = v[(k + 1) % 6], key = [Math.round((q[0] + z[0]) * 10), Math.round((q[1] + z[1]) * 10)].join(); if (!done.has(key)) { done.add(key); ops.push('M', ...q, 'L', ...z); } });
    }
  }],
  music: ['五线谱', ['staff', 'sgap'], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 12, s = p.o.staff, H = 4 * s, n = Math.floor((h - 2 * m + p.o.sgap) / (H + p.o.sgap)), t = y + (h - n * H - (n - 1) * p.o.sgap) / 2;
    for (let i = 0; i < n; i++) { const v = t + i * (H + p.o.sgap); for (let k = 0; k < 5; k++) p.line(x + m, v + k * s, x + w - m, v + k * s); p.line(x + m, v, x + m, v + H); p.line(x + w - m, v, x + w - m, v + H); }
  }],
  english: ['四线三格', ['staff', 'sgap'], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 12, s = p.o.staff, H = 3 * s, n = Math.floor((h - 2 * m + p.o.sgap) / (H + p.o.sgap)), t = y + (h - n * H - (n - 1) * p.o.sgap) / 2;
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const v = t + i * (H + p.o.sgap) + k * s; p.line(x + m, v, x + w - m, v, k === 2); }
  }],
  hanzi: ['练字格', ['cell', 'zi', 'pinyin'], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 10, c = p.o.cell, py = p.o.pinyin ? r3(c * .45) : 0, g = p.o.pinyin ? 2 : 0, row = c + py + g, nx = Math.floor((w - 2 * m) / c), ny = Math.floor((h - 2 * m + g) / row), X = x + (w - nx * c) / 2, Y = y + (h - ny * row + g) / 2, d = [r3(c * .06), r3(c * .045)].join(' ');
    for (let j = 0; j < ny; j++) {
      const t = Y + j * row, v = t + py; if (py) for (let k = 0; k < 4; k++) if (k < 3) p.line(X, t + k * py / 3, X + nx * c, t + k * py / 3);
      p.line(X, v, X + nx * c, v, 1); p.line(X, v + c, X + nx * c, v + c, 1);
      for (let i = 0; i <= nx; i++) p.line(X + i * c, v, X + i * c, v + c, 1);
      for (let i = 0; i < nx; i++) {
        const u = X + i * c;
        if (p.o.zi === 'tian' || p.o.zi === 'mi') { p.line(u + c / 2, v, u + c / 2, v + c, 0, d); p.line(u, v + c / 2, u + c, v + c / 2, 0, d); }
        if (p.o.zi === 'mi') { p.line(u, v, u + c, v + c, 0, d); p.line(u + c, v, u, v + c, 0, d); }
        if (p.o.zi === 'hui') p.box(u + c * .22, v + c * .16, c * .56, c * .68);
      }
    }
  }],
  day: ['日计划', ['gap', 'from', 'to'], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 10; x += m; y += m; w -= 2 * m; h -= 2 * m; const n = Math.max(1, p.o.to - p.o.from + 1), W = w * .5, t = y + 14, s = (h - 14) / n, u = x + W + 6, R = w - W - 6, H = h - 14;
    p.text('日期', x, y + 6, 4.4); p.line(x + 11, y + 7, x + W, y + 7); p.text('时间', x, t - 2, 3.4);
    for (let i = 0; i <= n; i++) { p.line(x, t + i * s, x + W, t + i * s); if (i < n) { p.text(`${p.o.from + i}:00`, x + 10.5, t + i * s + Math.min(4.6, s * .62), Math.min(3.2, s * .5), 1); if (s > 9) p.line(x + 13, t + (i + .5) * s, x + W, t + (i + .5) * s, 0, '.8 1.2'); } } p.line(x + 13, t, x + 13, t + n * s, 1);
    const sec = (l, a, b, f) => { p.text(l, u, a - 2, 3.4); p.line(u, a, u + R, a, 1); f(a, b); }, check = (a, b) => from(a, b, 8).forEach(v => { p.box(u, v - 5.6, 3.8, 3.8, 1); p.line(u + 6, v, u + R, v); });
    sec('今日重点', t, t + H * .2, check); sec('待办', t + H * .2 + 9, t + H * .62, check); sec('笔记', t + H * .62 + 9, t + H, (a, b) => pave(p, 'dots', u, a, R, b - a + .6, p.o.gap));
  }],
  week: ['周计划', ['fill', 'gap'], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 10, g = 4; x += m; y += m; w -= 2 * m; h -= 2 * m; const wide = w > h, nx = wide ? 4 : 2, ny = 8 / nx, W = (w - g * (nx - 1)) / nx, H = (h - g * (ny - 1)) / ny;
    [...'一二三四五六日'].map(d => '周' + d).concat('备注').forEach((t, i) => { const u = x + i % nx * (W + g), v = y + Math.floor(i / nx) * (H + g); if (p.o.fill !== 'blank') pave(p, p.o.fill, u, v + 8, W, H - 8, p.o.gap); p.box(u, v, W, H, 1); p.line(u, v + 8, u + W, v + 8, 1); p.text(t, u + 3, v + 5.6, 4); });
  }],
  month: ['月计划', [], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 10; x += m; y += m; w -= 2 * m; h -= 2 * m; const W = w / 7, t = y + 22, H = (h - 22) / 6;
    p.line(x, y + 10, x + 22, y + 10); p.text('年', x + 23, y + 9.4, 5); p.line(x + 30, y + 10, x + 44, y + 10); p.text('月', x + 45, y + 9.4, 5);
    [...'一二三四五六日'].forEach((d, i) => p.text('周' + d, x + (i + .5) * W, t - 2.4, 3.8, .5));
    for (let i = 0; i <= 7; i++) p.line(x + i * W, t, x + i * W, t + 6 * H); for (let j = 0; j <= 6; j++) p.line(x, t + j * H, x + w, t + j * H, !j);
  }],
  todo: ['待办清单', ['gap'], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 12; x += m; y += m; w -= 2 * m; h -= 2 * m; const s = Math.max(6, p.o.gap), b = Math.min(4.6, s * .56);
    p.text('待办清单', x, y + 6, 5.4); p.text('日期', x + w - 36, y + 6, 3.6); p.line(x, y + 11, x + w, y + 11, 1);
    from(y + 11, y + h, s).forEach(v => { p.box(x + .4, v - s / 2 - b / 2, b, b, 1); p.line(x + b + 3.4, v - (s - b) / 2, x + w, v - (s - b) / 2); });
  }],
  quad: ['四象限', ['fill', 'gap'], (p, x, y, w, h) => {
    const m = p.o.margin ? 0 : 10, g = 5; x += m; y += m; w -= 2 * m; h -= 2 * m; const W = (w - g) / 2, H = (h - g) / 2;
    ['重要且紧急', '重要不紧急', '紧急不重要', '其他'].forEach((t, i) => { const u = x + i % 2 * (W + g), v = y + (i >> 1) * (H + g); if (p.o.fill !== 'blank') pave(p, p.o.fill, u, v + 10, W, H - 10, p.o.gap); p.box(u, v, W, H, 1); p.line(u, v + 10, u + W, v + 10, 1); p.text(t, u + 4, v + 6.6, 4.4); });
  }],
  blank: ['空白', [], () => {}],
};
const HEADED = ['grid', 'dots', 'lines', 'graph', 'iso', 'hex', 'music', 'english', 'hanzi', 'blank']; // 可以加标题栏的类型

function page(o) {
  const p = new Sheet(o), m = Math.min(o.margin, p.w / 3, p.h / 3); let x = m, y = m, w = p.w - 2 * m, h = p.h - 2 * m;
  if (o.head && HEADED.includes(o.type)) {
    const a = m ? 0 : 10, t = y + (m ? 0 : 4);
    p.text('主题', x + a, t + 9, 4); p.line(x + a + 10, t + 10, x + w - a - 48, t + 10); p.text('日期', x + w - a - 44, t + 9, 4); p.line(x + w - a - 34, t + 10, x + w - a, t + 10); y += 20; h -= 20;
  }
  if (o.num) h -= m ? 0 : 10;
  TYPES[o.type][2](p, x, y, w, h); return p;
}
// 页码单独画，因为每页不一样
function number(p, n) { const q = new Sheet(p.o); q.text(String(n), p.w / 2, p.h - (p.o.margin >= 8 ? p.o.margin / 2 - 1.2 : 3.6), 3.4, .5); return q.layers; }

const nums = ops => ops.map(v => typeof v === 'string' ? v : r3(v)).join(' ');
function toSVG(p, extra = [], attrs = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${p.w} ${p.h}" ${attrs}><rect width="100%" height="100%" fill="${p.o.paper}"/>` +
    [...p.layers, ...extra].map(l => l.kind === 'fill' ? `<path fill="${l.color}" d="${nums(l.ops)}"/>` : `<path fill="none" stroke="${l.color}" stroke-width="${l.width}"${l.dash ? ` stroke-dasharray="${l.dash}"` : ''} d="${nums(l.ops)}"/>`).join('') + '</svg>';
}

/* ---------- PDF ---------- */
const N = { M: 2, L: 2, C: 6, Z: 0 }, OP = { M: 'm', L: 'l', C: 'c', Z: 'h' };
const rgb = c => hex(c).map(v => r3(v / 255)).join(' ');
function ops2pdf(ops) { const out = []; for (let i = 0; i < ops.length;) { const c = ops[i]; for (let k = 1; k <= N[c]; k++) out.push(r3(ops[i + k])); out.push(OP[c]); i += N[c] + 1; } return out.join(' '); }
const K = 72 / 25.4;
const layers2pdf = (p, layers, bg) => [`q ${K.toFixed(6)} 0 0 ${(-K).toFixed(6)} 0 ${(p.h * K).toFixed(4)} cm`, bg && p.o.paper !== '#ffffff' ? `${rgb(p.o.paper)} rg 0 0 ${p.w} ${p.h} re f` : '',
  ...layers.map(l => l.kind === 'fill' ? `${rgb(l.color)} rg ${ops2pdf(l.ops)} f` : `${rgb(l.color)} RG ${l.width} w [${l.dash || ''}] 0 d ${ops2pdf(l.ops)} S`), 'Q'].filter(Boolean).join('\n');

// sections: [{o: 设置, name: 书签名}]。同一种背景的所有页共用一份内容，几百页也只有几十 KB
async function makePDF(sections, title) {
  const enc = new TextEncoder(), objs = [null], add = b => objs.push(b) - 1, utf16 = s => '<FEFF' + [...s].flatMap(c => c.length > 1 ? [c.charCodeAt(0), c.charCodeAt(1)] : [c.charCodeAt(0)]).map(v => v.toString(16).padStart(4, '0')).join('').toUpperCase() + '>';
  const stream = async s => {
    let data = enc.encode(s), f = '';
    if (window.CompressionStream) { data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); f = '/Filter/FlateDecode'; }
    return add([enc.encode(`<<${f}/Length ${data.length}>>stream\n`), data, enc.encode('\nendstream')]);
  };
  const cat = add(''), tree = add(''), kids = [], marks = []; let n = 0;
  for (const { o, name } of sections) {
    const p = page(o), body = await stream(layers2pdf(p, p.layers, true)), box = `[0 0 ${r3(p.w * K)} ${r3(p.h * K)}]`;
    for (let i = 0; i < o.pages; i++) {
      n++; const c = o.num ? `[${body} 0 R ${await stream(layers2pdf(p, number(p, n)))} 0 R]` : `${body} 0 R`;
      const id = add(`<</Type/Page/Parent ${tree} 0 R/MediaBox${box}/Resources<<>>/Contents ${c}>>`); kids.push(id); if (!i) marks.push([name, id]);
    }
  }
  objs[tree] = `<</Type/Pages/Count ${n}/Kids[${kids.map(k => k + ' 0 R').join(' ')}]>>`; let outline = '';
  if (marks.length > 1) {
    const root = add(''), first = objs.length;
    marks.forEach(([t, id], i) => add(`<</Title${utf16(t)}/Parent ${root} 0 R/Dest[${id} 0 R/Fit]${i ? `/Prev ${first + i - 1} 0 R` : ''}${i < marks.length - 1 ? `/Next ${first + i + 1} 0 R` : ''}>>`));
    objs[root] = `<</Type/Outlines/First ${first} 0 R/Last ${first + marks.length - 1} 0 R/Count ${marks.length}>>`; outline = `/Outlines ${root} 0 R`;
  }
  objs[cat] = `<</Type/Catalog/Pages ${tree} 0 R${outline}>>`; const info = add(`<</Title${utf16(title)}>>`);
  const parts = [], pos = []; let at = 0; const put = b => { b = typeof b === 'string' ? enc.encode(b) : b; parts.push(b); at += b.length; };
  put('%PDF-1.4\n'); put(new Uint8Array([37, 226, 227, 207, 211, 10]));
  objs.forEach((b, i) => { if (!i) return; pos[i] = at; put(`${i} 0 obj\n`); (Array.isArray(b) ? b : [b]).forEach(put); put('\nendobj\n'); });
  const x = at; put(`xref\n0 ${objs.length}\n0000000000 65535 f \n` + pos.slice(1).map(v => String(v).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${objs.length}/Root ${cat} 0 R/Info ${info} 0 R>>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
