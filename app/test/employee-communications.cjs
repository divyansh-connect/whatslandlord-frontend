'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const React = require('react');
const root = path.resolve(__dirname, '..');
const legacy = 'https://property.whatslandlord.com/communications-staging/';
const url = 'https://property.whatslandlord.com/communications-staging/team/';
const profile = 'communications-staging';
const env = {
  ...require('../eas.json').build[profile].env,
  EAS_BUILD_PROFILE: profile, EAS_BUILD_PLATFORM: 'android',
  EXPO_PUBLIC_API_URL: 'https://api-staging.example.org/api/v1',
};
const pilotUser = {
  id: '11111111-1111-4111-8111-111111111111',
  companyId: '22222222-2222-4222-8222-222222222222',
  token: 'test-credential-never-shared',
  role: 'Property Manager', isPrimary: true,
};
const grant = {module:'Communication', canView:true};
const code = require('@babel/core').transformFileSync(path.join(root, 'src/components/EmployeeCommunications.jsx'), {
  configFile: false, babelrc: false,
  plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
}).code;

// Execute the real JSX handlers with local native controls and deterministic
// state slots. This test never loads a remote URL or requests actual audio.
function harness(overrides = {}, platform = 'android') {
  const opens = [], state = [];
  let i;
  const native = { Linking: {openURL: async value=>opens.push(value)},
    StyleSheet:{create:s=>s}, Platform:{OS:platform}, StatusBar:{currentHeight:32},
    ActivityIndicator:'Spinner',Alert:{alert:assert.fail}, Pressable:'Pressable',
    Modal:'Modal',Text:'Text',View:'View' };
  const packages = {
    'react-native': native, 'react-native-webview': { WebView:'WebView' },
    react: { __esModule:true, default:React, useState(initial) {
      const slot=i++;
      if (state[slot]===undefined) state[slot]=initial;
      return [state[slot],value=>{state[slot]=value}];
    } },
  };
  const compiled = {};
  require('node:vm').compileFunction(code, ['exports','require','process'])(
    compiled, key=>{assert.ok(packages[key]);return packages[key];}, {env:{...env,...overrides}});
  function render(user=pilotUser) {
    const items=[];
    i=0;
    function visit(node) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!React.isValidElement(node)) return;
      if (typeof node.type==='function') return visit(node.type(node.props));
      items.push(node);
      visit(node.props.children);
    }
    visit(compiled.EmployeeCommunications({user}));
    return items;
  }
  function nodes(type, user) {return render(user).filter(node=>node.type===type).map(node=>node.props)}
  function button(i=0) {return nodes('Pressable')[i].onPress()}
  return {render,nodes,button,opens};
}

test('Only the pilot Android build exposes the staff entry', () => {
  for(const vars of [{EXPO_PUBLIC_NUMBER_PILOT:'false'}, {EXPO_PUBLIC_COMMUNICATIONS_URL:undefined},
    {EXPO_PUBLIC_COMMUNICATIONS_URL:legacy}, {EXPO_PUBLIC_COMMUNICATIONS_URL:url.slice(0,-1)},
    {EXPO_PUBLIC_COMMUNICATIONS_URL:url+'elsewhere'}, {EXPO_PUBLIC_COMMUNICATIONS_URL:url.replace('https:', 'http:')}])
    assert.equal(harness(vars).render().length,0);
  for(const os of ['ios','web']) assert.equal(harness({},os).render().length,0);
  const h=harness();
  assert.equal(h.nodes('Pressable').length,1);
  assert.ok(h.nodes('Text').some(t => t.children === 'Phone and messages'));
  assert.ok(h.nodes('Text').every(t => !/fax/i.test(String(t.children))));
  assert.equal(h.nodes('WebView').length,0);
});

test('Explicit permissions and company scope control visibility, including revocation', () => {
  const h=harness();
  for(const role of ['Tenant','Owner','Resident','Vendor','Super Admin','Unknown',null]) {
    assert.equal(h.render({...pilotUser,role,permissions:[grant]}).length,0);
  }
  for(const role of ['Co-Manager','Collection Manager','Maintenance Staff','Staff','Property Manager']) {
    const u={...pilotUser, role, isPrimary:false};
    assert.equal(h.render(u).length,0);
    assert.equal(h.nodes('Pressable',{...u,permissions:[grant]}).length,1);
    assert.equal(h.render({...u,permissions:[{module:'Communication',canView:'false'}]}).length,0);
    assert.equal(h.render({...u,permissions:[grant,{...grant,canView:false}]}).length,0);
  }
  h.button();
  for(const patch of [{token:''},{companyId:null},{id:'invalid'},{permissions:[{...grant,canView:false}]}])
    assert.equal(h.render({...pilotUser,...patch}).length,0);
  const main = fs.readFileSync(path.join(root,'src/App.jsx'),'utf8');
  assert.ok(main.includes('key={JSON.stringify([user?.companyId, user?.id, user?.role])}'));
});

test('Pinned URL, external navigation blocked, separate credentials, audio and storage', () => {
  const h=harness();
  h.button();
  const [w]=h.nodes('WebView');
  assert.deepEqual(w.source,{uri:url});
  assert.ok(!JSON.stringify(w).includes(pilotUser.token));
  for(const prop of ['onMessage','injectedJavaScript','injectedJavaScriptBeforeContentLoaded','injectedJavaScriptObject'])
    assert.equal(w[prop],undefined);
  for(const prop of ['allowFileAccess','allowFileAccessFromFileURLs','allowUniversalAccessFromFileURLs',
    'geolocationEnabled','thirdPartyCookiesEnabled','sharedCookiesEnabled','cacheEnabled','webviewDebuggingEnabled',
    'javaScriptCanOpenWindowsAutomatically','mediaPlaybackRequiresUserAction']) assert.equal(w[prop],false);
  assert.equal(w.saveFormDataDisabled,true);
  assert.equal(w.domStorageEnabled,true);
  assert.equal(w.mixedContentMode,'never');
  assert.equal(w.onShouldStartLoadWithRequest({url}),true);
  for(const v of [legacy,url.slice(0,-1),url+'api/me','https://property.whatslandlord.com/','file:///secret','intent://external',
    url+'?extra',url+'#redirect','https://property.whatslandlord.com.fake.invalid/communications-staging/']) {
    assert.equal(w.onShouldStartLoadWithRequest({url:v}),false);
    w.onOpenWindow({nativeEvent:{targetUrl:v}});
  }
  assert.equal(h.opens.length,0);
  w.onNavigationStateChange({url:legacy});
  assert.equal(h.nodes('WebView').length,0);
});

test('Back, close, HTTP failure, process exit and explicit browser handoff', () => {
  for(const action of ['back','close','http','error','exit','browser']) {
    const h=harness();
    h.button();
    const [w]=h.nodes('WebView');
    if(action==='back') h.nodes('Modal')[0].onRequestClose();
    if(action==='close') h.button(1);
    if(action==='browser') h.button(2);
    if(action==='http') w.onHttpError({nativeEvent:{url}});
    if(action==='error') w.onError();
    if(action==='exit') w.onRenderProcessGone();
    assert.equal(h.nodes('WebView').length,0);
    assert.deepEqual(h.opens,action==='browser'?[url]:[]);
  }
});

test('Only staging Android gets an audio guard and mic declaration', () => {
  const { prepare, sourceFile, navigationFile } = require('../scripts/prepare-staging-webview.cjs');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wl-staff-view-'));
  try {
    const file=path.join(tmp,sourceFile), nav=path.join(tmp,navigationFile);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    for(const f of [sourceFile,navigationFile]) fs.copyFileSync(path.join(root,f),path.join(tmp,f));
    const before=fs.readFileSync(file,'utf8');
    for(const EAS_BUILD_PROFILE of ['development','preview','production'])
      prepare({EAS_BUILD_PROFILE,EAS_BUILD_PLATFORM:'android'},tmp);
    prepare({...env,EAS_BUILD_PLATFORM:'ios'},tmp);
    assert.equal(fs.readFileSync(file,'utf8'),before);
    assert.throws(()=>prepare({...env,EXPO_PUBLIC_COMMUNICATIONS_URL:'http://wrong'},tmp));
    prepare(env,tmp);
    prepare(env,tmp);
    const after=fs.readFileSync(file,'utf8');
    assert.match(after,/isEmployeeAudioOrigin\(request\)/);
    assert.match(after,/isEmployeeAudioOrigin\(permissionRequest\)/);
    const javaNavigation = fs.readFileSync(nav,'utf8');
    assert.ok(after.includes('"'+url+'".equals(mWebView.getUrl())'));
    assert.ok(javaNavigation.includes('return !"'+url+'".equals(url);'));
    for(const code of [after,javaNavigation]) assert.ok(!code.includes('"'+legacy+'"'));
    fs.appendFileSync(file,'// mutated');
    assert.throws(()=>prepare(env,tmp));
    const read = name=>fs.readFileSync(path.join(root,'android/app',name),'utf8');
    assert.doesNotMatch(read('src/main/AndroidManifest.xml'), /RECORD_AUDIO/);
    assert.doesNotMatch(read('src/main/AndroidManifest.xml'), /MODIFY_AUDIO_SETTINGS/);
    assert.match(read('src/communicationsStaging/AndroidManifest.xml'), /RECORD_AUDIO/);
    assert.match(read('src/communicationsStaging/AndroidManifest.xml'), /MODIFY_AUDIO_SETTINGS/);
    assert.doesNotMatch(read('src/communicationsStaging/AndroidManifest.xml'), /CAMERA/);
    assert.ok(read('build.gradle').includes("'"+url+"'"));
    assert.match(read('build.gradle'), /System.getenv\('EAS_BUILD_PROFILE'\) == 'communications-staging'/);
  } finally {fs.rmSync(tmp,{recursive:true,force:true})}
});

test('Metro cache identities change for each inlined staging input', () => {
  const config = require.resolve('../metro.config.js');
  const before = {...process.env};
  function version(extra) {
    Object.assign(process.env, env, extra);
    delete require.cache[config];
    return require(config).cacheVersion;
  }
  try {
    const pilot = version({});
    assert.equal(version({}), pilot);
    assert.notEqual(version({EXPO_PUBLIC_API_URL:'https://api-staging-2.example.org/api/v1'}), pilot);
    assert.throws(()=>version({EXPO_PUBLIC_COMMUNICATIONS_URL:legacy}));
    assert.throws(()=>version({EXPO_PUBLIC_API_URL:'https://whatslandlord-backend-production.up.railway.app/api/v1'}));
    assert.throws(()=>version({EXPO_PUBLIC_API_URL:''}));
    assert.throws(()=>version({EXPO_PUBLIC_NUMBER_PILOT:'false'}));
  } finally {
    for (const name of Object.keys(env)) {
      if (before[name] === undefined) delete process.env[name];
      else process.env[name] = before[name];
    }
    delete require.cache[config];
  }
});
