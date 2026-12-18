const { getDefaultConfig } = require('expo/metro-config');

// Validate direct Metro exports as well as the EAS pre-install hook.
require('./scripts/check-staging.cjs')(process.env);
const config = getDefaultConfig(__dirname);

// Metro inlines these public values. Separate the transform caches so a
// back-to-back profile or API host change cannot reuse the previous bundle.
const buildInputs = [
  process.env.EXPO_PUBLIC_API_URL,
  process.env.EXPO_PUBLIC_NUMBER_PILOT,
  process.env.EXPO_PUBLIC_COMMUNICATIONS_URL,
];
config.cacheVersion += '-' + require('node:crypto').createHash('sha256')
  .update(JSON.stringify(buildInputs)).digest('hex');

// Limit worker threads to prevent V8 heap exhaustion and DataCloneError in Node 22
config.maxWorkers = 2;

module.exports = config;
