// Small local server, only for trying the app on this computer: node serve.js
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, 'docs');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost').pathname;
  const file = path.join(root, url === '/' ? 'index.html' : path.normalize(url));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (err, body) => err
    ? res.writeHead(404).end()
    : res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(body));
}).listen(5175, '127.0.0.1', () => console.log('http://localhost:5175'));
