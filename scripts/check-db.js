/**
 * scripts/check-db.js
 * ------------------------------------------------------------------
 * One-command health check for the MongoDB layer.
 *
 *   npm run check:db
 *
 * It answers the questions you actually care about before a demo:
 *   1. Does the server reach the database in MONGO_URI?
 *   2. Can it write, read and delete a document?
 *   3. Were the schema indexes (including the unique ones) created?
 *   4. Do the aggregation pipelines used by the dashboards run?
 *   5. Is there seeded data to show, or do you still need `npm run seed`?
 *
 * Read-only apart from a temporary document in a `__diagnostic__`
 * collection, which is removed again before the script exits.
 * ------------------------------------------------------------------
 */

require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const Item = require('../src/models/Item');
const Claim = require('../src/models/Claim');

const results = [];
const record = (label, ok, detail = '') => {
  results.push({ label, ok, detail });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` - ${detail}` : ''}`);
};

async function main() {
  console.log('\nMongoDB health check');
  console.log('--------------------------------------------------------------');

  // 1. Connection ----------------------------------------------------
  await connectDB();
  const { host, name } = mongoose.connection;
  record('connection', true, `${host}/${name}`);

  const ping = await mongoose.connection.db.admin().ping();
  record('ping', ping.ok === 1);

  // 2. Write / read / delete a temporary document --------------------
  const tmp = mongoose.connection.db.collection('__diagnostic__');
  const marker = `check-${Date.now()}`;
  await tmp.insertOne({ marker, at: new Date() });
  const readBack = await tmp.findOne({ marker });
  record('write + read', Boolean(readBack), readBack ? 'document round-tripped' : '');
  await tmp.deleteMany({ marker });
  const leftover = await tmp.countDocuments({ marker });
  record('delete', leftover === 0);
  await tmp.drop().catch(() => {});

  // 3. Indexes -------------------------------------------------------
  // init() builds the indexes declared in each schema.
  for (const model of [User, Item, Claim]) {
    try {
      await model.init();
      const indexes = await model.collection.indexes();
      const unique = indexes.filter((i) => i.unique).map((i) => i.name);
      record(
        `${model.modelName} indexes`,
        indexes.length > 1,
        `${indexes.length} index(es)${unique.length ? `, unique: ${unique.join(', ')}` : ''}`
      );
    } catch (err) {
      record(`${model.modelName} indexes`, false, err.message);
    }
  }

  // 4. Aggregations used by the dashboards ---------------------------
  try {
    const byType = await Item.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]);
    record('aggregate on items', Array.isArray(byType), `${byType.length} group(s)`);
  } catch (err) {
    record('aggregate on items', false, err.message);
  }

  try {
    const byStatus = await Claim.aggregate([
      { $group: { _id: { item: '$item', status: '$status' }, count: { $sum: 1 } } },
    ]);
    record('aggregate on claims', Array.isArray(byStatus), `${byStatus.length} group(s)`);
  } catch (err) {
    record('aggregate on claims', false, err.message);
  }

  // 5. Populate (used by every list endpoint) ------------------------
  try {
    const one = await Item.findOne().populate('reportedBy', 'name email');
    record(
      'populate reportedBy',
      true,
      one ? `sample: "${one.title}" by ${one.reportedBy?.name || 'unknown'}` : 'no items yet'
    );
  } catch (err) {
    record('populate reportedBy', false, err.message);
  }

  // 6. Seeded data? --------------------------------------------------
  const [users, items, claims] = await Promise.all([
    User.countDocuments(),
    Item.countDocuments(),
    Claim.countDocuments(),
  ]);
  record('data present', items > 0, `users=${users} items=${items} claims=${claims}`);

  // Summary ----------------------------------------------------------
  const failed = results.filter((r) => !r.ok);
  console.log('--------------------------------------------------------------');
  if (failed.length === 0) {
    console.log('RESULT: the MongoDB layer is working.');
    if (items === 0) console.log('NEXT:   run `npm run seed` to load the demo data.');
  } else {
    console.log(`RESULT: ${failed.length} check(s) failed.`);
    const first = failed[0].label;
    if (first === 'connection' || first === 'ping') {
      console.log('HINT:   MongoDB is not reachable. Start mongod locally, or check');
      console.log('        MONGO_URI in .env (Atlas users: also check the IP allowlist).');
    }
  }
  console.log('--------------------------------------------------------------\n');

  await mongoose.connection.close();
  process.exit(failed.length === 0 ? 0 : 1);
}

main().catch(async (err) => {
  console.error('\nCheck failed:', err.message);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
