// Сохтани frontend: esbuild + шрифтҳои маҳаллӣ (бе CDN — дар синф интернет суст бошад ҳам кор мекунад)
//   web/src + web/styles   → app.js + styles.css          компютер ва планшет: дизайни нав
//   web/classic            → classic.js + classic.css     телефон: намуди пештара (тамоми сайт)
// Саҳифаи ҳалли масъала дар компютер ҳам намуди пештара дорад: app.js онро аз web/classic/src мегирад (classic-lib.js, classic.js).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'web');
const pub = path.join(web, 'public');
const watch = process.argv.includes('--watch');
fs.mkdirSync(path.join(pub, 'fonts'), { recursive: true });

// ── Шрифтҳо: Inter (матн, сарлавҳа ва шаҳодатнома) ва JetBrains Mono (код). Inter ҳамаи ҳарфҳои Ғ Ӣ Қ Ӯ Ҳ Ҷ-ро дорад;
//    меҳвари opsz барои сарлавҳаҳои калон буриши махсус медиҳад. Намуди пештара нусхаи оддии ҳамон шрифтро дорад («Inter Static»).
//    Браузер танҳо қисмҳои лозимиро бор мекунад.
const FONTS = [['@fontsource-variable/inter', ['opsz'], 'Inter'], ['@fontsource/inter', ['400', '600', '700'], 'Inter Static'], ['@fontsource/jetbrains-mono', ['400'], 'JetBrains Mono']];
let fonts = '';
for (const [pkg, files, family] of FONTS) {
  const dir = path.join(root, 'node_modules', pkg);
  for (const name of files) {
    const c = fs.readFileSync(path.join(dir, `${name}.css`), 'utf8').split('/*').filter(b => /cyrillic|latin/.test(b.split('*/')[0])).map(b => '/*' + b).join('');
    fonts += c.replace(/font-family: '[^']+'/g, `font-family: '${family}'`).replace(/url\(\.\/files\/([^)]+)\)/g, (_, f) => { fs.copyFileSync(path.join(dir, 'files', f), path.join(pub, 'fonts', f)); return `url(./fonts/${f})`; });
  }
}
// JetBrains Mono ҳарфҳои тоҷикӣ надорад — онҳо дар файли алоҳидаи худамон (web/fonts/tajik-mono.py). Қоидаи охирин аввал санҷида мешавад.
const TAJIK = 'jetbrains-mono-tajik-400-normal.woff2';
fs.copyFileSync(path.join(web, 'fonts', TAJIK), path.join(pub, 'fonts', TAJIK));
fonts += `@font-face{font-family:'JetBrains Mono';font-style:normal;font-display:swap;font-weight:400;src:url(./fonts/${TAJIK}) format('woff2');unicode-range:U+0492-0493,U+049A-049B,U+04B2-04B3,U+04B6-04B7,U+04E2-04E3,U+04EE-04EF}\n`;
fs.writeFileSync(path.join(pub, 'fonts.css'), fonts);

// ── CSS-и нав: web/styles/*.css бо тартиби рақам → як файли фишурда. Префиксҳо барои браузерҳои кӯҳнатар худкор илова мешаванд.
const styles = path.join(web, 'styles');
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
// CSS-и пештара бе ягон тағйир
const classic = path.join(web, 'classic');
const copyClassic = () => fs.copyFileSync(path.join(classic, 'styles.css'), path.join(pub, 'classic.css'));

// ── JS
/** Дар app.js коди web/classic/src ба ҷои lib.js-и худ classic-lib.js-ро мегирад: намуд — пештара, кор — умумӣ */
const sharedLib = {
  name: 'classic-shared-lib',
  setup(b) {
    b.onResolve({ filter: /^\.\/(lib|i18n)\.js$/ }, a => a.resolveDir === path.join(classic, 'src') ? { path: path.join(web, 'src', a.path === './lib.js' ? 'classic-lib.js' : 'i18n.js') } : undefined);
  },
};
const js = (entry, out, opts = {}) => esbuild.context({
  entryPoints: [entry], bundle: true, minify: !watch, sourcemap: watch, format: 'esm', target: 'es2020',
  charset: 'utf8',   // ҳарфҳои тоҷикӣ ва русӣ айнан мемонанд (на \uXXXX) — файл хурдтар
  outfile: path.join(pub, out), logLevel: 'info', ...opts,
});
const phone = await js(path.join(classic, 'src', 'main.js'), 'classic.js');
const desk = tag => js(path.join(web, 'src', 'main.js'), 'app.js', { plugins: [sharedLib], footer: { js: `// ${tag}` } });

await buildCss(); copyClassic();
if (watch) {
  await phone.watch(); await (await desk('dev')).watch();
  fs.watch(styles, () => buildCss().catch(e => console.error(e.message)));
  fs.watch(path.join(classic, 'styles.css'), copyClassic);
} else {
  await phone.rebuild(); await phone.dispose();
  // Версияи сайт (?v=…) хэши app.js ва styles.css аст (server/app.js). Барои он ки тағйири файлҳои телефон ҳам версияи нав диҳад, хэши онҳо дар охири app.js меистад
  const hash = createHash('sha1'); for (const f of ['classic.js', 'classic.css', 'fonts.css']) hash.update(fs.readFileSync(path.join(pub, f)));
  const app = await desk('classic ' + hash.digest('hex').slice(0, 12));
  await app.rebuild(); await app.dispose();
  // Нусхаҳои фишурда: сервер онҳоро тайёр медиҳад (сайт дар телефон ва интернети суст 4–5 маротиба тезтар бор мешавад)
  for (const f of ['app.js', 'styles.css', 'classic.js', 'classic.css', 'fonts.css']) {
    const raw = fs.readFileSync(path.join(pub, f));
    const br = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
    fs.writeFileSync(path.join(pub, f + '.br'), br);
    fs.writeFileSync(path.join(pub, f + '.gz'), zlib.gzipSync(raw, { level: 9 }));
    console.log(`  ${f}: ${Math.round(raw.length / 1024)} КБ → ${Math.round(br.length / 1024)} КБ`);
  }
}
