import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { AppActivityIndicator as ActivityIndicator } from '../components/AppActivityIndicator';
import apiClient from '../api/client';
import { useAuthStore } from '../store/useStore';
import { useThemeColors } from '../theme';

export const SubscriptionsScreen = () => {
  const { logout, refreshAccessToken } = useAuthStore();
  const { colors, isDarkMode } = useThemeColors();
  const styles = getStyles(colors, isDarkMode);

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchPlans = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const plansRes = await apiClient
        .get('/superadmin/plans', logout, refreshAccessToken)
        .catch(() => apiClient.get('/auth/plans', logout, refreshAccessToken).catch(() => []));

      const planList = Array.isArray(plansRes)
        ? plansRes
        : Array.isArray(plansRes?.data)
        ? plansRes.data
        : [];
      setPlans(planList);
    } catch (e) {
      console.log('SubscriptionsScreen fetch error:', e.message);
      setPlans([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout, refreshAccessToken]);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  if (loading && plans.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText} allowFontScaling={false}>
          Loading Plans...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => fetchPlans(true)} tintColor="#2563eb" />
      }
    >
      <View style={styles.header}>
        <Text style={styles.title} allowFontScaling={false}>
          Subscription Pricing Plans
        </Text>
        <Text style={styles.subtitle} allowFontScaling={false}>
          Active SaaS subscription tiers and limits.
        </Text>
      </View>

      {plans.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle} allowFontScaling={false}>
            No subscription plans configured
          </Text>
        </View>
      ) : (
        <View style={styles.listWrap}>
          {plans.map((plan) => {
            const price = Number(plan.price || 0);
            const yearly = Number(plan.yearlyPrice || 0);
            const isTrial = price === 0 || String(plan.name || '').toLowerCase().includes('trial');
            const isMonthlyRate = yearly > 0 && yearly < price * 2;
            const yearlyMo = isMonthlyRate ? yearly : Math.round(yearly / 12);
            const yearlyTotal = isMonthlyRate ? yearly * 12 : yearly;

            return (
              <View key={plan.id || plan.name} style={styles.planCard}>
                <View style={styles.topRow}>
                  <View style={styles.nameGroup}>
                    <Text style={styles.planName} allowFontScaling={false}>
                      {plan.name}
                    </Text>
                    <Text style={styles.planCycleSub} allowFontScaling={false}>
                      {isTrial ? '14 DAYS FREE' : 'MONTHLY / ANNUAL'}
                    </Text>
                  </View>

                  <View style={styles.activeBadge}>
                    <Text style={styles.activeBadgeText} allowFontScaling={false}>
                      Active
                    </Text>
                  </View>
                </View>

                <View style={styles.priceRow}>
                  <View style={styles.priceMain}>
                    <Text style={styles.priceAmount} allowFontScaling={false}>
                      ${price}
                    </Text>
                    <Text style={styles.pricePeriod} allowFontScaling={false}>
                      {isTrial ? ' / 14 days' : ' / mo'}
                    </Text>
                  </View>

                  {!isTrial && yearly > 0 && (
                    <Text style={styles.yearlyHint} allowFontScaling={false}>
                      Yearly: ${yearlyMo}/mo (${yearlyTotal}/yr)
                    </Text>
                  )}
                </View>

                <View style={styles.limitsGrid}>
                  <View style={styles.limitChip}>
                    <Text style={styles.limitLabel} allowFontScaling={false}>
                      Properties
                    </Text>
                    <Text style={styles.limitVal} allowFontScaling={false}>
                      {plan.maxProperties ?? 10} Max
                    </Text>
                  </View>
                  <View style={styles.limitChip}>
                    <Text style={styles.limitLabel} allowFontScaling={false}>
                      Units
                    </Text>
                    <Text style={styles.limitVal} allowFontScaling={false}>
                      {plan.maxUnits ?? 10} Max
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
};

const getStyles = (colors, isDarkMode) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: 16, paddingBottom: 48 },
    center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
    loadingText: { color: colors.textSecondary, marginTop: 10, fontSize: 13, fontWeight: '600' },

    header: { marginBottom: 14 },
    title: { fontSize: 21, fontWeight: '800', color: colors.textPrimary },
    subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 3 },

    listWrap: { gap: 14 },
    emptyCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      borderRadius: 14,
      padding: 28,
      alignItems: 'center',
    },
    emptyTitle: { fontSize: 14.5, fontWeight: '700', color: colors.textSecondary },

    planCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      borderRadius: 15,
      padding: 18,
    },
    topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    nameGroup: { flex: 1, gap: 3 },
    planName: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
    planCycleSub: { fontSize: 10.5, fontWeight: '700', color: colors.textSecondary, letterSpacing: 0.4 },
    activeBadge: {
      backgroundColor: isDarkMode ? 'rgba(16, 185, 129, 0.18)' : '#ecfdf5',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    activeBadgeText: { color: '#10b981', fontSize: 11.5, fontWeight: '800' },

    priceRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginTop: 12,
      flexWrap: 'wrap',
      gap: 8,
    },
    priceMain: { flexDirection: 'row', alignItems: 'baseline' },
    priceAmount: { fontSize: 28, fontWeight: '800', color: colors.textPrimary },
    pricePeriod: { fontSize: 13.5, fontWeight: '600', color: colors.textSecondary },
    yearlyHint: { fontSize: 12.5, fontWeight: '700', color: '#2563eb' },

    limitsGrid: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 14,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.divider,
    },
    limitChip: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: colors.inputBackground,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    limitLabel: { fontSize: 12.5, color: colors.textSecondary, fontWeight: '600' },
    limitVal: { fontSize: 13, color: '#2563eb', fontWeight: '800' },
  });
