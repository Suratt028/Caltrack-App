// Serves the exported web app (`npx expo export --platform web`) from the API server, so one
// host and one address carry both. Off unless SERVE_WEB is set: locally, Expo serves the app.
const fs = require('fs');
const path = require('path');
const express = require('express');

// First path segments that belong to the API. A browser opening one must get the API's
// answer, never the app's page.
const API_ROOTS = new Set(['api', 'health', 'tickets']);
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

function createWebApp(dir) {
  const indexFile = path.join(dir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    throw new Error(`SERVE_WEB is set but ${indexFile} is missing. Run: npx expo export --platform web`);
  }
  const router = express.Router();
  // Names under _expo/static carry a content hash, so they never change.
  router.use('/_expo/static', express.static(path.join(dir, '_expo', 'static'), { immutable: true, maxAge: YEAR_MS, index: false }));
  // Everything else, index.html included, is revalidated so a new deploy shows at once.
  router.use(express.static(dir, { maxAge: 0 }));
  // App routes such as /log or /admin have no file: the app reads the address itself.
  // Paths with an extension are missing files and stay 404.
  router.get('*', (req, res, next) => {
    const root = req.path.split('/')[1].toLowerCase();
    if (API_ROOTS.has(root) || path.extname(req.path)) return next();
    res.sendFile(indexFile);
  });
  return router;
}

module.exports = { createWebApp };
