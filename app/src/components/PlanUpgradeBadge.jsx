import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/useStore';
import { useThemeColors } from '../theme';

// Track per-session dismissal in memory so switching tabs keeps it closed,
// while reopening the app or logging in again shows the reminder freshly (matching Web sessionStorage).
const dismissedUsersInSession = new Set();

export function isPlanUpgradeEligible(user) {
  if (!user) return false;
  const blockedRoles = new Set([
    'Super Admin',
    'Owner',
    'Tenant',
    'Maintenance Staff',
    'Staff',
    'Co-Manager',
  ]);
  if (blockedRoles.has(user.role)) return false;
  if (user.isPrimary === false) return false;
  return true;
}

export function getPlanUpgradeMeta(planName, maxUnits) {
  const raw = String(planName || 'Free Trial').trim();
  const lower = raw.toLowerCase();

  if (lower.includes('tier 4') || lower.includes('enterprise')) {
    return {
      pillText: 'Tier 4 Plan',
      planLabel: 'Tier 4 (200-Unit Plan)',
      message: "You're currently on the Tier 4 Plan. Manage your billing or unit limits anytime.",
      ctaLabel: 'Manage Billing',
      isTopTier: true,
    };
  }

  if (lower.includes('tier 3')) {
    return {
      pillText: 'Tier 3 · Upgrade',
      planLabel: 'Tier 3 (100-Unit Plan)',
      message: "You're currently on the 100-Unit Plan (Tier 3). Would you like to upgrade to Tier 4?",
      ctaLabel: 'Upgrade to Tier 4',
      isTopTier: false,
    };
  }

  if (lower.includes('tier 2')) {
    return {
      pillText: 'Tier 2 · Upgrade',
      planLabel: 'Tier 2 (50-Unit Plan)',
      message: "You're currently on the 50-Unit Plan (Tier 2). Would you like to upgrade to Tier 3?",
      ctaLabel: 'Upgrade to Tier 3',
      isTopTier: false,
    };
  }

  if (lower.includes('tier 1') || (!lower.includes('trial') && !lower.includes('free') && (maxUnits ?? 10) <= 10)) {
    return {
      pillText: '10-Unit Plan · Upgrade',
      planLabel: 'Tier 1 (10-Unit Plan)',
      message: "You're currently on the 10-Unit Plan (Tier 1). Would you like to upgrade to Tier 2?",
      ctaLabel: 'Upgrade to Tier 2',
      isTopTier: false,
    };
  }

  return {
    pillText: 'Free Trial · Upgrade',
    planLabel: 'Free Trial (14 Days)',
    message: "You're currently on a Free Trial. Would you like to upgrade?",
    ctaLabel: 'Upgrade Plan',
    isTopTier: false,
  };
}

/**
 * Shared subscription plan badge & upgrade reminder matching Web PlanUpgradeBadge.tsx.
 * - variant="dashboard": renders compact pill strip + dismissible floating popover card
 * - variant="drawer": renders compact clickable plan card inside NavigationDrawer
 */
export const PlanUpgradeBadge = ({ onNavigateToPlans, variant = 'dashboard' }) => {
  const { user } = useAuthStore();
  const { colors, isDarkMode } = useThemeColors();
  const eligible = isPlanUpgradeEligible(user);
  const dismissKey = String(user?.id || user?.email || 'default');

  const [isOpen, setIsOpen] = useState(() => eligible && !dismissedUsersInSession.has(dismissKey));

  useEffect(() => {
    setIsOpen(eligible && !dismissedUsersInSession.has(dismissKey));
  }, [eligible, dismissKey]);

  if (!eligible) return null;

  const meta = getPlanUpgradeMeta(user?.planName, user?.maxUnits);

  const handleDismiss = () => {
    dismissedUsersInSession.add(dismissKey);
    setIsOpen(false);
  };

  const handleAction = () => {
    dismissedUsersInSession.add(dismissKey);
    setIsOpen(false);
    if (onNavigateToPlans) onNavigateToPlans();
  };

  if (variant === 'drawer') {
    return (
      <TouchableOpacity
        style={[
          styles.drawerCard,
          {
            backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.14)' : '#eff6ff',
            borderColor: isDarkMode ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe',
          },
        ]}
        onPress={handleAction}
        activeOpacity={0.8}
      >
        <View style={styles.drawerLeft}>
          <View
            style={[
              styles.crownBox,
              {
                backgroundColor: isDarkMode ? 'rgba(59, 130, 246, 0.22)' : '#dbeafe',
                borderColor: isDarkMode ? 'rgba(96, 165, 250, 0.35)' : '#bfdbfe',
              },
            ]}
          >
            <Ionicons name="sparkles" size={14} color="#2563eb" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.eyebrow, { color: colors.textSecondary }]} allowFontScaling={false}>
              CURRENT PLAN
            </Text>
            <Text style={[styles.planLabelDrawer, { color: colors.textPrimary }]} numberOfLines={1} allowFontScaling={false}>
              {meta.planLabel}
            </Text>
          </View>
        </View>
        <View style={styles.drawerCtaChip}>
          <Text style={styles.drawerCtaChipText} allowFontScaling={false}>
            {meta.isTopTier ? 'Manage' : 'Upgrade'}
          </Text>
          <Ionicons name="arrow-forward" size={11} color="#ffffff" />
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.dashboardWrap}>
      <View style={styles.pillRow}>
        <TouchableOpacity
          style={[
            styles.planPill,
            {
              backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff',
              borderColor: isDarkMode ? 'rgba(59, 130, 246, 0.35)' : '#bfdbfe',
            },
          ]}
          onPress={() => setIsOpen((prev) => !prev)}
          activeOpacity={0.8}
        >
          <Ionicons name="sparkles-outline" size={14} color="#2563eb" />
          <Text style={styles.planPillText} numberOfLines={1} allowFontScaling={false}>
            {meta.pillText}
          </Text>
          <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={13} color="#2563eb" />
        </TouchableOpacity>

        <TouchableOpacity onPress={handleAction} activeOpacity={0.75}>
          <Text style={styles.quickActionLink} allowFontScaling={false}>
            {meta.ctaLabel} →
          </Text>
        </TouchableOpacity>
      </View>

      {isOpen && (
        <View
          style={[
            styles.popoverCard,
            {
              backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
              borderColor: isDarkMode ? '#334155' : '#e2e8f0',
            },
          ]}
        >
          <View style={styles.popoverHeader}>
            <View style={styles.popoverTitleLeft}>
              <View
                style={[
                  styles.crownBoxLarge,
                  {
                    backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff',
                    borderColor: isDarkMode ? 'rgba(59, 130, 246, 0.35)' : '#dbeafe',
                  },
                ]}
              >
                <Ionicons name="ribbon-outline" size={16} color="#2563eb" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.eyebrow, { color: colors.textSecondary }]} allowFontScaling={false}>
                  CURRENT PLAN
                </Text>
                <Text style={[styles.planLabelMain, { color: colors.textPrimary }]} allowFontScaling={false}>
                  {meta.planLabel}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleDismiss}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel="Close plan reminder"
            >
              <Ionicons name="close" size={17} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.popoverMessage, { color: colors.textSecondary }]} allowFontScaling={false}>
            {meta.message}
          </Text>

          <TouchableOpacity style={styles.ctaButton} onPress={handleAction} activeOpacity={0.85}>
            <Text style={styles.ctaButtonText} allowFontScaling={false}>
              {meta.ctaLabel}
            </Text>
            <Ionicons name="arrow-forward" size={14} color="#ffffff" />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  dashboardWrap: {
    marginTop: -6,
    marginBottom: 12,
    position: 'relative',
    zIndex: 50,
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  planPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  planPillText: {
    color: '#2563eb',
    fontSize: 12,
    fontWeight: '800',
  },
  quickActionLink: {
    color: '#2563eb',
    fontSize: 12,
    fontWeight: '700',
  },
  popoverCard: {
    marginTop: 8,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  popoverHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  popoverTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  crownBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crownBoxLarge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  planLabelMain: {
    fontSize: 13.5,
    fontWeight: '900',
    marginTop: 1,
  },
  planLabelDrawer: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 1,
  },
  closeBtn: {
    padding: 2,
  },
  popoverMessage: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 18,
    marginTop: 10,
    marginBottom: 12,
  },
  ctaButton: {
    backgroundColor: '#2563eb',
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  ctaButtonText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  drawerCard: {
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 4,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  drawerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  drawerCtaChip: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  drawerCtaChipText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
});

