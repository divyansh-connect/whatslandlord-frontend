import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, Modal, Platform, Pressable,
  StatusBar, StyleSheet, Text, View,
} from 'react-native';
import { WebView } from 'react-native-webview';

const page = 'https://property.whatslandlord.com/communications-staging/team/';
const source = { uri: page };
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const roles = ['Property Manager', 'Co-Manager', 'Collection Manager', 'Maintenance Staff', 'Staff'];

function eligible(user) {
  if (Platform.OS !== 'android' || process.env.EXPO_PUBLIC_NUMBER_PILOT !== 'true' ||
      process.env.EXPO_PUBLIC_COMMUNICATIONS_URL !== page ||
      !user?.token || !uuid.test(user.id) || !uuid.test(user.companyId) || !roles.includes(user.role)) return false;
  const grants = Array.isArray(user.permissions)
    ? user.permissions.filter(p => typeof p?.module === 'string' && p.module.toLowerCase() === 'communication')
    : [];
  if (grants.length) return grants.every(p => (p.canView ?? p.view) === true);
  return user.role === 'Property Manager' && user.isPrimary === true;
}

// The app dashboard controls visibility only. The employee page owns its
// authentication, session and authorizations. No app credentials cross over.
export function EmployeeCommunications({user}) {
  if (!eligible(user)) return null;
  return <EmployeeEntry />;
}

function EmployeeEntry() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.launch}>
        <Text style={styles.actionText}>Phone and messages</Text>
        <Text style={styles.badge}>STAGING</Text>
      </Pressable>
      {open && <EmployeePanel onClose={() => setOpen(false)} />}
    </>
  );
}

function EmployeePanel({onClose}) {
  const [failed, setFailed] = useState(false);
  function openBrowser() {
    onClose();
    Linking.openURL(page).catch(() =>
      Alert.alert('Unable to open browser', 'Open this address in Chrome and sign in separately.\n' + page));
  }
  const fail = () => setFailed(true);
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.panel}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" style={styles.control} onPress={onClose}>
            <Text style={styles.controlText}>Close</Text>
          </Pressable>
          <Text style={styles.heading}>Team testing</Text>
          <Pressable accessibilityRole="button" style={styles.control} onPress={openBrowser}>
            <Text style={styles.controlText}>Open browser</Text>
          </Pressable>
        </View>
        <Text style={styles.notice}>
          Extension calls and test messages only. Stay on this screen during calls.
        </Text>
        {failed ? (
          <View style={styles.center}>
            <Text style={styles.heading}>Unable to load communications</Text>
            <Text style={styles.notice}>Check your connection or open the staging page in Chrome.</Text>
            <Pressable accessibilityRole="button" style={styles.control} onPress={() => setFailed(false)}>
              <Text style={styles.controlText}>Try again</Text>
            </Pressable>
          </View>
        ) : (
          <WebView
            source={source}
            applicationNameForUserAgent="WhatsLandlordEmployeeTest/1"
            style={styles.web}
            // RN WebView opens URLs outside originWhitelist in external apps.
            // Keep all requests inside the decision callback and allow one URL.
            originWhitelist={['*']}
            onShouldStartLoadWithRequest={request => request.url === page}
            onNavigationStateChange={state => { if (state.url !== page) fail(); }}
            onOpenWindow={() => {}}
            setSupportMultipleWindows
            javaScriptCanOpenWindowsAutomatically={false}
            allowFileAccess={false}
            allowFileAccessFromFileURLs={false}
            allowUniversalAccessFromFileURLs={false}
            mixedContentMode="never"
            geolocationEnabled={false}
            webviewDebuggingEnabled={false}
            cacheEnabled={false}
            cacheMode="LOAD_NO_CACHE"
            saveFormDataDisabled
            sharedCookiesEnabled={false}
            thirdPartyCookiesEnabled={false}
            domStorageEnabled={true}
            mediaPlaybackRequiresUserAction={false}
            startInLoadingState
            renderLoading={() => <View style={styles.center}><ActivityIndicator accessibilityLabel="Loading communications" /></View>}
            onHttpError={({nativeEvent}) => { if (nativeEvent.url === page) fail(); }}
            onRenderProcessGone={fail}
            onError={fail}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  launch: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8,
    marginHorizontal: 16, marginVertical: 6, borderRadius: 12, paddingHorizontal: 16,
    paddingVertical: 14, backgroundColor: '#173f68' },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 16, flexShrink: 1 },
  badge: { color: '#b2eee1', fontWeight: '700', fontSize: 11, letterSpacing: 1 },
  panel: { flex: 1, backgroundColor: '#fff', paddingTop: StatusBar.currentHeight || 24, paddingBottom: 40 },
  header: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8 },
  heading: { color: '#17334c', fontWeight: '700', fontSize: 16, textAlign: 'center' },
  control: { paddingHorizontal: 10, minHeight: 48, justifyContent: 'center' },
  controlText: { color: '#135c9d', fontSize: 15, fontWeight: '600' },
  notice: { color: '#435669', fontSize: 13, lineHeight: 18, marginHorizontal: 16, marginBottom: 10, marginTop: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  web: { flex: 1 },
});
