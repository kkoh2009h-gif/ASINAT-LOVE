import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Serve static assets without exposing hidden files or server source unnecessarily
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((req, res, next) => {
  if (/^\/(server\.js|package(-lock)?\.json|metadata\.json|firebase-blueprint\.json|firestore\.rules|storage\.rules|DRAFT_firestore\.rules|security_spec\.md|eslint\.config\.js)$/i.test(req.path)) {
    return res.status(404).end();
  }
  if (/\.webmanifest$/i.test(req.path)) {
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  }
  if (/^\/sw\.js$/i.test(req.path)) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  }
  next();
});

app.use(express.static(__dirname, { index: 'index.html', dotfiles: 'ignore' }));

app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
