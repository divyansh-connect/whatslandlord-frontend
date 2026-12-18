import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppActivityIndicator as ActivityIndicator } from '../components/AppActivityIndicator';
import apiClient from '../api/client';
import { useAuthStore } from '../store/useStore';
import { useThemeColors } from '../theme';

const PLAN_COLORS = ['#2563eb', '#10b981', '#8b5cf6', '#f59e0b', '#06b6d4'];

const formatSignedBadge = (val, suffix = '') => {
  const s = String(val ?? 0).trim();
  const base = s.startsWith('+') || s.startsWith('-') ? s : `+${s}`;
  return suffix ? `${base} ${suffix}` : base;
};

const formatPercentBadge = (val) => {
  const s = String(val ?? '0%').trim();
  return s.endsWith('%') ? s : `${s}%`;
};

export const AdminDashboard = ({ onNavigate }) => {
  const { logout, refreshAccessToken } = useAuthStore();
  const { colors, isDarkMode } = useThemeColors();
  const styles = getStyles(colors, isDarkMode);

  const [stats, setStats] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboardData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [statsRes, notifRes] = await Promise.all([
        apiClient.get('/superadmin/stats', logout, refreshAccessToken),
        apiClient.get('/notifications', logout, refreshAccessToken).catch(() => null),
      ]);

      const statsData = statsRes?.data || statsRes || {};
      setStats(statsData);

      const notifList = Array.isArray(notifRes)
        ? notifRes
        : Array.isArray(notifRes?.data)
        ? notifRes.data
        : Array.isArray(notifRes?.notifications)
        ? notifRes.notifications
        : [];
      const unread = notifRes?.unreadCount !== undefined
        ? Number(notifRes.unreadCount) || 0
        : notifList.filter((n) => !n.isRead && !n.read).length;
      setUnreadCount(unread);
    } catch (e) {
      console.log('AdminDashboard fetch error:', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout, refreshAccessToken]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const revenueSeries = Array.isArray(stats?.revenueSeries) ? stats.revenueSeries : [];
  const maxRevenue = Math.max(...revenueSeries.map((r) => Number(r.revenue) || 0), 1);
  const planDistribution = Array.isArray(stats?.planDistribution) ? stats.planDistribution : [];
  const totalPlanOrgs = planDistribution.reduce((sum, item) => sum + (Number(item.value) || 0), 0);
  const mrrValue = Number(stats?.totalArr ?? stats?.mrrRevenue ?? 0);

  if (loading && !stats) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText} allowFontScaling={false}>
          Loading SaaS Control Panel...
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
        <RefreshControl refreshing={refreshing} onRefresh={() => fetchDashboardData(true)} tintColor="#2563eb" />
      }
    >
      {/* Top Bar */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.titleBlock}>
            <Text style={styles.title} numberOfLines={1} allowFontScaling={false}>
              SaaS Control Panel
            </Text>
            <Text style={styles.subtitle} numberOfLines={1} allowFontScaling={false}>
              Global system administration &amp; stats
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.syncBtn}
            onPress={() => fetchDashboardData(true)}
            disabled={refreshing}
            activeOpacity={0.8}
          >
            <Ionicons name="refresh" size={14} color={colors.textPrimary} />
            <Text style={styles.syncBtnText} allowFontScaling={false}>
              {refreshing ? 'Syncing' : 'Sync'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => onNavigate && onNavigate('notifications')}
            activeOpacity={0.75}
          >
            <Ionicons name="notifications-outline" size={21} color={colors.textPrimary} />
            {unreadCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText} allowFontScaling={false}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* 4 KPI Cards matching Web 1-to-1 */}
      <View style={styles.kpiRow}>
        <TouchableOpacity
          style={styles.kpiCard}
          onPress={() => onNavigate && onNavigate('companies')}
          activeOpacity={0.85}
        >
          <View style={styles.kpiHeader}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              ACTIVE COMPANIES
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(37, 99, 235, 0.12)' }]}>
              <Ionicons name="business-outline" size={16} color="#2563eb" />
            </View>
          </View>
          <Text style={[styles.kpiValue, { color: '#2563eb' }]} allowFontScaling={false}>
            {stats?.activeCompanies ?? 0}
          </Text>
          <View style={styles.kpiFooter}>
            <View style={styles.greenPill}>
              <Text style={styles.greenPillText} allowFontScaling={false}>
                {formatSignedBadge(stats?.newCompaniesThisMonth ?? 0, 'new')}
              </Text>
            </View>
            <Text style={styles.kpiSub} allowFontScaling={false}>
              this month
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.kpiCard}>
          <View style={styles.kpiHeader}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              ACTIVE USERS
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
              <Ionicons name="people-outline" size={16} color="#10b981" />
            </View>
          </View>
          <Text style={styles.kpiValue} allowFontScaling={false}>
            {stats?.activeUsers ?? 0}
          </Text>
          <View style={styles.kpiFooter}>
            <View style={styles.greenPill}>
              <Text style={styles.greenPillText} allowFontScaling={false}>
                {formatSignedBadge(stats?.newUsersThisWeek ?? 0, 'new')}
              </Text>
            </View>
          </View>
          <Text style={styles.usersBreakdown} numberOfLines={2} allowFontScaling={false}>
            Team: {stats?.activeTeamUsers ?? 0} · Tenants: {stats?.activeTenants ?? 0} · Owners: {stats?.activeOwners ?? 0}
          </Text>
        </View>
      </View>

      <View style={styles.kpiRow}>
        <TouchableOpacity
          style={styles.kpiCard}
          onPress={() => onNavigate && onNavigate('platform-payments')}
          activeOpacity={0.85}
        >
          <View style={styles.kpiHeader}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              MRR (REVENUE)
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(99, 102, 241, 0.12)' }]}>
              <Ionicons name="card-outline" size={16} color="#6366f1" />
            </View>
          </View>
          <Text style={styles.kpiValue} allowFontScaling={false}>
            ${mrrValue.toLocaleString()}
          </Text>
          <View style={styles.kpiFooter}>
            <View style={styles.greenPill}>
              <Text style={styles.greenPillText} allowFontScaling={false}>
                {formatPercentBadge(stats?.monthlyGrowth ?? '0%')}
              </Text>
            </View>
            <Text style={styles.kpiSub} allowFontScaling={false}>
              m/m growth
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.kpiCard}
          onPress={() => onNavigate && onNavigate('subscriptions')}
          activeOpacity={0.85}
        >
          <View style={styles.kpiHeader}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              ACTIVE SUBSCRIPTIONS
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}>
              <Ionicons name="stats-chart-outline" size={16} color="#f59e0b" />
            </View>
          </View>
          <Text style={styles.kpiValue} allowFontScaling={false}>
            {stats?.activeSubscriptions ?? 0}
          </Text>
          <View style={styles.kpiFooter}>
            <View style={styles.greenPill}>
              <Text style={styles.greenPillText} allowFontScaling={false}>
                {formatPercentBadge(stats?.retentionRate ?? '100%')}
              </Text>
            </View>
            <Text style={styles.kpiSub} allowFontScaling={false}>
              active rate
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Monthly Recurring Revenue (MRR) Growth - Live 6-month series */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle} allowFontScaling={false}>
          Monthly Recurring Revenue (MRR) Growth
        </Text>
        <Text style={styles.sectionSubtitle} allowFontScaling={false}>
          Last 6 months collected subscription revenue
        </Text>

        {revenueSeries.length === 0 ? (
          <View style={styles.emptyChartBox}>
            <Text style={styles.emptyChartText} allowFontScaling={false}>
              No revenue series data available yet.
            </Text>
          </View>
        ) : (
          <View style={styles.chartWrapper}>
            <View style={styles.chartBarsArea}>
              {revenueSeries.map((point, idx) => {
                const rev = Number(point.revenue) || 0;
                const heightPct = maxRevenue > 0 ? Math.max((rev / maxRevenue) * 100, rev > 0 ? 10 : 3) : 3;
                const isLast = idx === revenueSeries.length - 1;
                return (
                  <View key={point.name || idx} style={styles.barColumn}>
                    <Text style={styles.barValueText} allowFontScaling={false}>
                      ${rev}
                    </Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: `${heightPct}%`,
                            backgroundColor: isLast ? '#2563eb' : '#60a5fa',
                          },
                        ]}
                      />
                    </View>
                    <Text style={styles.barMonthText} allowFontScaling={false}>
                      {point.name}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>

      {/* Subscription Plan Distribution - Live DB breakdown */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle} allowFontScaling={false}>
          Subscription Plan Distribution
        </Text>
        <Text style={styles.sectionSubtitle} allowFontScaling={false}>
          Live breakdown of companies by billing plan
        </Text>

        {planDistribution.length === 0 ? (
          <View style={styles.emptyChartBox}>
            <Text style={styles.emptyChartText} allowFontScaling={false}>
              No active plan distribution data.
            </Text>
          </View>
        ) : (
          <View style={styles.distList}>
            {planDistribution.map((item, idx) => {
              const count = Number(item.value) || 0;
              const pct = totalPlanOrgs > 0 ? Math.round((count / totalPlanOrgs) * 100) : 0;
              const dotColor = PLAN_COLORS[idx % PLAN_COLORS.length];
              return (
                <View key={item.name || idx} style={styles.distRow}>
                  <View style={styles.distLabelRow}>
                    <View style={styles.distLeft}>
                      <View style={[styles.distDot, { backgroundColor: dotColor }]} />
                      <Text style={styles.distName} allowFontScaling={false}>
                        {item.name}
                      </Text>
                    </View>
                    <Text style={styles.distCount} allowFontScaling={false}>
                      {count} ({pct}%)
                    </Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${Math.max(pct, count > 0 ? 4 : 0)}%`, backgroundColor: dotColor },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const getStyles = (colors, isDarkMode) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: 16, paddingBottom: 48 },
    center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
    loadingText: { color: colors.textSecondary, marginTop: 10, fontSize: 13, fontWeight: '600' },

    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 16,
      gap: 10,
    },
    headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center' },
    titleBlock: { flex: 1 },
    title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
    subtitle: { fontSize: 11.5, color: colors.textSecondary, marginTop: 1 },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    syncBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 9,
    },
    syncBtnText: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
    bellBtn: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
    },
    bellBadge: {
      position: 'absolute',
      top: -4,
      right: -4,
      minWidth: 17,
      height: 17,
      borderRadius: 9,
      backgroundColor: '#ef4444',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 4,
    },
    bellBadgeText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },

    kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
    kpiCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      padding: 13,
    },
    kpiHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    kpiLabel: {
      flex: 1,
      fontSize: 10,
      fontWeight: '800',
      color: colors.textSecondary,
      letterSpacing: 0.4,
    },
    kpiIconBox: {
      width: 30,
      height: 30,
      borderRadius: 8,
      justifyContent: 'center',
      alignItems: 'center',
    },
    kpiValue: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.textPrimary,
      marginBottom: 8,
    },
    kpiFooter: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    greenPill: {
      backgroundColor: isDarkMode ? 'rgba(16, 185, 129, 0.16)' : '#ecfdf5',
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
    },
    greenPillText: { color: '#10b981', fontSize: 11, fontWeight: '700' },
    kpiSub: { fontSize: 11, color: colors.textSecondary, fontWeight: '500' },
    usersBreakdown: {
      fontSize: 10.5,
      color: colors.textSecondary,
      marginTop: 6,
      lineHeight: 15,
    },

    sectionCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      padding: 15,
      marginTop: 4,
      marginBottom: 12,
    },
    sectionTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
    sectionSubtitle: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2, marginBottom: 14 },

    chartWrapper: { paddingTop: 6 },
    chartBarsArea: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      height: 150,
      gap: 8,
    },
    barColumn: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
    barValueText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary, marginBottom: 4 },
    barTrack: {
      width: '68%',
      flex: 1,
      maxHeight: 105,
      backgroundColor: isDarkMode ? 'rgba(51, 65, 85, 0.4)' : '#f1f5f9',
      borderRadius: 6,
      justifyContent: 'flex-end',
      overflow: 'hidden',
    },
    barFill: { width: '100%', borderRadius: 6 },
    barMonthText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginTop: 6 },

    emptyChartBox: { paddingVertical: 20, alignItems: 'center' },
    emptyChartText: { fontSize: 12.5, color: colors.textMuted },

    distList: { gap: 12 },
    distRow: { gap: 6 },
    distLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    distLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    distDot: { width: 9, height: 9, borderRadius: 5 },
    distName: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
    distCount: { fontSize: 12.5, fontWeight: '700', color: colors.textSecondary },
    progressTrack: {
      height: 8,
      borderRadius: 4,
      backgroundColor: isDarkMode ? '#334155' : '#f1f5f9',
      overflow: 'hidden',
    },
    progressFill: { height: '100%', borderRadius: 4 },
  });
