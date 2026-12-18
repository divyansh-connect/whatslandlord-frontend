'use strict';
// The Android WebView in 13.16.1 automatically grants previously granted
// RECORD_AUDIO to every origin. Pin both the frame and its current top page,
// including when the permission dialog returns after a navigation.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const check = require('./check-staging.cjs');
const sourceFile = 'node_modules/react-native-webview/android/src/main/java/com/reactnativecommunity/webview/RNCWebChromeClient.java';
const pinned = '1ea2ec6741bf0367fc4f2c9cbff2c48ede62fda8a4867988471d8eb85fb0c7ab';

const navigationFile = sourceFile.replace('RNCWebChromeClient.java', 'RNCWebViewClient.java');
function guardedSource(raw) {
  const src = raw.replace(/\r\n/g, '\n');
  if (createHash('sha256').update(src).digest('hex') !== pinned)
    throw Error('Unexpected WebView source. Review microphone permissions before building.');

  const guard = `    private boolean isEmployeeAudioOrigin(PermissionRequest request) {
        Uri origin = request.getOrigin();
        return origin != null
            && "https".equals(origin.getScheme())
            && "property.whatslandlord.com".equals(origin.getHost())
            && (origin.getPort() == -1 || origin.getPort() == 443)
            && request.getResources().length == 1
            && mWebView != null && mWebView.isShown()
            && mWebView.getSettings().getUserAgentString().endsWith(" WhatsLandlordEmployeeTest/1")
            && "https://property.whatslandlord.com/communications-staging/team/".equals(mWebView.getUrl());
    }

`;
  const start = '    @Override\n    public void onPermissionRequest(final PermissionRequest request) {';
  const grant = 'permissionRequest.grant(grantedPermissions.toArray(new String[0]));';
  if (!src.includes(start) || !src.includes(grant)) throw Error('WebView permission hooks missing');
  return src.replace(start, guard + start + `
        if (java.util.Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                && !isEmployeeAudioOrigin(request)) {
            request.deny();
            return;
        }`).replace(grant, `if (grantedPermissions.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    && !isEmployeeAudioOrigin(permissionRequest)) {
                permissionRequest.deny();
            } else {
                ${grant}
            }`);
}

// The default JS navigation callback allows navigation if the JS thread
// stalls. Enforce the same URL synchronously for the marked pilot view.
function restrictNavigation(raw) {
  const source = raw.replace(/\r\n/g, '\n');
  const method = 'public boolean shouldOverrideUrlLoading(WebView view, String url) {';
  if (createHash('sha256').update(source).digest('hex') !==
    'e13c0e1d6cad297fc5cea7db1449af1415495285a3fc33585a1a04339ee667a2' || !source.includes(method))
    throw Error('Unexpected WebView source. Review navigation before building.');
  return source.replace(method, method + '\n' +
    '        if (view.getSettings().getUserAgentString().endsWith(" WhatsLandlordEmployeeTest/1")) {\n' +
    '            return !"https://property.whatslandlord.com/communications-staging/team/".equals(url);\n' +
    '        }');
}

function prepare(env, root) {
  if (env.EAS_BUILD_PROFILE !== 'communications-staging' || env.EAS_BUILD_PLATFORM !== 'android') return;
  check(env);
  patch(path.join(root, navigationFile), restrictNavigation);
  patch(path.join(root, sourceFile), guardedSource);
}

function patch(file, transform) {
  const source = fs.readFileSync(file, 'utf8');
  const originalCopy = file + '.original';
  const saved = fs.existsSync(originalCopy);
  const next = transform(saved ? fs.readFileSync(originalCopy, 'utf8') : source);
  if (saved && source !== next) throw Error('Staging WebView source has changed. Reinstall pinned dependencies.');
  if (!saved) {
    fs.writeFileSync(originalCopy, source, {flag: 'wx'});
    fs.writeFileSync(file, next);
  }
}
module.exports = { prepare, sourceFile, navigationFile };
if (require.main === module) prepare(process.env, path.resolve(__dirname, '..'));
