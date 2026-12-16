const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { importData, seedAccounts } = require('../feature1/import');

async function main() {
  if (process.env.NODE_ENV === 'production') throw new Error('Demo setup is disabled in production.');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
  await importData();
  await seedAccounts(process.env.DEMO_ACCOUNT_PASSWORD || crypto.randomBytes(32).toString('hex'));
  console.log('Synthetic demo accounts are ready for all six roles, including 30 judges. Existing accounts and passwords were preserved.');
}
main().catch(() => {
  console.error('Demo setup could not finish. Check that the configured MongoDB replica set is reachable and the validated dataset is available.');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
