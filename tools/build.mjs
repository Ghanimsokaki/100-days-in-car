// Packs the site into public/ for hosting: one script instead of about fifty, so it loads fast and a few people
// opening it from the same network do not look like an attack. Working on the game does not need this.
import { build } from 'esbuild'; import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'; import { fileURLToPath } from 'node:url'; import { join } from 'node:path';
const root = join(fileURLToPath(import.meta.url), '../..'), out = join(root, 'public'), at = (...p) => join(root, ...p), swap = (s, a, b) => { if (!s.match(a)) throw new Error('Build: nothing matches ' + a); return s.replace(a, b); };
await rm(out, { recursive: true, force: true }); await mkdir(join(out, 'vendor'), { recursive: true });
await build({ entryPoints: [at('src/main.js')], outfile: join(out, 'app.js'), bundle: true, minify: true, format: 'esm', target: 'es2022', alias: { three: at('vendor/three.module.js') }, legalComments: 'eof', logLevel: 'warning' });
for (const f of ['manifest.webmanifest', 'icons', 'vendor/fonts', 'vendor/peerjs.min.js', 'vendor/PEERJS_LICENSE', 'vendor/THREE_LICENSE']) await cp(at(f), join(out, f), { recursive: true });
await build({ entryPoints: [at('styles.css')], outfile: join(out, 'styles.css'), minify: true, logLevel: 'warning' });
let html = await readFile(at('index.html'), 'utf8'); html = swap(html, /<script type="importmap">[\s\S]*?<\/script>\s*/, ''); html = swap(html, /src="(\.\/)?src\/main\.js"/, 'src="app.js"'); html = html.replace(/<link rel="modulepreload"[^>]*>\s*/g, ''); await writeFile(join(out, 'index.html'), html);
let sw = await readFile(at('sw.js'), 'utf8'); sw = swap(sw, /'src\/main\.js'/, "'app.js'"); sw = swap(sw, /'vendor\/three\.module\.js', 'vendor\/three\.core\.js', /, ''); await writeFile(join(out, 'sw.js'), sw);
