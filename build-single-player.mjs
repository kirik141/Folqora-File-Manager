import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const srcDir = path.join(root, 'media-player');
const outPath = process.argv[2] || path.join(root, 'Media Player.html');

let html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
let app = fs.readFileSync(path.join(srcDir, 'app.js'), 'utf8');

// Вырезаем debug-error-handler, если он остался в исходнике.
app = app.replace(/window\.addEventListener\('error'[\s\S]*?\n/g, '');
app = app.replace(/window\.addEventListener\('unhandledrejection'[\s\S]*?\n/g, '');

const shim = fs.readFileSync(path.join(srcDir, 'browser-shim.js'), 'utf8');

html = html.replace('<link rel="stylesheet" href="styles.css" />', '<<style>\n' + css + '\n</style>');
html = html.replace(
  '<script src="app.js"></script>',
  '<script>\n' + shim + '\n</script>\n<script>\n' + app + '\n</script>'
);

if (html.includes('styles.css') || html.includes('src="app.js"')) {
  throw new Error('Внешние ссылки остались в собранном файле');
}
if (/https?:\/\//i.test(html)) {
  throw new Error('Внешний адрес остался в собранном файле');
}

fs.writeFileSync(outPath, html, 'utf8');
console.log('Собран файл:', outPath, 'байт:', Buffer.byteLength(html, 'utf8'));
