// Сохтани frontend: esbuild + шрифтҳои маҳаллӣ (бе CDN — дар синф интернет суст бошад ҳам кор мекунад)
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'web', 'public');
fs.mkdirSync(path.join(pub, 'fonts'), { recursive: true });

// ── Шрифтҳо: Inter (матн, сарлавҳа ва шаҳодатнома) ва JetBrains Mono (код). Inter ҳамаи ҳарфҳои Ғ Ӣ Қ Ӯ Ҳ Ҷ-ро дорад;
//    меҳвари opsz барои сарлавҳаҳои калон буриши махсус медиҳад. Браузер танҳо қисмҳои лозимиро бор мекунад.
const FONTS = [['@fontsource-variable/inter', ['opsz']], ['@fontsource/jetbrains-mono', ['400']]];
let fonts = '';
for (const [pkg, files] of FONTS) {
  const dir = path.join(root, 'node_modules', pkg);
  for (const name of files) {
    const c = fs.readFileSync(path.join(dir, `${name}.css`), 'utf8').split('/*').filter(b => /cyrillic|latin/.test(b.split('*/')[0])).map(b => '/*' + b).join('');
    fonts += c.replace(/'Inter Variable'/g, "'Inter'").replace(/url\(\.\/files\/([^)]+)\)/g, (_, f) => { fs.copyFileSync(path.join(dir, 'files', f), path.join(pub, 'fonts', f)); return `url(./fonts/${f})`; });
  }
}
// JetBrains Mono ҳарфҳои тоҷикӣ надорад — онҳо дар файли алоҳидаи худамон (web/fonts/tajik-mono.py). Қоидаи охирин аввал санҷида мешавад.
const TAJIK = 'jetbrains-mono-tajik-400-normal.woff2';
fs.copyFileSync(path.join(root, 'web', 'fonts', TAJIK), path.join(pub, 'fonts', TAJIK));
fonts += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-display:swap;font-weight:400;src:url(./fonts/${TAJIK}) format('woff2');unicode-range:U+0492-0493,U+049A-049B,U+04B2-04B3,U+04B6-04B7,U+04E2-04E3,U+04EE-04EF}\n`;
fs.writeFileSync(path.join(pub, 'fonts.css'), fonts);

// ── CSS: web/styles/*.css бо тартиби рақам → як файли фишурда. Префиксҳо барои браузерҳои кӯҳнатар худкор илова мешаванд.
const styles = path.join(root, 'web', 'styles');
const watch = process.argv.includes('--watch');
/** «:hover» танҳо барои дастгоҳҳои муш: дар телефон баъди ламс ранги тугма «часпида» намемонад.
 *  .a:hover, .b.on { … }  →  @media (hover: hover) { .a:hover { … } }  .b.on { … } */
function hoverOnly(css) {
  let out = '', i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i); if (open < 0) return out + css.slice(i);
    let end = open + 1; for (let depth = 1; depth; end++) if (css[end] === '{') depth++; else if (css[end] === '}') depth--;
    const head = css.slice(i, open), body = css.slice(open + 1, end - 1), sel = head.trim(); i = end;
    if (/^@(media|supports)/.test(sel)) out += `${head}{${sel.includes('hover: hover') ? body : hoverOnly(body)}}`;
    else if (sel[0] === '@' || !sel.includes(':hover')) out += `${head}{${body}}`;
    else {
      const parts = sel.split(/,(?![^(]*\))/), hov = parts.filter(s => s.includes(':hover')), rest = parts.filter(s => !s.includes(':hover'));
      if (rest.length) out += `${rest.join(',')}{${body}}`;
      out += `@media (hover: hover){${hov.join(',')}{${body}}}`;
    }
  }
  return out;
}
async function buildCss() {
  const src = fs.readdirSync(styles).filter(f => f.endsWith('.css')).sort().map(f => fs.readFileSync(path.join(styles, f), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const { code, warnings } = await esbuild.transform(hoverOnly(src), { loader: 'css', minify: !watch, target: ['chrome88', 'safari14', 'firefox88'], charset: 'utf8' });
  for (const w of warnings) console.warn('CSS:', w.text, w.location?.lineText || '');
  fs.writeFileSync(path.join(pub, 'styles.css'), code);
}
await buildCss();

const ctx = await esbuild.context({
  entryPoints: [path.join(root, 'web', 'src', 'main.js')],
  bundle: true, minify: !watch, sourcemap: watch, format: 'esm', target: 'es2020',
  charset: 'utf8',   // ҳарфҳои тоҷикӣ ва русӣ айнан мемонанд (на \uXXXX) — файл хурдтар
  outfile: path.join(pub, 'app.js'), logLevel: 'info',
});
if (watch) { await ctx.watch(); fs.watch(styles, () => buildCss().catch(e => console.error(e.message))); } else {
  await ctx.rebuild(); await ctx.dispose();
  // Нусхаҳои фишурда: сервер онҳоро тайёр медиҳад (сайт дар телефон ва интернети суст 4–5 маротиба тезтар бор мешавад)
  for (const f of ['app.js', 'styles.css', 'fonts.css']) {
    const raw = fs.readFileSync(path.join(pub, f));
    const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
    fs.writeFileSync(path.join(pub, f + '.br'), br);
    fs.writeFileSync(path.join(pub, f + '.gz'), zlib.gzipSync(raw, { level: 9 }));
    console.log(`  ${f}: ${Math.round(raw.length / 1024)} КБ → ${Math.round(br.length / 1024)} КБ`);
  }
}
