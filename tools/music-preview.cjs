// Run with node tools/music-preview.cjs. No audio is copied.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const port = 5178;
const host = '127.0.0.1';
const mime = { html:'text/html', js:'text/javascript', css:'text/css', json:'application/json',
  webmanifest:'application/manifest+json', png:'image/png', gif:'image/gif', svg:'image/svg+xml',
  mp3:'audio/mpeg', flac:'audio/flac', wav:'audio/wav', ogg:'audio/ogg', webp:'image/webp', woff2:'font/woff2' };
http.createServer((req, res) => {
  const reject = status => { res.writeHead(status); res.end(); };
  if (req.headers.host !== host + ':' + port || !['GET','HEAD'].includes(req.method)) return reject(403);
  let name;
  try { name = decodeURIComponent(new URL(req.url, 'http://'+host).pathname.slice(1)) || 'index.html'; }
  catch { return reject(400); }
  if (/[\\:\x00-\x1f]/.test(name) || name.split('/').some(part => part.startsWith('.'))) return reject(403);
  let file;
  if (/^(?:index\.html|trail\.html|loop-check\.html|sw\.js|manifest\.webmanifest|(?:assets|js|styles)\/.+)$/.test(name))
    file = path.join(root,name);
  else return reject(404);
  fs.stat(file, (error, st) => {
    if (error || !st.isFile()) return reject(404);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream',
      'Content-Length':st.size, 'Cache-Control':'no-cache', 'Cross-Origin-Resource-Policy':'same-origin',
      'X-Content-Type-Options':'nosniff' });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}).listen(port, host, () => console.log('Local music preview http://' + host + ':' + port + '/'));
