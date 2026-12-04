import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  Platform,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors } from '../theme';
import { useAuthStore } from '../store/useStore';
import apiClient from '../api/client';

const isInactiveTenantArchive = (item) => {
  if (!item || String(item.entityType || '').toLowerCase() !== 'tenant') return false;
  try {
    const parsed = typeof item.data === 'string' ? JSON.parse(item.data) : item.data;
    return parsed?.archivedReason === 'inactive';
  } catch {
    return false;
  }
};

export const InactiveTenantsScreen = ({ onBack }) => {
  const colors = useThemeColors();
  const { logout, refreshAccessToken } = useAuthStore();
  const topPad = Platform.OS === 'ios' ? 50 : (StatusBar.currentHeight || 24) + 12;

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [processingId, setProcessingId] = useState(null);

  const [viewItem, setViewItem] = useState(null);
  const [viewDetails, setViewDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const fetchInactiveTenants = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get('/restore-bin', logout, refreshAccessToken);
      const rawList = Array.isArray(res) ? res : res?.data || [];
      setItems(rawList.filter(isInactiveTenantArchive));
    } catch (e) {
      console.warn('Failed to fetch inactive tenants:', e?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout, refreshAccessToken]);

  useEffect(() => {
    fetchInactiveTenants();
  }, [fetchInactiveTenants]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchInactiveTenants();
  };

  const handleOpenViewBilling = async (item) => {
    setViewItem(item);
    setViewDetails(null);
    setLoadingDetails(true);
    try {
      const res = await apiClient.get(`/restore-bin/${item.id}/details`, logout, refreshAccessToken);
      setViewDetails(res?.data || res);
    } catch (e) {
      Alert.alert('Error', e?.message || 'Failed to load billing history');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleReactivate = async (item) => {
    try {
      setProcessingId(item.id);
      const checkRes = await apiClient
        .get(`/restore-bin/${item.id}/check-restore`, logout, refreshAccessToken)
        .catch(() => null);
      const checkData = checkRes?.data || checkRes;

      if (checkData?.hasConflict) {
        Alert.alert(
          '⚠️ Unit Occupied / Unavailable',
          `${checkData.warningMessage}\n\nReactivate as fresh (Unassigned)? Old billing for that unit will be permanently cleared. Tap "Keep Inactive" to cancel with zero data loss.`,
          [
            { text: 'Keep Inactive', style: 'cancel', onPress: () => setProcessingId(null) },
            {
              text: 'Yes, Clear & Reactivate',
              style: 'destructive',
              onPress: async () => {
                try {
                  await apiClient.post(
                    `/restore-bin/${item.id}/restore`,
                    { purgeConflicts: true },
                    logout,
                    refreshAccessToken
                  );
                  setItems((prev) => prev.filter((i) => i.id !== item.id));
                  Alert.alert('Success', `"${item.title}" reactivated cleanly.`);
                } catch (err) {
                  Alert.alert('Error', err?.message || 'Failed to reactivate tenant');
                } finally {
                  setProcessingId(null);
                }
              },
            },
          ]
        );
        return;
      }

      Alert.alert(
        'Reactivate Resident',
        `Reactivate "${item.title}"? Their profile, invoices, payments, and financial reports will become active again.`,
        [
          { text: 'Cancel', style: 'cancel', onPress: () => setProcessingId(null) },
          {
            text: 'Yes, Reactivate',
            onPress: async () => {
              try {
                await apiClient.post(
                  `/restore-bin/${item.id}/restore`,
                  { purgeConflicts: false },
                  logout,
                  refreshAccessToken
                );
                setItems((prev) => prev.filter((i) => i.id !== item.id));
                Alert.alert('Success', `"${item.title}" is now Active again!`);
              } catch (err) {
                Alert.alert('Error', err?.message || 'Failed to reactivate tenant');
              } finally {
                setProcessingId(null);
              }
            },
          },
        ]
      );
    } catch (e) {
      Alert.alert('Error', e?.message || 'Failed to check tenant restore');
      setProcessingId(null);
    }
  };

  const filteredItems = items.filter((item) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      String(item.title || '').toLowerCase().includes(q) ||
      String(item.subtitle || '').toLowerCase().includes(q)
    );
  });

  const formatDate = (iso) => {
    if (!iso) return 'Recently';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return String(iso);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.screenBg || colors.background || '#f8fafc' }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.cardBackground || '#ffffff',
            borderBottomColor: colors.border || '#e2e8f0',
            paddingTop: topPad,
          },
        ]}
      >
        <TouchableOpacity onPress={onBack} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.textPrimary }]} allowFontScaling={false}>
            Inactive Tenants
          </Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]} allowFontScaling={false}>
            Excluded from reports & billing until reactivated
          </Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countBadgeText} allowFontScaling={false}>
            {items.length}
          </Text>
        </View>
      </View>

      <View style={[styles.searchBoxWrap, { backgroundColor: colors.cardBackground || '#ffffff', borderColor: colors.border || '#e2e8f0' }]}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          style={[styles.searchInput, { color: colors.textPrimary }]}
          placeholder="Search inactive residents..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#2563eb" />
          <Text style={[styles.emptySub, { color: colors.textMuted, marginTop: 10 }]} allowFontScaling={false}>
            Loading inactive residents...
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
          contentContainerStyle={{ padding: 14, paddingBottom: 40, flexGrow: 1 }}
          ListEmptyComponent={
            <View style={styles.centerBox}>
              <Ionicons name="person-remove-outline" size={44} color={colors.textMuted} />
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]} allowFontScaling={false}>
                No Inactive Tenants
              </Text>
              <Text style={[styles.emptySub, { color: colors.textMuted }]} allowFontScaling={false}>
                Tenants marked Inactive appear here with their read-only billing history.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: colors.cardBackground || '#ffffff', borderColor: colors.border || '#e2e8f0' }]}>
              <View style={styles.cardTop}>
                <View style={styles.inactivePill}>
                  <Ionicons name="person-remove-outline" size={12} color="#d97706" style={{ marginRight: 4 }} />
                  <Text style={styles.inactivePillText} allowFontScaling={false}>
                    INACTIVE
                  </Text>
                </View>
                <Text style={[styles.dateText, { color: colors.textMuted }]} allowFontScaling={false}>
                  {formatDate(item.deletedAt)}
                </Text>
              </View>

              <Text style={[styles.cardTitle, { color: colors.textPrimary }]} allowFontScaling={false}>
                {item.title}
              </Text>
              {Boolean(item.subtitle) && (
                <Text style={[styles.cardSub, { color: colors.textSecondary }]} allowFontScaling={false}>
                  {item.subtitle}
                </Text>
              )}

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.actionBtn, styles.viewBtn]}
                  onPress={() => handleOpenViewBilling(item)}
                  activeOpacity={0.75}
                >
                  <Ionicons name="eye-outline" size={15} color="#2563eb" style={{ marginRight: 5 }} />
                  <Text style={[styles.actionBtnText, { color: '#2563eb' }]} allowFontScaling={false}>
                    View Billing
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, styles.reactivateBtn]}
                  onPress={() => handleReactivate(item)}
                  disabled={processingId === item.id}
                  activeOpacity={0.75}
                >
                  {processingId === item.id ? (
                    <ActivityIndicator size="small" color="#10b981" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle-outline" size={15} color="#10b981" style={{ marginRight: 5 }} />
                      <Text style={[styles.actionBtnText, { color: '#10b981' }]} allowFontScaling={false}>
                        Reactivate
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      {/* Read-Only Billing Modal */}
      <Modal visible={!!viewItem} animationType="slide" transparent onRequestClose={() => setViewItem(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.cardBackground || '#ffffff', borderColor: colors.border || '#e2e8f0', paddingBottom: 24 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border || '#e2e8f0' }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#d97706' }} allowFontScaling={false}>
                  INACTIVE RESIDENT ARCHIVE (READ-ONLY)
                </Text>
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.textPrimary, marginTop: 2 }} allowFontScaling={false}>
                  {viewItem?.title}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setViewItem(null)} style={{ padding: 6 }}>
                <Ionicons name="close" size={22} color={colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: 14, maxHeight: 480 }}>
              {loadingDetails ? (
                <View style={{ padding: 36, alignItems: 'center' }}>
                  <ActivityIndicator size="large" color="#2563eb" />
                </View>
              ) : (
                <View style={{ gap: 12, paddingBottom: 24 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    <View style={[styles.statBox, { borderColor: colors.border || '#e2e8f0', backgroundColor: colors.cardBackground || '#ffffff' }]}>
                      <Text style={[styles.statLabel, { color: colors.textMuted }]} allowFontScaling={false}>TOTAL INVOICED</Text>
                      <Text style={[styles.statVal, { color: colors.textPrimary }]} allowFontScaling={false}>
                        ${Number(viewDetails?.summary?.totalInvoiced || 0).toLocaleString()}
                      </Text>
                    </View>
                    <View style={[styles.statBox, { borderColor: 'rgba(16,185,129,0.35)', backgroundColor: 'rgba(16,185,129,0.06)' }]}>
                      <Text style={[styles.statLabel, { color: '#10b981' }]} allowFontScaling={false}>TOTAL PAID</Text>
                      <Text style={[styles.statVal, { color: '#10b981' }]} allowFontScaling={false}>
                        ${Number(viewDetails?.summary?.totalPaid || 0).toLocaleString()}
                      </Text>
                    </View>
                    <View style={[styles.statBox, { borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.06)' }]}>
                      <Text style={[styles.statLabel, { color: '#ef4444' }]} allowFontScaling={false}>OUTSTANDING</Text>
                      <Text style={[styles.statVal, { color: '#ef4444' }]} allowFontScaling={false}>
                        ${Number(viewDetails?.summary?.totalOutstanding || 0).toLocaleString()}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.sectionHead, { color: colors.textSecondary }]} allowFontScaling={false}>
                    INVOICES ({viewDetails?.invoices?.length || 0})
                  </Text>
                  {!viewDetails?.invoices?.length ? (
                    <Text style={{ fontSize: 12, color: colors.textMuted, fontStyle: 'italic' }} allowFontScaling={false}>No invoices found.</Text>
                  ) : (
                    viewDetails.invoices.map((inv) => (
                      <View key={inv.id} style={[styles.rowItem, { borderColor: colors.border || '#e2e8f0' }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }} allowFontScaling={false}>
                            {inv.dueDate}
                          </Text>
                          <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }} allowFontScaling={false}>
                            Amt: ${Number(inv.amount).toLocaleString()} · Paid: ${Number(inv.paidAmount).toLocaleString()} · Bal: ${Number(inv.balance).toLocaleString()}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: inv.status === 'Paid' ? '#10b981' : '#ef4444' }} allowFontScaling={false}>
                          {inv.status}
                        </Text>
                      </View>
                    ))
                  )}

                  <Text style={[styles.sectionHead, { color: colors.textSecondary }]} allowFontScaling={false}>
                    PAID PAYMENTS ({viewDetails?.payments?.length || 0})
                  </Text>
                  {!viewDetails?.payments?.length ? (
                    <Text style={{ fontSize: 12, color: colors.textMuted, fontStyle: 'italic' }} allowFontScaling={false}>No payments found.</Text>
                  ) : (
                    viewDetails.payments.map((pay) => (
                      <View key={pay.id} style={[styles.rowItem, { borderColor: colors.border || '#e2e8f0' }]}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }} allowFontScaling={false}>
                            {pay.paidDate}
                          </Text>
                          <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }} allowFontScaling={false}>
                            {pay.paymentMethod}{pay.referenceNumber ? ` · ${pay.referenceNumber}` : ''}
                          </Text>
                        </View>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#10b981' }} allowFontScaling={false}>
                          ${Number(pay.amount).toLocaleString()}
                        </Text>
                      </View>
                    ))
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  backBtn: { padding: 6 },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerSub: { fontSize: 11, marginTop: 2 },
  countBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countBadgeText: { color: '#d97706', fontWeight: '800', fontSize: 12 },
  searchBoxWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 14,
    marginTop: 12,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: Platform.OS === 'ios' ? 8 : 4 },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyTitle: { fontSize: 16, fontWeight: '800', marginTop: 12 },
  emptySub: { fontSize: 12, textAlign: 'center', marginTop: 6 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  inactivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  inactivePillText: { fontSize: 10, fontWeight: '800', color: '#d97706' },
  dateText: { fontSize: 11 },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  cardSub: { fontSize: 12, marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  viewBtn: { backgroundColor: 'rgba(37, 99, 235, 0.08)', borderColor: 'rgba(37, 99, 235, 0.25)' },
  reactivateBtn: { backgroundColor: 'rgba(16, 185, 129, 0.08)', borderColor: 'rgba(16, 185, 129, 0.25)' },
  actionBtnText: { fontSize: 12, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 20, borderTopRightRadius: 20, borderWidth: 1, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', padding: 14, borderBottomWidth: 1 },
  statBox: { flex: 1, minWidth: '30%', padding: 10, borderRadius: 12, borderWidth: 1 },
  statLabel: { fontSize: 9, fontWeight: '800' },
  statVal: { fontSize: 15, fontWeight: '900', marginTop: 2 },
  sectionHead: { fontSize: 11, fontWeight: '800', marginTop: 4 },
  rowItem: { padding: 10, borderRadius: 10, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});

export default InactiveTenantsScreen;

