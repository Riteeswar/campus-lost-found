/**
 * src/config/db.js
 * ------------------------------------------------------------------
 * MongoDB connection helper built on Mongoose.
 * ------------------------------------------------------------------
 */

const mongoose = require('mongoose');
const env = require('./env');

// Uncomment to see the raw queries Mongoose sends to MongoDB (handy in a viva)
// mongoose.set('debug', true);

async function connectDB() {
  try {
    const conn = await mongoose.connect(env.MONGO_URI, {
      // Fail quickly instead of buffering queries forever when Mongo is down
      serverSelectionTimeoutMS: 10000,
    });

    console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    console.error('Is MongoDB running? Check MONGO_URI in your .env file.');
    throw error;
  }
}

module.exports = connectDB;
