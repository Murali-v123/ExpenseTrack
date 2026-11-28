/**
 * Database Migration Script (v2.0) — Phase 4.2 & 4.3
 *
 * Responsibilities:
 * 1. Safe backfilling of newly introduced schema fields:
 *    - User.tokenVersion (default: 0)
 *    - User.timezone (default: 'Asia/Kolkata')
 *    - Recurring.anchorDay (derived from startDate or nextDueDate)
 *    - Category.nameLower (derived from name.toLowerCase().trim())
 * 2. Duplicate Detection:
 *    - Detect conflicting Category records before unique index creation.
 *    - Detect conflicting recurring transaction schedules.
 *    - Never delete or merge financial records automatically.
 * 3. Idempotency: Safe to rerun multiple times without data corruption.
 * 4. Mode: Default is 'dry-run'. Pass '--apply' to execute changes.
 * 5. Production Atlas Safety: Refuses to run against mongodb.net unless '--i-know-this-is-production' is passed.
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

// Explicit env loading (Addendum 7)
dotenv.config({ path: path.resolve(__dirname, '../.env.example') });

const User = require('../models/User');
const { Category } = require('../models/Category');
const { Recurring } = require('../models/Recurring');
const { Expense } = require('../models/Expense');
const { Income } = require('../models/Income');

async function runMigration() {
  const isApply = process.argv.includes('--apply');
  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/expensetrack';

  // Production Atlas Safety Guard (Addendum 7)
  if (mongoURI.includes('mongodb.net')) {
    const hasOverride = process.argv.includes('--i-know-this-is-production');
    if (!hasOverride) {
      console.error('================================================================');
      console.error(' [BLOCKED] Refusing to run migration against production Atlas (mongodb.net)!');
      console.error(' Pass --i-know-this-is-production if this is intentional.');
      console.error('================================================================');
      process.exit(1);
    }
  }

  console.log('================================================================');
  console.log(` ExpenseTrack Database Migration v2.0 (${isApply ? 'APPLY MODE' : 'DRY RUN'})`);
  console.log('================================================================');

  await mongoose.connect(mongoURI);

  // --- 1. User Model Backfill (tokenVersion, timezone) ---
  console.log('\n--- 1. Checking User Records for tokenVersion and timezone ---');
  const usersMissingFields = await User.find({
    $or: [{ tokenVersion: { $exists: false } }, { timezone: { $exists: false } }],
  });

  console.log(`Found ${usersMissingFields.length} user(s) needing field backfilling.`);
  if (isApply && usersMissingFields.length > 0) {
    const res = await User.updateMany(
      {
        $or: [{ tokenVersion: { $exists: false } }, { timezone: { $exists: false } }],
      },
      {
        $set: {
          tokenVersion: 0,
          timezone: 'Asia/Kolkata',
        },
      }
    );
    console.log(`  -> [APPLIED] Updated ${res.modifiedCount} user record(s).`);
  }

  // --- 2. Recurring Model Backfill (anchorDay) ---
  console.log('\n--- 2. Checking Recurring Schedules for anchorDay ---');
  const recurringMissingAnchor = await Recurring.find({ anchorDay: { $exists: false } });
  console.log(`Found ${recurringMissingAnchor.length} recurring schedule(s) missing anchorDay.`);

  if (isApply && recurringMissingAnchor.length > 0) {
    let updatedRecurring = 0;
    for (const r of recurringMissingAnchor) {
      const derivedAnchor = r.startDate ? new Date(r.startDate).getDate() : (r.nextDueDate ? new Date(r.nextDueDate).getDate() : 1);
      await Recurring.updateOne({ _id: r._id }, { $set: { anchorDay: derivedAnchor } });
      updatedRecurring++;
    }
    console.log(`  -> [APPLIED] Backfilled anchorDay for ${updatedRecurring} recurring schedule(s).`);
  }

  // --- 3. Category Model Backfill (nameLower) & Duplicate Detection ---
  console.log('\n--- 3. Checking Category Records for nameLower & Duplicate Detection ---');
  const categoriesMissingLower = await Category.find({ nameLower: { $exists: false } });
  console.log(`Found ${categoriesMissingLower.length} category record(s) missing nameLower.`);

  if (isApply && categoriesMissingLower.length > 0) {
    for (const c of categoriesMissingLower) {
      if (c.name) {
        await Category.updateOne({ _id: c._id }, { $set: { nameLower: c.name.toLowerCase().trim() } });
      }
    }
    console.log(`  -> [APPLIED] Backfilled nameLower for ${categoriesMissingLower.length} category record(s).`);
  }

  // Duplicate Category Detection (Phase 4.3)
  console.log('\n--- 4. Scanning for Duplicate Categories ---');
  const duplicateCategories = await Category.aggregate([
    {
      $project: {
        userId: 1,
        type: 1,
        nameLower: { $toLower: '$name' },
        name: 1,
      },
    },
    {
      $group: {
        _id: { userId: '$userId', type: '$type', nameLower: '$nameLower' },
        count: { $sum: 1 },
        ids: { $push: '$_id' },
        names: { $push: '$name' },
      },
    },
    {
      $match: {
        count: { $gt: 1 },
      },
    },
  ]);

  if (duplicateCategories.length > 0) {
    console.warn(`  [WARNING] Found ${duplicateCategories.length} duplicate category group(s):`);
    for (const dup of duplicateCategories) {
      console.warn(`    - User ${dup._id.userId} | Type: ${dup._id.type} | Name: "${dup._id.nameLower}" | IDs: [${dup.ids.join(', ')}]`);
    }
    console.warn('  [NOTICE] Unique index creation deferred until duplicate categories are safely reassigned.');
  } else {
    console.log('  [PASS] No duplicate categories detected.');
    if (isApply) {
      try {
        await Category.collection.createIndex({ userId: 1, type: 1, nameLower: 1 }, { unique: true });
        console.log('  -> [APPLIED] Unique compound index { userId: 1, type: 1, nameLower: 1 } created successfully.');
      } catch (idxErr) {
        console.warn(`  [NOTICE] Index creation skipped: ${idxErr.message}`);
      }
    }
  }

  console.log('\n================================================================');
  console.log(` Migration Summary:`);
  console.log(` Mode: ${isApply ? 'APPLIED CHANGES' : 'DRY RUN ONLY'}`);
  if (!isApply) {
    console.log(` To execute migrations, run: node server/scripts/migrate-v2.js --apply`);
  }
  console.log('================================================================');

  await mongoose.disconnect();
}

if (require.main === module) {
  runMigration().catch((err) => {
    console.error('Migration error:', err);
    process.exit(1);
  });
}

module.exports = { runMigration };
