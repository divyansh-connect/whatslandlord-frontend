import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppActivityIndicator as ActivityIndicator } from '../components/AppActivityIndicator';
import apiClient from '../api/client';
import { useAuthStore } from '../store/useStore';
import { useThemeColors } from '../theme';
import { formatNotificationDateTime } from '../utils/dateUtils';

export const PlatformPaymentsScreen = () => {
  const { logout, refreshAccessToken } = useAuthStore();
  const { colors, isDarkMode } = useThemeColors();
  const styles = getStyles(colors, isDarkMode);

  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchPaymentHistory = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await apiClient.get('/superadmin/payment-history', logout, refreshAccessToken);
      const list = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      setTransactions(list);
    } catch (e) {
      console.log('Payment history fetch error:', e.message);
      setTransactions([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout, refreshAccessToken]);

  useEffect(() => {
    fetchPaymentHistory();
  }, [fetchPaymentHistory]);

  const paidList = transactions.filter((tx) => String(tx.status || '').toUpperCase() === 'PAID');
  const failedList = transactions.filter((tx) => String(tx.status || '').toUpperCase() === 'FAILED');
  const cancelledList = transactions.filter((tx) => String(tx.status || '').toUpperCase() === 'CANCELLED');
  const initiatedList = transactions.filter((tx) => String(tx.status || '').toUpperCase() === 'INITIATED');

  const totalCollected = paidList.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  const totalFailedAmount = failedList.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  const incompleteCount = cancelledList.length + initiatedList.length;
  const incompleteAmount = [...cancelledList, ...initiatedList].reduce(
    (sum, tx) => sum + (Number(tx.amount) || 0),
    0
  );

  const filteredTransactions = transactions.filter((tx) => {
    const st = String(tx.status || '').toUpperCase();
    if (statusFilter !== 'ALL' && st !== statusFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(tx.companyName || '').toLowerCase().includes(q) ||
      String(tx.contactName || '').toLowerCase().includes(q) ||
      String(tx.email || '').toLowerCase().includes(q) ||
      String(tx.phone || '').toLowerCase().includes(q) ||
      String(tx.planName || '').toLowerCase().includes(q) ||
      String(tx.transactionId || '').toLowerCase().includes(q)
    );
  });

  const filterTabs = [
    { key: 'ALL', label: 'All', count: transactions.length },
    { key: 'PAID', label: 'Paid', count: paidList.length },
    { key: 'FAILED', label: 'Failed', count: failedList.length },
    { key: 'CANCELLED', label: 'Cancelled', count: cancelledList.length },
    { key: 'INITIATED', label: 'Initiated', count: initiatedList.length },
  ];

  const getStatusStyle = (status) => {
    const st = String(status || '').toUpperCase();
    if (st === 'PAID') {
      return {
        bg: 'rgba(16, 185, 129, 0.14)',
        border: 'rgba(16, 185, 129, 0.3)',
        text: '#10b981',
      };
    }
    if (st === 'FAILED') {
      return {
        bg: 'rgba(239, 68, 68, 0.14)',
        border: 'rgba(239, 68, 68, 0.3)',
        text: '#ef4444',
      };
    }
    return {
      bg: 'rgba(245, 158, 11, 0.14)',
      border: 'rgba(245, 158, 11, 0.3)',
      text: '#f59e0b',
    };
  };

  if (loading && !refreshing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText} allowFontScaling={false}>
          Loading Platform Payments...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => fetchPaymentHistory(true)} tintColor="#2563eb" />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Header matching Web PlatformPayments */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={styles.title} allowFontScaling={false}>
            Platform Payments
          </Text>
          <Text style={styles.subtitle} allowFontScaling={false}>
            Track SaaS signup &amp; subscription checkout attempts across companies.
          </Text>
        </View>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => fetchPaymentHistory(true)}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh-outline" size={14} color="#ffffff" />
          <Text style={styles.refreshBtnText} allowFontScaling={false}>
            Refresh
          </Text>
        </TouchableOpacity>
      </View>

      {/* 4 KPI Summary Cards matching Web */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <View style={styles.kpiTopRow}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              TOTAL COLLECTED
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
              <Ionicons name="card-outline" size={14} color="#10b981" />
            </View>
          </View>
          <View style={styles.kpiValueRow}>
            <Text style={styles.kpiVal} allowFontScaling={false}>
              ${totalCollected.toLocaleString()}
            </Text>
            <View style={[styles.chip, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
              <Text style={[styles.chipText, { color: '#10b981' }]} allowFontScaling={false}>
                {paidList.length} Paid
              </Text>
            </View>
          </View>
          <Text style={styles.kpiSub} allowFontScaling={false}>
            Verified gateway &amp; trial signups
          </Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiTopRow}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              SUCCESSFUL
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(37, 99, 235, 0.12)' }]}>
              <Ionicons name="checkmark-circle-outline" size={14} color="#2563eb" />
            </View>
          </View>
          <View style={styles.kpiValueRow}>
            <Text style={styles.kpiVal} allowFontScaling={false}>
              {paidList.length}
            </Text>
            <View style={[styles.chip, { backgroundColor: 'rgba(37, 99, 235, 0.12)' }]}>
              <Text style={[styles.chipText, { color: '#2563eb' }]} allowFontScaling={false}>
                ${totalCollected.toLocaleString()}
              </Text>
            </View>
          </View>
          <Text style={styles.kpiSub} allowFontScaling={false}>
            Completed signups &amp; renewals
          </Text>
        </View>
      </View>

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <View style={styles.kpiTopRow}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              FAILED PAYMENTS
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
              <Ionicons name="close-circle-outline" size={14} color="#ef4444" />
            </View>
          </View>
          <View style={styles.kpiValueRow}>
            <Text style={styles.kpiVal} allowFontScaling={false}>
              {failedList.length}
            </Text>
            <View style={[styles.chip, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
              <Text style={[styles.chipText, { color: '#ef4444' }]} allowFontScaling={false}>
                ${totalFailedAmount.toLocaleString()}
              </Text>
            </View>
          </View>
          <Text style={styles.kpiSub} allowFontScaling={false}>
            Declined or failed verification
          </Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiTopRow}>
            <Text style={styles.kpiLabel} allowFontScaling={false}>
              CANCELLED / PENDING
            </Text>
            <View style={[styles.kpiIconBox, { backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}>
              <Ionicons name="time-outline" size={14} color="#f59e0b" />
            </View>
          </View>
          <View style={styles.kpiValueRow}>
            <Text style={styles.kpiVal} allowFontScaling={false}>
              {incompleteCount}
            </Text>
            <View style={[styles.chip, { backgroundColor: 'rgba(245, 158, 11, 0.12)' }]}>
              <Text style={[styles.chipText, { color: '#f59e0b' }]} allowFontScaling={false}>
                ${incompleteAmount.toLocaleString()}
              </Text>
            </View>
          </View>
          <Text style={styles.kpiSub} allowFontScaling={false}>
            Exited or awaiting card completion
          </Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterTabsScroll}
        contentContainerStyle={{ gap: 8 }}
      >
        {filterTabs.map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterTab, active && styles.filterTabActive]}
              onPress={() => setStatusFilter(tab.key)}
              activeOpacity={0.8}
            >
              <Text style={[styles.filterTabText, active && styles.filterTabTextActive]} allowFontScaling={false}>
                {tab.label} ({tab.count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Search Bar */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={16} color={colors.textSecondary} style={{ marginRight: 8 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search company, email, phone, Tx ID..."
          placeholderTextColor="#94a3b8"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Transactions List */}
      {filteredTransactions.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="receipt-outline" size={34} color={colors.textMuted} />
          <Text style={styles.emptyTitle} allowFontScaling={false}>
            {transactions.length === 0
              ? 'No subscription payment attempts recorded yet.'
              : 'No payment attempts match your filter.'}
          </Text>
        </View>
      ) : (
        filteredTransactions.map((tx, idx) => {
          const stColors = getStatusStyle(tx.status);
          const rawTxId = String(tx.transactionId || tx.id || 'N/A');
          const shortTxId = rawTxId.length > 16 ? rawTxId.slice(0, 8).toUpperCase() : rawTxId;
          const statusUpper = String(tx.status || 'INITIATED').toUpperCase();
          const detailText =
            tx.failureReason ||
            (statusUpper === 'PAID'
              ? 'Verified'
              : statusUpper === 'CANCELLED'
              ? 'User cancelled Authorize.Net checkout.'
              : 'Awaiting completion');

          return (
            <View key={tx.id || `tx-${idx}`} style={styles.txCard}>
              <View style={styles.txHeader}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.txId} allowFontScaling={false}>
                    {shortTxId}
                  </Text>
                  <Text style={styles.txCompany} numberOfLines={1} allowFontScaling={false}>
                    {tx.companyName || 'Company'}
                  </Text>
                  <Text style={styles.txCustomerMeta} numberOfLines={2} allowFontScaling={false}>
                    {[tx.contactName, tx.email, tx.phone].filter(Boolean).join(' · ') || '—'}
                  </Text>
                </View>

                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text style={styles.txAmount} allowFontScaling={false}>
                    ${Number(tx.amount || 0).toLocaleString()}
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: stColors.bg, borderColor: stColors.border },
                    ]}
                  >
                    <Text style={[styles.statusBadgeText, { color: stColors.text }]} allowFontScaling={false}>
                      {statusUpper}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.txMetaRow}>
                <Text style={styles.txMetaLabel} allowFontScaling={false}>
                  Plan &amp; Gateway
                </Text>
                <Text style={styles.txMetaValue} allowFontScaling={false}>
                  {tx.planName || 'Plan'} · {tx.gateway || 'Authorize.Net'}
                </Text>
              </View>

              <View style={styles.txMetaRow}>
                <Text style={styles.txMetaLabel} allowFontScaling={false}>
                  Date &amp; Time
                </Text>
                <Text style={styles.txMetaValue} allowFontScaling={false}>
                  {formatNotificationDateTime(tx.createdAt)}
                </Text>
              </View>

              <View style={styles.txMetaRow}>
                <Text style={styles.txMetaLabel} allowFontScaling={false}>
                  Details
                </Text>
                <Text
                  style={[
                    styles.txMetaValue,
                    { color: statusUpper === 'PAID' ? '#10b981' : '#ef4444', flex: 1, textAlign: 'right', marginLeft: 12 },
                  ]}
                  numberOfLines={2}
                  allowFontScaling={false}
                >
                  {detailText}
                </Text>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
};

const getStyles = (colors, isDarkMode) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: 16, paddingBottom: 60 },
    center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
    loadingText: { color: colors.textSecondary, marginTop: 10, fontSize: 13, fontWeight: '600' },

    headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, paddingTop: 4 },
    title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
    subtitle: { fontSize: 11.5, color: colors.textSecondary, marginTop: 3, lineHeight: 16 },
    refreshBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: '#2563eb',
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 9,
    },
    refreshBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '800' },

    kpiGrid: { flexDirection: 'row', gap: 10, marginBottom: 10 },
    kpiCard: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 13,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    kpiTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    kpiLabel: { fontSize: 9.5, fontWeight: '800', color: colors.textSecondary, letterSpacing: 0.4, flex: 1 },
    kpiIconBox: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
    kpiValueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 7 },
    kpiVal: { fontSize: 19, fontWeight: '900', color: colors.textPrimary },
    chip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    chipText: { fontSize: 10, fontWeight: '800' },
    kpiSub: { fontSize: 10, color: colors.textSecondary },

    filterTabsScroll: { marginTop: 4, marginBottom: 12 },
    filterTab: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9,
    },
    filterTabActive: {
      backgroundColor: '#2563eb',
      borderColor: '#2563eb',
    },
    filterTabText: { fontSize: 11.5, fontWeight: '700', color: colors.textSecondary },
    filterTabTextActive: { color: '#ffffff', fontWeight: '800' },

    searchBox: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 10,
      paddingHorizontal: 12,
      height: 42,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      marginBottom: 14,
    },
    searchInput: { flex: 1, color: colors.textPrimary, fontSize: 12.5, padding: 0 },

    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 28,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.cardBorder,
      gap: 8,
    },
    emptyTitle: { fontSize: 12.5, color: colors.textSecondary, fontWeight: '600', textAlign: 'center' },

    txCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    txHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    txId: { fontSize: 11, fontWeight: '800', color: '#2563eb', letterSpacing: 0.4 },
    txCompany: { fontSize: 14.5, fontWeight: '800', color: colors.textPrimary, marginTop: 2 },
    txCustomerMeta: { fontSize: 11, color: colors.textSecondary, marginTop: 3, lineHeight: 15 },
    txAmount: { fontSize: 16, fontWeight: '900', color: colors.textPrimary },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
    statusBadgeText: { fontSize: 10, fontWeight: '800' },
    divider: { height: 1, backgroundColor: colors.divider, marginVertical: 10 },
    txMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginVertical: 2.5 },
    txMetaLabel: { fontSize: 11.5, color: colors.textSecondary },
    txMetaValue: { fontSize: 11.5, fontWeight: '700', color: colors.textPrimary },
  });

export default PlatformPaymentsScreen;

