require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

// Imports a food dataset (default data/foods.json, built by scripts/build-foods.js) into the "foods" collection.
//
//   node seed-foods.js                              upsert by foodId: updates dataset rows,
//                                                   keeps foods added from the admin console
//   node seed-foods.js --file other.json            same, from another file
//   node seed-foods.js --units-only                 set only servingUnit on foods already there;
//                                                   nutrients, admin edits and other foods stay as they are
//                                                   (add --dry-run to count without writing)
//   node seed-foods.js --new-only                   insert dataset foods the database doesn't have;
//                                                   existing foods are not touched (--dry-run works too)
//   node seed-foods.js --replace --yes              delete EVERY food first, then insert
//   node seed-foods.js --collection foods_v2
//                                                   write to another collection, leaving
//                                                   "foods" untouched (switch over later)
//
// --replace also removes admin-added foods, so it refuses to run without --yes.

const argv = process.argv.slice(2);
const flagValue = (flag, example) => {
  const i = argv.indexOf(flag);
  if (i === -1) return null;
  if (!argv[i + 1] || argv[i + 1].startsWith('--')) {
    console.error(`❌ ${flag} needs a value, e.g. ${flag} ${example}`);
    process.exit(1);
  }
  return argv[i + 1];
};
const fileArg = flagValue('--file', 'data/foods.json');
const SOURCE_FILE = fileArg ? path.resolve(process.cwd(), fileArg) : path.join(__dirname, 'data', 'foods.json');
const COLLECTION_NAME = flagValue('--collection', 'foods_v2') || 'foods';
if (!/^[A-Za-z][\w-]{0,63}$/.test(COLLECTION_NAME)) {
  console.error(`❌ invalid collection name: ${COLLECTION_NAME}`);
  process.exit(1);
}

const args = new Set(argv);
const replaceAll = args.has('--replace');
const unitsOnly = args.has('--units-only');
const newOnly = args.has('--new-only');
const dryRun = args.has('--dry-run');

const foodSchema = new mongoose.Schema({}, { strict: false }); // accept any shape
const Food = mongoose.model('Food', foodSchema, COLLECTION_NAME);

(async () => {
  try {
    if (dryRun && !unitsOnly && !newOnly) throw new Error('--dry-run works only with --units-only or --new-only.');
    if ([unitsOnly, newOnly, replaceAll].filter(Boolean).length > 1) throw new Error('--units-only, --new-only and --replace cannot be combined.');
    if (replaceAll && !args.has('--yes')) {
      throw new Error('--replace deletes every food, including ones added in the admin console. Re-run with --replace --yes to confirm.');
    }

    console.log(`--- Reading dataset file: ${path.relative(process.cwd(), SOURCE_FILE) || SOURCE_FILE} ---`);
    const data = JSON.parse(fs.readFileSync(SOURCE_FILE, 'utf-8'));
    if (!Array.isArray(data)) {
      throw new Error('Dataset file must contain a JSON array of objects');
    }
    const missingId = data.filter((food) => food.foodId == null || String(food.foodId).trim() === '');
    if (missingId.length) throw new Error(`${missingId.length} records have no foodId`);
    const ids = data.map((food) => String(food.foodId));
    const repeated = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
    if (repeated.length) throw new Error(`foodId used more than once: ${repeated.slice(0, 10).join(', ')}`);
    console.log(`Found ${data.length} records to import`);

    console.log('--- Connecting to MongoDB ---');
    await mongoose.connect(process.env.MONGODB_URI, {
      dbName: process.env.MONGODB_DB_NAME || 'caltrack',
      serverSelectionTimeoutMS: 10000,
    });
    console.log('✅ Connected');

    if (newOnly) {
      const existing = new Set((await Food.find({}, { foodId: 1 }).lean()).map((food) => String(food.foodId)));
      const missing = data.filter((food) => !existing.has(String(food.foodId)));
      console.log(`"${COLLECTION_NAME}": ${existing.size} foods, ${missing.length} new: ${missing.slice(0, 20).map((food) => `${food.foodId} ${food.nameTh}`).join('; ') || '-'}`);
      if (!dryRun && missing.length) {
        const result = await Food.insertMany(missing.map((food) => ({ ...food, foodId: String(food.foodId) })), { ordered: false });
        console.log(`✅ Inserted ${result.length} foods into "${COLLECTION_NAME}"`);
      }
    } else if (unitsOnly) {
      const units = data.filter((food) => food.servingUnit);
      const existing = await Food.find({}, { foodId: 1, servingUnit: 1 }).lean();
      const byId = new Map(existing.map((food) => [String(food.foodId), food]));
      const present = units.filter((food) => byId.has(String(food.foodId)));
      const changed = present.filter((food) => JSON.stringify(byId.get(String(food.foodId)).servingUnit) !== JSON.stringify(food.servingUnit));
      console.log(`"${COLLECTION_NAME}": ${existing.length} foods, ${present.length} in the dataset, ${changed.length} need a new servingUnit, ${units.length - present.length} dataset foods are not in the database`);
      if (!dryRun && changed.length) {
        const result = await Food.bulkWrite(changed.map((food) => ({
          updateOne: { filter: { foodId: String(food.foodId) }, update: { $set: { servingUnit: food.servingUnit } } },
        })), { ordered: false });
        console.log(`✅ servingUnit set on ${result.modifiedCount} foods`);
      }
    } else if (replaceAll) {
      const deleted = await Food.deleteMany({});
      console.log(`Cleared ${deleted.deletedCount} existing records in "${COLLECTION_NAME}"`);
      const result = await Food.insertMany(data, { ordered: false });
      console.log(`✅ Inserted ${result.length} records into "${COLLECTION_NAME}"`);
    } else {
      const result = await Food.bulkWrite(
        data.map((food) => ({
          replaceOne: {
            filter: { foodId: String(food.foodId) },
            replacement: { ...food, foodId: String(food.foodId) },
            upsert: true,
          },
        })),
        { ordered: false }
      );
      console.log(`✅ Upserted "${COLLECTION_NAME}": ${result.upsertedCount} new, ${result.modifiedCount} updated, ${result.matchedCount - result.modifiedCount} unchanged`);
    }

    await mongoose.disconnect();
    console.log('--- Done ---');
  } catch (err) {
    console.error('❌ Import failed:', err.message);
    process.exit(1);
  }
})();
