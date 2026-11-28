/**
 * src/routes/index.js
 * ------------------------------------------------------------------
 * Mounts every resource router under /api.
 * ------------------------------------------------------------------
 */

const express = require('express');

const authRoutes = require('./authRoutes');
const itemRoutes = require('./itemRoutes');
const claimRoutes = require('./claimRoutes');
const adminRoutes = require('./adminRoutes');

const router = express.Router();

router.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Campus Lost & Found API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth (register, login, logout, me)',
      items: '/api/items (list, meta, duplicates, mine, :id, claims)',
      claims: '/api/claims (mine, received, :id)',
      admin: '/api/admin (stats, items, claims, users)',
      health: '/api/health',
    },
  });
});

router.use('/auth', authRoutes);
router.use('/items', itemRoutes);
router.use('/claims', claimRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
