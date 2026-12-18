'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname,'..');
const read = file => fs.readFileSync(path.join(root,file),'utf8');
const profile = 'communications-staging';
const normal = 'com.essencedivine.whatslandlord';
const config = require('../eas.json').build;

test('Only the staging profile requests the isolated Android variant', () => {
  const command = ':app:assembleCommunicationsStagingRelease';
  assert.equal(config[profile].android.gradleCommand, command);
  for (const other of ['production','preview','development'])
    assert.notEqual(config[other].android?.gradleCommand, command);
  const base = require('../app.json').expo;
  const getConfig = require('../app.config.js');
  for (const name of ['production','preview','development',profile]) {
    process.env.EAS_BUILD_PROFILE = name;
    const exp = getConfig({config:base});
    assert.equal(exp.android.package, name===profile ? normal+'.staging' : normal);
    assert.equal(exp.ios.bundleIdentifier,normal);
    assert.equal(base.android.package,normal);
  }
});

test('The staging variant requires native preflight, its own ID and no debug fallback', () => {
  const gradle = read('android/app/build.gradle');
  assert.ok(gradle.includes("applicationId '"+normal+"'"));
  assert.match(gradle,/if \(isCommunicationsStaging\)\s*\{[\s\S]*?scripts\/check-staging\.cjs/);
  assert.match(gradle,/if \(isCommunicationsStaging\)\s*\{[^}]*productFlavors\s*\{\s*communicationsStaging\s*\{/);
  assert.match(gradle,/applicationIdSuffix '\.staging'/);
  assert.match(gradle,/release\s*\{[^}]*if \(!isCommunicationsStaging\)\s*\{\s*signingConfig signingConfigs\.debug\s*\}/);
  const check = require('../scripts/check-staging.cjs');
  for (const bad of [undefined,'https://whatslandlord-backend-production.up.railway.app/api/v1',
    'https://staging.whatsland-backend-production.up.railway.app/api/v1']) {
    assert.throws(()=>check({...config[profile].env,EAS_BUILD_PROFILE:profile,EXPO_PUBLIC_API_URL:bad}));
  }
});

test('Android can block production traffic even when JS environment values are missing', () => {
  const dir = 'android/app/src/communicationsStaging/';
  const manifest = read(dir+'AndroidManifest.xml');
  assert.match(manifest, /android:networkSecurityConfig="@xml\/communications_staging_security"/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  const security = read(dir+'res/xml/communications_staging_security.xml');
  const sources=['api/client.js','store/useStore.js','components/CompanySignupModal.jsx','screens/InvoicesScreen.jsx'];
  const hosts = new Set(sources.flatMap(s=>read('src/'+s).match(/[\w-]+-production[\w-]*\.up\.railway\.app/g)));
  assert.equal(hosts.size,3);
  for (const host of hosts) assert.ok(security.includes('includeSubdomains="true">'+host+'</domain>'));
  assert.match(security,/<trust-anchors\s*\/>/);
  assert.doesNotMatch(read('android/app/src/main/AndroidManifest.xml'), /communications_staging_security/);
});
