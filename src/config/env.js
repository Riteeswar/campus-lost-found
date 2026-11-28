/**
 * src/config/env.js
 * ------------------------------------------------------------------
 * Central place that reads process.env once, applies defaults and
 * validates the values the app cannot run without. Every other module
 * imports from here instead of touching process.env directly.
 * ------------------------------------------------------------------
 */

require('dotenv').config();

const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/campus_lost_found',
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  UPLOAD_MAX_MB: Number(process.env.UPLOAD_MAX_MB) || 2,
  CORS_ORIGIN: (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean),
  isProd: (process.env.NODE_ENV || 'development') === 'production',
};

// A missing or trivially short JWT secret is a security bug, not a warning.
if (!env.JWT_SECRET || env.JWT_SECRET.length < 16) {
  if (env.isProd) {
    throw new Error('JWT_SECRET must be set to at least 16 characters in production.');
  }
  // Development convenience: still usable, but loudly flagged.
  env.JWT_SECRET = env.JWT_SECRET || 'dev-only-insecure-secret-change-me';
  console.warn('[env] JWT_SECRET is missing or too short - using an insecure development default.');
}

module.exports = env;
