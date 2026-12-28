import { Alert, Linking, Platform } from 'react-native';

const LINPHONE_ANDROID_PACKAGE = 'org.linphone';
const LINPHONE_PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=org.linphone';
const LINPHONE_APP_STORE_URL = 'https://apps.apple.com/app/linphone/id360065638';
const LINPHONE_OFFICIAL_DOWNLOAD_URL = 'https://www.linphone.org/en/download/';

/**
 * Opens the installed Linphone app cleanly (without passing any SIP/dial address).
 * If Linphone is unavailable, prompts the user to install it with official links.
 * User stays logged in to WhatsLandlord upon returning.
 */
export const openLinphoneApp = async () => {
  try {
    if (Platform.OS === 'android') {
      // Launch Linphone's main activity directly so it does NOT try to parse a URI as a call address
      await Linking.openURL(
        `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${LINPHONE_ANDROID_PACKAGE};end`
      );
      return;
    }

    if (Platform.OS === 'ios') {
      await Linking.openURL('linphone:');
      return;
    }
  } catch {
    // Fall through to install prompt
  }

  const storeUrl =
    Platform.OS === 'ios'
      ? LINPHONE_APP_STORE_URL
      : Platform.OS === 'android'
      ? LINPHONE_PLAY_STORE_URL
      : LINPHONE_OFFICIAL_DOWNLOAD_URL;

  Alert.alert(
    'Linphone Not Installed',
    'Please install the Linphone app to make and receive voice calls.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Official Website',
        onPress: () => Linking.openURL(LINPHONE_OFFICIAL_DOWNLOAD_URL).catch(() => {}),
      },
      {
        text: 'Install Linphone',
        onPress: () => Linking.openURL(storeUrl).catch(() => Linking.openURL(LINPHONE_OFFICIAL_DOWNLOAD_URL)),
      },
    ]
  );
};
