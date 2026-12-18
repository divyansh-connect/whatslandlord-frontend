const assert = require('node:assert/strict');
const check = require('../scripts/check-staging.cjs');
const profile = 'communications-staging';
const config = require('../eas.json').build[profile];
assert.equal(config.android.buildType, 'apk');
assert.equal(config.distribution, 'internal');
const target = 'https://property.whatslandlord.com/communications-staging/team/';
assert.equal(config.env.EXPO_PUBLIC_COMMUNICATIONS_URL,target);
assert.equal(config.environment,'preview');
const env = {...config.env, EAS_BUILD_PROFILE:profile, EXPO_PUBLIC_API_URL:'https://api-staging.example.org/api/v1'};
check(env);
for(const wrong of [target.replace('team/',''),target.slice(0,-1),target+'?tab=1',target+'#voice',target+'other/'])
  assert.throws(()=>check({...env,EXPO_PUBLIC_COMMUNICATIONS_URL:wrong}));
check({EAS_BUILD_PROFILE:'production'});
assert.throws(()=>check({EAS_BUILD_PROFILE:'preview',EXPO_PUBLIC_COMMUNICATIONS_URL:env.EXPO_PUBLIC_COMMUNICATIONS_URL}));
assert.throws(()=>check({...env,EXPO_PUBLIC_COMMUNICATIONS_URL:'https://untrusted.example.org/communications-staging/'}));
assert.throws(()=>check({...env,EXPO_PUBLIC_COMMUNICATIONS_URL:undefined}));
assert.throws(()=>check({...env,EXPO_NO_DOTENV:'0'}));
for (const url of [undefined,'http://staging.example.org/api/v1','https://staging.invalid/api/v1',
  'https://production.example.org/api/v1','https://staging.example.org/api/v1/',
  'https://staging.example.org/api/v1?x','https://staging.example.org@production.example.org/api/v1',
  'https://staging..org/api/v1']) assert.throws(()=>check({...env,EXPO_PUBLIC_API_URL:url}));
assert.throws(()=>check({...env,EAS_BUILD_PROFILE:'production'}));
assert.throws(()=>check({...env,EXPO_PUBLIC_NUMBER_PILOT:'false'}));
console.log('Staging build configuration checks passed');
