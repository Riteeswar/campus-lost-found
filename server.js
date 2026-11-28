/**
 * server.js
 * ------------------------------------------------------------------
 * Application entry point.
 *
 * Responsibilities (deliberately small so the boot order is obvious):
 *   1. Load environment variables from .env
 *   2. Connect to MongoDB
 *   3. Start the HTTP server
 *   4. Shut down cleanly on SIGINT / SIGTERM
 *
 * The Express app itself lives in src/app.js so it can be imported
 * by tests without opening a port.
 * ------------------------------------------------------------------
 */

require('dotenv').config();

const app = require('./src/app');
const connectDB = require('./src/config/db');
const env = require('./src/config/env');

async function start() {
  // Fail fast if the database is unreachable - a half working API is
  // harder to debug than a server that refuses to boot.
  await connectDB();

  const server = app.listen(env.PORT, () => {
    console.log(`\n  Campus Lost & Found API running on http://localhost:${env.PORT}`);
    console.log(`  Environment : ${env.NODE_ENV}`);
    console.log(`  Frontend    : http://localhost:${env.PORT}/\n`);
  });

  // Graceful shutdown so nodemon / Ctrl+C do not leave sockets hanging.
  const shutdown = (signal) => {
    console.log(`\n${signal} received - closing server...`);
    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
