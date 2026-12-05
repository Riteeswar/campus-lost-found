/**
 * scripts/set-password.js
 * ------------------------------------------------------------------
 * Development helper: set a known password for an existing account.
 *
 *   npm run set-password -- user@saiuniversity.edu.in Student@123
 *
 * Why it exists: `npm run seed` never overwrites the password of an
 * account that already exists (it prints "= user exists"). If you
 * registered an account manually before seeding, the demo password in
 * the README will not work for it - this resets it.
 *
 * The new password goes through the model's pre-save hook, so it is
 * hashed with bcrypt exactly like a normal registration.
 * ------------------------------------------------------------------
 */

require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');

async function main() {
  const [email, password] = process.argv.slice(2);

  if (!email || !password) {
    console.error('Usage: npm run set-password -- <email> <new-password>');
    process.exit(1);
  }
  if (password.length < 6) {
    console.error('Password must be at least 6 characters (the schema requires it).');
    process.exit(1);
  }

  await connectDB();

  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
  if (!user) {
    console.error(`No account found with email ${email}.`);
    await mongoose.connection.close();
    process.exit(1);
  }

  user.password = password; // re-hashed by the pre-save hook
  await user.save();

  console.log(`Password updated for ${user.email} (role: ${user.role}).`);

  await mongoose.connection.close();
  process.exit(0);
}

main().catch(async (err) => {
  console.error('Failed:', err.message);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
