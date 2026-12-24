// 把 src/ 拼成一个可以直接打开、也可以直接上传的 dist/index.html
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const f = n => readFileSync(new URL('src/' + n, import.meta.url), 'utf8');
const js = ['glyphs.js', 'engine.js', 'app.js'].map(f).join('\n');
mkdirSync(new URL('dist', import.meta.url), { recursive: true });
writeFileSync(new URL('dist/index.html', import.meta.url), f('index.html').replace('/*CSS*/', () => f('style.css')).replace('/*JS*/', () => js));
