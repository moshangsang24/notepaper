const $ = s => document.querySelector(s), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 无痕模式下不保存 */ } } };

// 数字设置：名称、最小、最大、步长、单位、快捷值
const NUM = {
  gap: ['间距', 2, 30, .5, '毫米', [3, 4, 5, 7, 8, 10]], dot: ['点的大小', .2, 2, .1, '毫米'], cue: ['线索栏宽', 20, 120, 1, '毫米'], top: ['标题栏高', 0, 60, 1, '毫米'], sum: ['总结栏高', 0, 120, 1, '毫米'],
  staff: ['线间距', 1.5, 8, .5, '毫米'], sgap: ['每组间隔', 4, 40, 1, '毫米'], cell: ['格子大小', 8, 40, 1, '毫米', [10, 12, 15, 20]], from: ['开始时间', 0, 23, 1, '点'], to: ['结束时间', 0, 23, 1, '点'],
  margin: ['四周留白', 0, 40, 1, '毫米', [0, 5, 10, 15]], ink: ['深浅', 10, 100, 5, '%'], lw: ['线条粗细', .1, 1, .05, '毫米'], pages: ['页数', 1, 500, 1, '页', [1, 20, 50, 100]],
};
const PICK = {
  major: ['加粗线', { 0: '不加', 5: '每 5 格', 10: '每 10 格' }], rule: ['左侧竖线', { 0: '不加', 1: '加' }], fill: ['底纹', { lines: '横线', grid: '方格', dots: '点阵', blank: '空白' }], label: ['栏目文字', { 1: '显示', 0: '隐藏' }],
  iso: ['画法', { lines: '线', dots: '点' }], zi: ['格式', { tian: '田字', mi: '米字', hui: '回宫', fang: '方格' }], pinyin: ['拼音格', { 0: '不加', 1: '加' }], head: ['标题栏', { 0: '不加', 1: '主题和日期' }], num: ['页码', { 0: '不加', 1: '加' }],
};
const PAPERS = { '#ffffff': '白', '#fbf5e6': '米黄', '#eaf3ea': '浅绿', '#f1f3f6': '浅灰', '#fdeef0': '浅粉', '#22262b': '深灰', '#14203a': '藏青', '#000000': '黑' };
const INKS = { '#5b7fa6': '蓝', '#6b7280': '灰', '#4f8a6d': '绿', '#a8794a': '棕', '#d0647a': '粉', '#c0392b': '红', '#e9edf2': '白', '#e6c15a': '金' };

// 只接受合法的设置，链接被改坏也不会出错
function clean(raw) {
  const o = { ...DEFAULTS };
  for (const k in raw || {}) {
    const v = raw[k];
    if (NUM[k]) { const [, a, b] = NUM[k], n = Number(v); if (v !== '' && isFinite(n)) o[k] = Math.min(b, Math.max(a, r3(n))); }
    else if (k === 'w' || k === 'h') { const n = Number(v); if (n) o[k] = Math.min(1000, Math.max(40, n)); }
    else if (PICK[k]) { if (Object.hasOwn(PICK[k][1], v)) o[k] = isNaN(v) ? v : +v; }
    else if (k === 'type') { if (Object.hasOwn(TYPES, v)) o[k] = v; }
    else if (k === 'size') { if (v === 'custom' || Object.hasOwn(SIZES, v)) o[k] = v; }
    else if (k === 'line' || k === 'paper') { if (/^#[0-9a-f]{6}$/i.test(v)) o[k] = v.toLowerCase(); }
    else if (k === 'land') o[k] = +v ? 1 : 0;
  }
  if (o.pages !== Math.round(o.pages)) o.pages = Math.round(o.pages);
  o.from = Math.round(o.from); o.to = Math.max(o.from, Math.round(o.to));
  return o;
}
const code = o => new URLSearchParams(Object.entries(o).filter(([k, v]) => v !== DEFAULTS[k] && (o.size === 'custom' || k !== 'w' && k !== 'h'))).toString();
const read = () => location.hash.length > 1 ? clean(Object.fromEntries(new URLSearchParams(location.hash.slice(1)))) : null;
let S = read() || clean(store.get('paper')), book = (store.get('book') || []).map(clean), zoom = 'fit', cur;
const nameOf = o => { const u = TYPES[o.type][1], g = u.includes('gap') ? ` ${o.gap}mm` : u.includes('cell') ? ` ${o.cell}mm` : ''; return `${o.size === 'custom' ? `${o.w}x${o.h}mm` : o.size}${o.land ? ' 横版' : ''} ${TYPES[o.type][0]}${g}`; };

/* ---------- 控件 ---------- */
const sync = []; // 每个控件登记一个刷新函数
function set(k, v) {
  const was = S; S = clean({ ...S, [k]: v });
  if (k === 'from' && S.to < S.from) S.to = S.from;
  if (k === 'type' && was.type !== S.type) { // 换类型时给出合适的初始值
    if (S.type === 'english') Object.assign(S, { staff: 4, sgap: 6 }); if (S.type === 'music') Object.assign(S, { staff: 2, sgap: 12 });
    if (['lines', 'cornell', 'week', 'quad', 'todo'].includes(S.type) && S.gap < 6) S.gap = 8; if (['grid', 'dots', 'day'].includes(S.type) && S.gap > 7) S.gap = 5; if (['hex', 'iso'].includes(S.type) && S.gap < 5) S.gap = 8;
    controls();
  }
  if (k === 'paper') { // 深色纸配浅色线，反过来也一样
    const lum = c => hex(c).reduce((a, b) => a + b) / 3, dark = lum(S.paper) < 110; if (dark && lum(S.line) < 190) S.line = '#e9edf2'; if (!dark && lum(S.line) > 205) S.line = '#5b7fa6';
  }
  update();
}
function num(k) {
  const [t, a, b, s, u, quick] = NUM[k], id = 'f-' + k, r = el('input', { type: 'range', min: a, max: b, step: s, ariaLabel: t }), n = el('input', { type: 'number', id, ariaLabel: `${t}（${u}）`, min: a, max: b, step: s, inputMode: 'decimal' });
  r.oninput = () => set(k, r.value); n.oninput = () => { if (n.value !== '' && +n.value >= a && +n.value <= b) set(k, n.value); }; n.onchange = () => { set(k, n.value); n.value = S[k]; };
  sync.push(() => { r.value = S[k]; if (document.activeElement !== n) n.value = S[k]; });
  const f = el('div', { className: 'field' }, el('label', { htmlFor: id, textContent: t }), el('div', { className: 'num' }, r, n, el('span', { textContent: u })));
  if (quick) f.append(el('div', { className: 'chips' }, ...quick.map(v => el('button', { type: 'button', textContent: v, ariaLabel: `${t} ${v} ${u}`, onclick: () => set(k, v) })))); return f;
}
function pick(k) {
  const [t, opt] = PICK[k], bs = Object.entries(opt).sort((a, b) => (b[1] === '不加') - (a[1] === '不加')).map(([v, l]) => el('button', { type: 'button', textContent: l, onclick: () => set(k, v), value: v }));
  sync.push(() => bs.forEach(b => { b.ariaPressed = String(b.value === String(S[k])); })); const g = el('div', { className: 'seg', role: 'group', ariaLabel: t }, ...bs);
  return el('div', { className: 'field' }, el('span', { className: 'lab', textContent: t }), g);
}
const ctl = k => NUM[k] ? num(k) : pick(k);
let fixed = 0;
function controls() { // 只有这一块随类型变化
  sync.length = fixed; const ks = TYPES[S.type][1].concat(HEADED.includes(S.type) ? ['head'] : []); $('#opts').replaceChildren(el('h2', { textContent: TYPES[S.type][0] }), ...ks.map(ctl));
}
function swatches(box, k, list) {
  const bs = Object.entries(list).map(([c, t]) => { const b = el('button', { type: 'button', title: t, ariaLabel: t, onclick: () => set(k, c) }); b.style.background = c; b.dataset.c = c; return b; }), i = el('input', { type: 'color', ariaLabel: '自选颜色', oninput: () => set(k, i.value) }), l = el('label', { title: '自选颜色' }, i);
  $(box).append(...bs, l); sync.push(() => { bs.forEach(b => { b.ariaPressed = String(b.dataset.c === S[k]); }); l.className = list[S[k]] ? '' : 'on'; l.style.background = list[S[k]] ? '' : S[k]; i.value = S[k]; });
}
// 缩略图也用同一套引擎画
const MINI = { gap: 9, size: 'custom', w: 60, h: 80, lw: .7, ink: 85, dot: 2, line: '#4f7569' };
const TINY = { cornell: { cue: 19, top: 12, sum: 17, label: 0, gap: 7 }, music: { staff: 3, sgap: 10, margin: 6 }, english: { staff: 5, sgap: 8, margin: 6 }, hanzi: { cell: 24, margin: 6 }, iso: { gap: 12 }, hex: { gap: 13 }, lines: { gap: 9 }, graph: { lw: .5 }, blank: {} };
function mini(t) {
  if (['day', 'week', 'month', 'todo', 'quad'].includes(t)) { const p = page({ ...DEFAULTS, ...MINI, type: t, w: 150, h: 200, gap: 12, lw: 1.3, fill: 'blank', from: 8, to: 17 }); return toSVG(p); }
  if (t === 'graph') { const p = new Sheet({ ...DEFAULTS, ...MINI }); TYPES.graph[2](p, 0, 0, 60, 80); return toSVG(p); }
  return toSVG(page({ ...DEFAULTS, ...MINI, type: t, ...TINY[t] }));
}
for (const t in TYPES) { const b = el('button', { type: 'button', role: 'radio', onclick: () => set('type', t) }); b.innerHTML = mini(t); b.append(TYPES[t][0]); $('#types').append(b); sync.push(() => { b.ariaChecked = String(S.type === t); b.tabIndex = S.type === t ? 0 : -1; }); }
$('#types').onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 4, ArrowLeft: -1, ArrowUp: -4 }[e.key], ks = Object.keys(TYPES); if (!d) return; e.preventDefault(); const i = (ks.indexOf(S.type) + d + ks.length) % ks.length; set('type', ks[i]); $('#types').children[i].focus(); };
const group = (l, ks) => { const g = el('optgroup', { label: l }); g.append(...ks.map(k => el('option', { value: k, textContent: k === 'custom' ? '自定义' : `${k}（${SIZES[k].join(' × ')}）` }))); return g; };
$('#size').append(group('纸张', ['A3', 'A4', 'A5', 'A6', 'B4 国际', 'B5 国际', 'B4 日本', 'B5 日本', '16 开', 'Letter']), group('平板满屏', ['iPad 11 寸', 'iPad 13 寸', '安卓平板 16:10', '墨水屏 10.3 寸']), group('其他', ['custom']));
$('#size').onchange = e => { if (e.target.value === 'custom') { S = { ...S, w: cur.w, h: cur.h }; } set('size', e.target.value); };
for (const k of ['w', 'h']) { const i = $('#' + k); i.onchange = () => { const v = clean({ ...S, [k]: i.value }); S = { ...v, land: v.w > v.h ? 1 : 0 }; i.value = S[k]; update(); }; }
document.querySelectorAll('[data-k=land] button').forEach(b => { b.type = 'button'; b.onclick = () => { if (S.size === 'custom' && S.land !== +b.dataset.v) S = { ...S, w: S.h, h: S.w }; set('land', b.dataset.v); }; sync.push(() => { b.ariaPressed = String(+b.dataset.v === S.land); }); });
sync.push(() => { $('#size').value = S.size; $('#custom').hidden = S.size !== 'custom'; for (const k of ['w', 'h']) if (document.activeElement !== $('#' + k)) $('#' + k).value = S[k]; });
swatches('#papers', 'paper', PAPERS); swatches('#inks', 'line', INKS);
$('#paperopts').append(num('margin')); $('#coloropts').append(num('ink'), num('lw')); $('#pageopts').append(num('pages'), pick('num'));
fixed = sync.length; controls();

/* ---------- 预览 ---------- */
let queued = 0; const update = () => { sync.forEach(f => f()); if (!queued) queued = requestAnimationFrame(() => { queued = 0; draw(); }); };
let saveT; const keep = () => { store.set('paper', S); history.replaceState(null, '', '#' + (code(S) || 'type=grid')); }; addEventListener('pagehide', keep);
function draw() {
  cur = page(S); $('#sheet').innerHTML = toSVG(cur, S.num ? number(cur, 1) : []); $('#sheet').ariaLabel = nameOf(S) + '预览';
  $('#info').textContent = `${r3(cur.w)} × ${r3(cur.h)} 毫米`; fit(); clearTimeout(saveT); saveT = setTimeout(keep, 300);
}
function fit() {
  const m = $('#mat'), cs = getComputedStyle(m), px = 96 / 25.4, W = m.clientWidth - parseFloat(cs.paddingLeft) * 2 - 36, H = m.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 24;
  const k = zoom === 'real' ? px : Math.max(.2, Math.min(W / cur.w, H / cur.h)); Object.assign($('#sheet').style, { width: cur.w * k + 'px', height: cur.h * k + 'px' }); ruler($('#rx'), cur.w, k, 0); ruler($('#ry'), cur.h, k, 1);
  document.querySelectorAll('#zoom button').forEach(b => { b.ariaPressed = String(b.dataset.z === zoom); });
}
function ruler(c, len, k, vert) { // 毫米刻度尺
  const d = devicePixelRatio || 1, L = len * k + 1, T = vert ? 36 : 24; [c.width, c.height] = vert ? [T * d, L * d] : [L * d, T * d]; Object.assign(c.style, { width: (vert ? T : L) + 'px', height: (vert ? L : T) + 'px' });
  const g = c.getContext('2d'); g.scale(d, d); g.strokeStyle = g.fillStyle = '#d9e8e2'; g.font = '11px system-ui'; g.lineWidth = 1; g.beginPath(); const lab = k * 10 > 26 ? 10 : k * 50 > 26 ? 50 : 100;
  for (let i = 0; i <= len; i += k > 2.5 ? 1 : k > 1 ? 5 : 10) { const h = i % 10 === 0 ? 8 : i % 5 === 0 ? 5 : 3, p = i * k + .5; vert ? (g.moveTo(T, p), g.lineTo(T - h, p)) : (g.moveTo(p, T), g.lineTo(p, T - h)); } g.stroke();
  for (let i = 0; i <= len; i += lab) { const p = i * k; if (vert) { g.textAlign = 'right'; g.fillText(i, T - 10, Math.min(L - 1, Math.max(9, p + 4))); } else { g.textAlign = p < 6 ? 'left' : p > L - 12 ? 'right' : 'center'; g.fillText(i, Math.min(p, L - 1), 11); } }
}
document.querySelectorAll('#zoom button').forEach(b => { b.onclick = () => { zoom = b.dataset.z; fit(); }; }); new ResizeObserver(() => cur && fit()).observe($('#mat'));

/* ---------- 本子 ---------- */
function shelf() {
  $('#book').replaceChildren(...book.map((o, i) => { const n = el('input', { type: 'number', min: 1, max: 500, value: o.pages, ariaLabel: nameOf(o) + '的页数', onchange: () => { book[i] = clean({ ...o, pages: n.value }); shelf(); } }); return el('li', {}, el('span', { textContent: nameOf(o) }), n, '页', el('button', { type: 'button', textContent: '移除', ariaLabel: '移除' + nameOf(o), onclick: () => { book.splice(i, 1); shelf(); } })); }));
  store.set('book', book); const t = book.reduce((a, o) => a + o.pages, 0); $('#bookhelp').hidden = book.length > 0; $('#pdf').textContent = book.length ? `下载整本 PDF（${t} 页）` : '下载 PDF'; $('#one').hidden = !book.length; $('#share').textContent = book.length ? '把整本发送到笔记软件' : '发送到笔记软件';
}
$('#add').onclick = () => { if (book.length >= 30) return toast('一本最多放 30 种背景'); book.push({ ...S }); shelf(); toast('已加进本子，换个背景可以继续加'); };

/* ---------- 导出 ---------- */
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3000); }
function save(blob, name) { const u = URL.createObjectURL(blob); const a = el('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); }
const pdf = async (one = !book.length) => { const list = one ? [S] : book, name = !one ? '我的笔记本' : nameOf(S); return [await makePDF(list.map(o => ({ o, name: nameOf(o) })), name), name + '.pdf']; };
const guard = (b, f) => async () => { b.disabled = true; try { await f(); } catch (e) { if (e.name !== 'AbortError') { console.error(e); toast('没有成功，换个设置或刷新页面再试'); } } finally { b.disabled = false; } };
$('#pdf').onclick = guard($('#pdf'), async () => save(...await pdf())); $('#one').onclick = guard($('#one'), async () => save(...await pdf(true)));
try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })) $('#share').hidden = false; } catch { /* 不支持分享文件 */ }
$('#share').onclick = guard($('#share'), async () => { const [b, n] = await pdf(); await navigator.share({ files: [new File([b], n, { type: 'application/pdf' })] }); });
$('#png').onclick = guard($('#png'), async () => {
  const p = page(S), k = Math.min(300 / 25.4, 5000 / Math.max(p.w, p.h)), W = Math.round(p.w * k), H = Math.round(p.h * k), i = new Image(), u = URL.createObjectURL(new Blob([toSVG(p, S.num ? number(p, 1) : [], `width="${W}" height="${H}"`)], { type: 'image/svg+xml' }));
  try { i.src = u; await i.decode(); const c = el('canvas', { width: W, height: H }); c.getContext('2d').drawImage(i, 0, 0, W, H); const b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) throw Error('png'); save(b, nameOf(S) + '.png'); } finally { URL.revokeObjectURL(u); }
});
$('#link').onclick = async () => { const u = location.href.split('#')[0] + '#' + (code(S) || 'type=grid'); try { await navigator.clipboard.writeText(u); } catch { const t = el('textarea', { value: u }); document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); } toast('链接已复制，对方打开就是同样的设置'); };
addEventListener('hashchange', () => { const o = read(); if (o && code(o) !== code(S)) { S = o; controls(); update(); } });
shelf(); update();
