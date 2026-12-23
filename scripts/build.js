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
fs.writeFileSync(path.join(pub, 'fonts.css'), fonts);

// ── CSS: web/styles/*.css бо тартиби рақам → як файли фишурда. Префиксҳо барои браузерҳои кӯҳнатар худкор илова мешаванд.
const styles = path.join(root, 'web', 'styles');
const watch = process.argv.includes('--watch');
async function buildCss() {
  const src = fs.readdirSync(styles).filter(f => f.endsWith('.css')).sort().map(f => fs.readFileSync(path.join(styles, f), 'utf8')).join('\n');
  const { code, warnings } = await esbuild.transform(src, { loader: 'css', minify: !watch, target: ['chrome88', 'safari14', 'firefox88'], charset: 'utf8' });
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
