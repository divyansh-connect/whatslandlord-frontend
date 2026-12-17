import React, { useState } from 'react';
import {
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore, useThemeStore } from '../store/useStore';
import { useThemeColors } from '../theme';
import UpgradePlanModal from './UpgradePlanModal';

/**
 * Full-screen lock wall on Trial/Plan expiration and compact banner during 1-week grace period.
 * Automatically unlocks the portal immediately after verified Authorize.Net upgrade payment.
 */
export default function SubscriptionGuardModal() {
  const { user, logout } = useAuthStore();
  const { theme } = useThemeStore();
  const isDarkMode = theme === 'dark';
  const colors = useThemeColors();

  const [showUpgrade, setShowUpgrade] = useState(false);

  if (!user || user.role === 'Super Admin') {
    return null;
  }

  const rawPlanType = String(
    user.planType || (String(user.planName || '').toLowerCase().includes('trial') ? 'FREE_TRIAL' : '')
  ).toUpperCase();
  const endStr = user.planEndsAt || user.trialEndsAt;
  const endMs = endStr ? new Date(endStr).getTime() : NaN;
  const isFreeTrialClientExpired = rawPlanType === 'FREE_TRIAL' && !Number.isNaN(endMs) && Date.now() > endMs;

  const isBlocked = Boolean(user.isAccessBlocked || user.isTrialExpired || isFreeTrialClientExpired);
  const isInGrace = Boolean(!isBlocked && user.isInGracePeriod);

  if (!isBlocked && !isInGrace) {
    return null;
  }

  // Non-blocking 1-week grace period banner for Paid Plans
  if (isInGrace && !isBlocked) {
    return (
      <>
        <View style={styles.graceBanner}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Ionicons name="warning" size={18} color="#fff" />
            <Text style={styles.graceText} numberOfLines={2} allowFontScaling={false}>
              Plan expired — 1-week extension active. Renew before service shuts off.
            </Text>
          </View>
          <TouchableOpacity style={styles.graceBtn} onPress={() => setShowUpgrade(true)} activeOpacity={0.85}>
            <Text style={styles.graceBtnText} allowFontScaling={false}>Renew</Text>
          </TouchableOpacity>
        </View>

        <UpgradePlanModal
          visible={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          onUpgraded={() => setShowUpgrade(false)}
        />
      </>
    );
  }

  const isTrialEnded = Boolean(user.isTrialExpired || isFreeTrialClientExpired || rawPlanType === 'FREE_TRIAL');

  return (
    <Modal
      visible={true}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (showUpgrade) {
          setShowUpgrade(false);
        }
      }}
    >
      {showUpgrade ? (
        <UpgradePlanModal
          visible={true}
          embedded={true}
          onClose={() => setShowUpgrade(false)}
          onUpgraded={() => setShowUpgrade(false)}
        />
      ) : (
        <SafeAreaView style={[styles.container, { backgroundColor: isDarkMode ? '#0b1120' : '#f5f7fb' }]}>
          <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />

          <View style={styles.topRow}>
            <View style={{ flex: 1 }} />
            <TouchableOpacity
              onPress={logout}
              style={[
                styles.signOutPill,
                { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#e9eef6' },
              ]}
              activeOpacity={0.8}
            >
              <Ionicons name="log-out-outline" size={16} color={colors.textPrimary} />
              <Text style={[styles.signOutText, { color: colors.textPrimary }]} allowFontScaling={false}>
                Sign Out
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.centerContent} showsVerticalScrollIndicator={false}>
            <View style={styles.iconCircle}>
              <Ionicons name="shield-outline" size={38} color="#f59e0b" />
            </View>

            <View style={styles.statusPill}>
              <Text style={styles.statusPillText} allowFontScaling={false}>
                {isTrialEnded ? 'FREE TRIAL EXPIRED' : 'PLAN EXPIRED'}
              </Text>
            </View>

            <Text style={[styles.title, { color: colors.textPrimary }]} allowFontScaling={false}>
              {isTrialEnded ? 'Your 14-Day Free Trial Has Ended' : 'Subscription Renewal Required'}
            </Text>

            <Text style={[styles.subtitle, { color: colors.textSecondary }]} allowFontScaling={false}>
              Upgrade to a paid plan to unlock your portal immediately. All your properties, units, tenants, and records remain safely preserved.
            </Text>

            <View
              style={[
                styles.infoBox,
                { backgroundColor: isDarkMode ? '#151f32' : '#ffffff' },
              ]}
            >
              <View style={styles.infoItem}>
                <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                <Text style={[styles.infoItemText, { color: colors.textPrimary }]} allowFontScaling={false}>
                  Instant portal access right after payment
                </Text>
              </View>
              <View style={styles.infoItem}>
                <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                <Text style={[styles.infoItemText, { color: colors.textPrimary }]} allowFontScaling={false}>
                  Plans starting at $10/mo (billed yearly)
                </Text>
              </View>
              <View style={styles.infoItem}>
                <Ionicons name="lock-closed" size={18} color="#2563eb" />
                <Text style={[styles.infoItemText, { color: colors.textPrimary }]} allowFontScaling={false}>
                  256-Bit Encrypted Authorize.Net Checkout
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.unlockBtn}
              onPress={() => setShowUpgrade(true)}
              activeOpacity={0.88}
            >
              <Text style={styles.unlockBtnText} allowFontScaling={false}>
                Choose Plan & Unlock Portal
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#fff" />
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  graceBanner: {
    backgroundColor: '#d97706',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  graceText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  graceBtn: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  graceBtnText: {
    color: '#92400e',
    fontSize: 11.5,
    fontWeight: '800',
  },
  container: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  signOutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  signOutText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  centerContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  iconCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  statusPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 12,
  },
  statusPillText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#f59e0b',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 23,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 13.5,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  infoBox: {
    width: '100%',
    borderRadius: 20,
    padding: 18,
    gap: 12,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    marginBottom: 24,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  infoItemText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  unlockBtn: {
    width: '100%',
    backgroundColor: '#2563eb',
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 4,
  },
  unlockBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
});

