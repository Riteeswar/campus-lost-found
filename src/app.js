/**
 * src/app.js
 * ------------------------------------------------------------------
 * Builds and configures the Express application. Kept separate from
 * server.js so the app can be imported without opening a port.
 *
 * Middleware order matters and is commented step by step:
 *   security headers -> logging -> body parsers -> static files
 *   -> API routes -> 404 -> central error handler
 * ------------------------------------------------------------------
 */

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');

const env = require('./config/env');
const apiRoutes = require('./routes');
const { errorHandler, notFound } = require('./middleware/errorHandler');

const app = express();

/* ------------------------------------------------------------------ */
/* 1. Security headers                                                 */
/* ------------------------------------------------------------------ */
app.use(
  helmet({
    // The frontend is plain HTML/CSS/ES modules - no inline scripts,
    // no external CDNs - so a strict policy is easy to keep.
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"], // small inline style attributes in the UI
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
  })
);

// Optional CORS for a separately hosted frontend (see CORS_ORIGIN in .env)
if (env.CORS_ORIGIN.length > 0) {
  // eslint-disable-next-line global-require
  const cors = require('cors');
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: false,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );
}

/* ------------------------------------------------------------------ */
/* 1b. Behind a reverse proxy (Render, Railway, Heroku, nginx)          */
/* ------------------------------------------------------------------ */
// These platforms terminate TLS and forward the real client IP in
// X-Forwarded-For. Without this, express-rate-limit refuses to run and
// req.ip is the proxy's address for every visitor.
if (env.isProd) {
  app.set('trust proxy', 1);
}

/* ------------------------------------------------------------------ */
/* 2. Request logging                                                  */
/* ------------------------------------------------------------------ */
app.use(morgan(env.isProd ? 'combined' : 'dev'));

/* ------------------------------------------------------------------ */
/* 3. Body parsers (JSON + form posts) and a payload size guard        */
/* ------------------------------------------------------------------ */
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

/* ------------------------------------------------------------------ */
/* 4. Static frontend + uploaded images                                */
/* ------------------------------------------------------------------ */
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
app.use(express.static(PUBLIC_DIR, { extensions: ['html'] }));

/* ------------------------------------------------------------------ */
/* 5. Health check (useful for Postman and for deployment platforms)   */
/* ------------------------------------------------------------------ */
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'API is running',
    uptime: `${Math.floor(process.uptime())}s`,
    timestamp: new Date().toISOString(),
  });
});

/* ------------------------------------------------------------------ */
/* 6. API routes                                                       */
/* ------------------------------------------------------------------ */
app.use('/api', apiRoutes);

/* ------------------------------------------------------------------ */
/* 7. Fallbacks                                                        */
/* ------------------------------------------------------------------ */
// Any unmatched /api/* path is a 404 JSON error.
app.use('/api', notFound);

// Any other path serves the home page (single-page-ish navigation),
// except when the client explicitly asks for JSON.
app.use((req, res, next) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  }
  return next();
});

app.use(notFound);
app.use(errorHandler);

module.exports = app;
