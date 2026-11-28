/**
 * seed/seed.js
 * ------------------------------------------------------------------
 * Populates the database with demo data so the app is presentable
 * immediately after cloning.
 *
 * Creates:
 *   - 1 admin user
 *   - 3 student users (including the demo student)
 *   - 14 realistic campus lost & found items
 *   - 4 claims in different states (pending / approved / rejected)
 *
 * Usage:
 *   npm run seed          -> adds demo data (keeps existing users/items)
 *   npm run seed:fresh    -> wipes items, claims and demo users first
 * ------------------------------------------------------------------
 */

require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');
const Item = require('../src/models/Item');
const Claim = require('../src/models/Claim');
const env = require('../src/config/env');

const FRESH = process.argv.includes('--fresh');

/** Return a Date `days` before today (optionally with an hour offset). */
function daysAgo(days, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 0, 0, 0);
  return d;
}

const DEMO_USERS = [
  {
    name: 'Dr. Meera Raghavan',
    email: process.env.SEED_ADMIN_EMAIL || 'admin@saiuniversity.edu.in',
    password: process.env.SEED_ADMIN_PASSWORD || 'Admin@123',
    role: 'admin',
    phone: '9840000001',
  },
  {
    name: 'Riteeswar Chagam',
    email: process.env.SEED_STUDENT_EMAIL || 'riteeswar.c-29@scds.saiuniversity.edu.in',
    password: process.env.SEED_STUDENT_PASSWORD || 'Student@123',
    role: 'user',
    phone: '9840000002',
  },
  {
    name: 'Ananya Sharma',
    email: 'ananya.sharma@saiuniversity.edu.in',
    password: 'Student@123',
    role: 'user',
    phone: '9840000003',
  },
  {
    name: 'Karthik Reddy',
    email: 'karthik.reddy@saiuniversity.edu.in',
    password: 'Student@123',
    role: 'user',
    phone: '9840000004',
  },
];

/**
 * 14 sample reports. `owner` is an index into the created students
 * (1 = demo student, 2 = Ananya, 3 = Karthik).
 */
const SAMPLE_ITEMS = [
  {
    title: 'Black Dell Inspiron Laptop',
    description:
      'Matte black Dell Inspiron 15 with a blue University sticker on the lid and a cracked corner on the bottom right. Charger was not with it. Contains my semester project files.',
    category: 'Electronics',
    location: 'Central Library - 2nd Floor Reading Hall',
    date: daysAgo(2, 16),
    type: 'Lost',
    status: 'Open',
    owner: 1,
  },
  {
    title: 'Blue Water Bottle (Milton, 1L)',
    description:
      'Blue Milton steel bottle with a dented cap and a name sticker reading "A. Sharma". Found on a bench outside the canteen after lunch.',
    category: 'Bags & Accessories',
    location: 'Canteen / Food Court',
    date: daysAgo(1, 13),
    type: 'Found',
    status: 'Open',
    owner: 2,
  },
  {
    title: 'Student ID Card - Roll 23BCS1042',
    description:
      'Sai University student ID card, name Ananya Sharma, B.Tech CSE. Found near the turnstile at the main gate. Please bring proof of identity to collect.',
    category: 'IDs & Cards',
    location: 'Main Gate',
    date: daysAgo(3, 9),
    type: 'Found',
    status: 'Claimed',
    owner: 3,
  },
  {
    title: 'Set of 3 Hostel Room Keys',
    description:
      'Three keys on a red plastic tag with "C-214" written in marker. Lost somewhere between the hostel and the sports complex.',
    category: 'Keys',
    location: 'Hostel Block C',
    date: daysAgo(4, 19),
    type: 'Lost',
    status: 'Open',
    owner: 1,
  },
  {
    title: 'Data Structures Textbook (Cormen)',
    description:
      'Introduction to Algorithms, 3rd edition, hardcover. My name is written inside the front cover and chapters 4-6 have yellow highlights.',
    category: 'Books & Notes',
    location: 'Academic Block B - Room 204',
    date: daysAgo(5, 11),
    type: 'Lost',
    status: 'Open',
    owner: 2,
  },
  {
    title: 'White Wireless Earbuds Case',
    description:
      'White charging case for boAt earbuds, no earbuds inside, small scratch on the top. Found on a table in the computer lab.',
    category: 'Electronics',
    location: 'Academic Block A - CS Lab 2',
    date: daysAgo(2, 17),
    type: 'Found',
    status: 'Open',
    owner: 3,
  },
  {
    title: 'Black Wildcraft Backpack',
    description:
      'Black Wildcraft backpack with a broken left zip puller and a red ID-card holder clipped to the strap. Left behind in the lecture hall after the 9 AM class.',
    category: 'Bags & Accessories',
    location: 'Academic Block A - Lecture Hall 1',
    date: daysAgo(6, 10),
    type: 'Lost',
    status: 'Resolved',
    owner: 1,
  },
  {
    title: 'Casio FX-991 Calculator',
    description:
      'Casio FX-991ES Plus scientific calculator with "K. Reddy" written in white marker on the back. Found in the examination hall after the mid-semester test.',
    category: 'Electronics',
    location: 'Examination Hall',
    date: daysAgo(7, 15),
    type: 'Found',
    status: 'Open',
    owner: 2,
  },
  {
    title: 'Handwritten DBMS Notes (Spiral Bound)',
    description:
      'Spiral notebook with around 60 pages of handwritten DBMS notes covering normalisation and transactions. Has a green sticky note on the first page.',
    category: 'Books & Notes',
    location: 'Central Library - Issue Counter',
    date: daysAgo(8, 12),
    type: 'Found',
    status: 'Open',
    owner: 3,
  },
  {
    title: 'Silver Titan Wrist Watch',
    description:
      'Silver Titan analog watch with a metal strap, stopped at 4:20. Lost during the inter-department football match at the sports complex.',
    category: 'Bags & Accessories',
    location: 'Sports Complex',
    date: daysAgo(9, 18),
    type: 'Lost',
    status: 'Open',
    owner: 2,
  },
  {
    title: 'Hostel Access Card - Block C',
    description:
      'White RFID access card for Hostel Block C with the number 214 printed on it. Found on the floor near the laundry room.',
    category: 'IDs & Cards',
    location: 'Hostel Block C',
    date: daysAgo(10, 8),
    type: 'Found',
    status: 'Resolved',
    owner: 1,
  },
  {
    title: 'Black Umbrella (Automatic)',
    description:
      'Plain black automatic umbrella with a wooden handle, slightly bent rib. Left in the auditorium after the guest lecture on Tuesday.',
    category: 'Other',
    location: 'Auditorium',
    date: daysAgo(11, 16),
    type: 'Found',
    status: 'Open',
    owner: 3,
  },
  {
    title: 'Prescription Spectacles (Black Frame)',
    description:
      'Black rectangular frame spectacles with a thin gold temple arm, in a brown cloth pouch. Lost between the library and the bus bay.',
    category: 'Other',
    location: 'Bus Bay',
    date: daysAgo(3, 17),
    type: 'Lost',
    status: 'Open',
    owner: 1,
  },
  {
    title: 'USB Pen Drive (32GB, SanDisk)',
    description:
      'Black SanDisk 32GB pen drive with a red cap, containing lab manuals and the OOP project. Found plugged into a lab machine in the programming lab.',
    category: 'Electronics',
    location: 'Academic Block B - Programming Lab',
    date: daysAgo(12, 14),
    type: 'Found',
    status: 'Open',
    owner: 2,
  },
];

async function seed() {
  await connectDB();

  if (FRESH) {
    console.log('Wiping items and claims (--fresh)...');
    await Promise.all([Item.deleteMany({}), Claim.deleteMany({})]);
  }

  /* ---------------------------------------------------------------- */
  /* 1. Users                                                          */
  /* ---------------------------------------------------------------- */
  const users = [];
  for (const data of DEMO_USERS) {
    let user = await User.findOne({ email: data.email });
    if (!user) {
      user = await User.create(data);
      console.log(`  + user created : ${data.email} (${data.role})`);
    } else {
      console.log(`  = user exists  : ${data.email}`);
    }
    users.push(user);
  }

  const admin = users[0];
  const students = users.slice(1);

  /* ---------------------------------------------------------------- */
  /* 2. Items                                                          */
  /* ---------------------------------------------------------------- */
  const existingTitles = new Set((await Item.find().select('title')).map((i) => i.title));

  const createdItems = [];
  for (const sample of SAMPLE_ITEMS) {
    if (existingTitles.has(sample.title)) {
      // keep the run idempotent: reuse the existing document
      const found = await Item.findOne({ title: sample.title });
      if (found) createdItems.push(found);
      continue;
    }

    const { owner, ...fields } = sample;
    const item = await Item.create({
      ...fields,
      reportedBy: students[(owner - 1) % students.length]._id,
    });

    // Keep the "recently reported" ordering realistic: the driver-level update
    // bypasses Mongoose's automatic timestamps, which would otherwise stamp
    // every seeded item with today's date.
    await Item.collection.updateOne(
      { _id: item._id },
      { $set: { createdAt: fields.date } }
    );
    createdItems.push(item);
  }
  console.log(`  + items in database: ${createdItems.length}`);

  /* ---------------------------------------------------------------- */
  /* 3. Claims (only when the collection is empty)                      */
  /* ---------------------------------------------------------------- */
  const existingClaims = await Claim.countDocuments();
  if (existingClaims === 0) {
    const idCard = createdItems.find((i) => i.title.startsWith('Student ID Card'));
    const laptop = createdItems.find((i) => i.title.startsWith('Black Dell'));
    const keys = createdItems.find((i) => i.title.startsWith('Set of 3 Hostel'));
    const calculator = createdItems.find((i) => i.title.startsWith('Casio FX'));

    const claimSeeds = [
      {
        item: idCard,
        claimant: students[0], // Ananya claims her own ID card
        message:
          'That is my ID card. Roll number 23BCS1042, B.Tech CSE, second year. I can show my fee receipt and the duplicate ID request I filed last week.',
        contact: 'ananya.sharma@saiuniversity.edu.in',
        status: 'Approved',
        reviewedBy: students[2],
        reviewNote: 'Verified the roll number with the class list. Handed over at the department office.',
      },
      {
        item: laptop,
        claimant: students[1],
        message:
          'I think this might be mine - my Dell Inspiron also has a cracked bottom-right corner. But mine has a green sticker, not a blue one, so please confirm before handing it over.',
        contact: '9840000003',
        status: 'Pending',
      },
      {
        item: keys,
        claimant: students[1],
        message:
          'Found a bunch of three keys with a red tag near the sports complex changing room yesterday evening. Tag says C-214. Happy to hand them over.',
        contact: 'karthik.reddy@saiuniversity.edu.in',
        status: 'Pending',
      },
      {
        item: calculator,
        claimant: students[0],
        message:
          'This is my calculator, it has my initials K.R. on the back in white marker and the battery cover is slightly loose.',
        contact: '9840000002',
        status: 'Rejected',
        reviewedBy: students[1],
        reviewNote: 'Owner confirmed the initials are different. Item still with the finder.',
      },
    ];

    for (const seed of claimSeeds) {
      if (!seed.item) continue;
      // eslint-disable-next-line no-await-in-loop
      await Claim.create({
        item: seed.item._id,
        claimant: seed.claimant._id,
        message: seed.message,
        contact: seed.contact,
        status: seed.status,
        reviewedBy: seed.reviewedBy ? seed.reviewedBy._id : null,
        reviewedAt: seed.reviewedBy ? new Date() : null,
        reviewNote: seed.reviewNote || '',
      });
    }
    console.log(`  + claims created  : ${claimSeeds.length}`);
  } else {
    console.log(`  = claims already present (${existingClaims}), skipped`);
  }

  /* ---------------------------------------------------------------- */
  /* 4. Summary                                                        */
  /* ---------------------------------------------------------------- */
  const [itemCount, claimCount, userCount] = await Promise.all([
    Item.countDocuments(),
    Claim.countDocuments(),
    User.countDocuments(),
  ]);

  console.log('\n--------------------------------------------------------------');
  console.log(' Seed complete');
  console.log('--------------------------------------------------------------');
  console.log(` Users : ${userCount}`);
  console.log(` Items : ${itemCount}`);
  console.log(` Claims: ${claimCount}`);
  console.log('\n Demo credentials');
  console.log(`   Admin   : ${DEMO_USERS[0].email} / ${DEMO_USERS[0].password}`);
  console.log(`   Student : ${DEMO_USERS[1].email} / ${DEMO_USERS[1].password}`);
  console.log('--------------------------------------------------------------\n');

  await mongoose.connection.close();
  process.exit(0);
}

seed().catch(async (err) => {
  console.error('\nSeed failed:', err.message);
  console.error(err);
  await mongoose.connection.close().catch(() => {});
  process.exit(1);
});
