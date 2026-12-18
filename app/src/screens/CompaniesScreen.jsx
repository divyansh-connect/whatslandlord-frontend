import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppActivityIndicator as ActivityIndicator } from '../components/AppActivityIndicator';
import apiClient from '../api/client';
import { useAuthStore } from '../store/useStore';
import { useThemeColors } from '../theme';

const getPlanCycleLabel = (planType) => {
  const t = String(planType || '').toUpperCase();
  if (t === 'YEARLY') return 'Yearly Billing';
  if (t === 'MONTHLY') return 'Monthly Billing';
  return '14-Day Trial Billing';
};

const formatPlanOptionLabel = (plan) => {
  const price = Number(plan?.price || 0);
  const name = plan?.name || 'Plan';
  if (price === 0 || name.toLowerCase().includes('trial')) {
    return `${name} ($0/mo)`;
  }
  return `${name} ($${price}/mo)`;
};

export const CompaniesScreen = () => {
  const { logout, refreshAccessToken } = useAuthStore();
  const { colors, isDarkMode } = useThemeColors();
  const styles = getStyles(colors, isDarkMode);

  const [companies, setCompanies] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Create Modal
  const [createVisible, setCreateVisible] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [createPlanOpen, setCreatePlanOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    code: '',
    contactName: '',
    email: '',
    password: '',
    phone: '',
    planName: 'Free Trial',
  });

  // Edit Modal
  const [editVisible, setEditVisible] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editPlanOpen, setEditPlanOpen] = useState(false);
  const [editTargetId, setEditTargetId] = useState(null);
  const [editEmail, setEditEmail] = useState('');
  const [editForm, setEditForm] = useState({
    name: '',
    code: '',
    contactName: '',
    phone: '',
    address: '',
    planName: 'Free Trial',
  });

  // Details Modal
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [selectedDetails, setSelectedDetails] = useState(null);

  const fetchData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [compRes, plansRes] = await Promise.all([
        apiClient.get('/superadmin/companies', logout, refreshAccessToken),
        apiClient
          .get('/superadmin/plans', logout, refreshAccessToken)
          .catch(() => apiClient.get('/auth/plans', logout, refreshAccessToken).catch(() => [])),
      ]);

      const compList = Array.isArray(compRes) ? compRes : Array.isArray(compRes?.data) ? compRes.data : [];
      const planList = Array.isArray(plansRes) ? plansRes : Array.isArray(plansRes?.data) ? plansRes.data : [];

      setCompanies(compList);
      setPlans(planList);

      if (planList.length > 0) {
        const trialPlan = planList.find((p) => String(p.name || '').toLowerCase().includes('trial'));
        const defaultName = (trialPlan || planList[0]).name;
        setCreateForm((prev) => ({
          ...prev,
          planName: prev.planName && planList.some((p) => p.name === prev.planName) ? prev.planName : defaultName,
        }));
      }
    } catch (e) {
      console.log('CompaniesScreen fetch error:', e.message);
      setCompanies([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [logout, refreshAccessToken]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredCompanies = companies.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      String(c.name || '').toLowerCase().includes(q) ||
      String(c.code || '').toLowerCase().includes(q) ||
      String(c.contactName || '').toLowerCase().includes(q) ||
      String(c.email || '').toLowerCase().includes(q) ||
      String(c.planName || '').toLowerCase().includes(q)
    );
  });

  const openCreateModal = () => {
    const trialPlan = plans.find((p) => String(p.name || '').toLowerCase().includes('trial'));
    setCreateForm({
      name: '',
      code: '',
      contactName: '',
      email: '',
      password: '',
      phone: '',
      planName: (trialPlan || plans[0])?.name || 'Free Trial',
    });
    setShowPassword(false);
    setCreatePlanOpen(false);
    setCreateVisible(true);
  };

  const handleCreateCompany = async () => {
    if (!createForm.name.trim() || !createForm.code.trim() || !createForm.email.trim() || !createForm.password) {
      Alert.alert('Validation Error', 'Company Name, Code, Email Address, and Password are required.');
      return;
    }

    try {
      setCreating(true);
      await apiClient.post(
        '/superadmin/companies',
        {
          name: createForm.name.trim(),
          code: createForm.code.trim().toUpperCase(),
          contactName: createForm.contactName.trim(),
          email: createForm.email.trim(),
          password: createForm.password,
          phone: createForm.phone.trim(),
          planName: createForm.planName,
        },
        logout,
        refreshAccessToken
      );

      setCreateVisible(false);
      Alert.alert('Success', 'Company created successfully.');
      fetchData(true);
    } catch (e) {
      Alert.alert('Create Failed', e.message || 'Could not create company.');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenDetails = async (company) => {
    setSelectedDetails(company);
    setDetailsVisible(true);
    try {
      setDetailsLoading(true);
      const res = await apiClient.get(`/superadmin/companies/${company.id}`, logout, refreshAccessToken);
      const detail = res?.data || res;
      if (detail) setSelectedDetails(detail);
    } catch (e) {
      console.log('Fetch company details error:', e.message);
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleOpenEdit = (company) => {
    setEditTargetId(company.id);
    setEditEmail(company.email || '');
    setEditPlanOpen(false);
    setEditForm({
      name: company.name || '',
      code: company.code || '',
      contactName: company.contactName || '',
      phone: company.phone || '',
      address: company.address || '',
      planName: company.planName || plans[0]?.name || 'Free Trial',
    });
    setEditVisible(true);
  };

  const handleSaveEdit = async () => {
    if (!editForm.name.trim() || !editForm.code.trim()) {
      Alert.alert('Validation Error', 'Company Name and Code are required.');
      return;
    }
    try {
      setSavingEdit(true);
      await apiClient.put(
        `/superadmin/companies/${editTargetId}`,
        {
          name: editForm.name.trim(),
          code: editForm.code.trim().toUpperCase(),
          contactName: editForm.contactName.trim(),
          phone: editForm.phone.trim(),
          address: editForm.address.trim(),
          planName: editForm.planName,
        },
        logout,
        refreshAccessToken
      );
      setEditVisible(false);
      Alert.alert('Updated', 'Company updated successfully.');
      fetchData(true);
    } catch (e) {
      Alert.alert('Update Failed', e.message || 'Could not update company.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = (company) => {
    const isSuspended = String(company.status || '').toLowerCase() === 'suspended';
    const nextStatus = isSuspended ? 'Active' : 'Suspended';
    Alert.alert(
      `${isSuspended ? 'Activate' : 'Suspend'} Company`,
      `Are you sure you want to set ${company.name} to ${nextStatus}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isSuspended ? 'Activate' : 'Suspend',
          style: isSuspended ? 'default' : 'destructive',
          onPress: async () => {
            try {
              await apiClient.put(
                `/superadmin/companies/${company.id}`,
                { status: nextStatus },
                logout,
                refreshAccessToken
              );
              fetchData(true);
            } catch (e) {
              Alert.alert('Error', e.message || 'Failed to update status.');
            }
          },
        },
      ]
    );
  };

  const handleDeleteCompany = (company) => {
    Alert.alert(
      'Delete Company',
      `Permanently delete ${company.name}? All company data and users will be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.delete(`/superadmin/companies/${company.id}`, logout, refreshAccessToken);
              setCompanies((prev) => prev.filter((item) => item.id !== company.id));
            } catch (e) {
              Alert.alert('Delete Failed', e.message || 'Could not delete company.');
            }
          },
        },
      ]
    );
  };

  const planOptions = plans.length > 0 ? plans : [{ id: 'trial', name: 'Free Trial', price: 0 }];

  const renderPlanDropdown = (selectedPlanName, isOpen, setOpen, onSelect) => {
    const matchedPlan =
      planOptions.find((pl) => pl.name === selectedPlanName) ||
      { name: selectedPlanName || 'Free Trial', price: 0 };

    return (
      <View style={styles.dropdownWrap}>
        <TouchableOpacity
          style={[styles.dropdownTrigger, isOpen && styles.dropdownTriggerActive]}
          onPress={() => setOpen((prev) => !prev)}
          activeOpacity={0.8}
        >
          <Text style={styles.dropdownTriggerText} numberOfLines={1} allowFontScaling={false}>
            {formatPlanOptionLabel(matchedPlan)}
          </Text>
          <Ionicons
            name={isOpen ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={colors.textSecondary}
          />
        </TouchableOpacity>

        {isOpen && (
          <View style={styles.dropdownMenu}>
            {planOptions.map((pl, idx) => {
              const selected = selectedPlanName === pl.name;
              const isLast = idx === planOptions.length - 1;
              return (
                <TouchableOpacity
                  key={pl.id || pl.name}
                  style={[
                    styles.dropdownOption,
                    !isLast && styles.dropdownOptionBorder,
                    selected && styles.dropdownOptionSelected,
                  ]}
                  onPress={() => {
                    onSelect(pl.name);
                    setOpen(false);
                  }}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[styles.dropdownOptionText, selected && styles.dropdownOptionTextSelected]}
                    allowFontScaling={false}
                  >
                    {formatPlanOptionLabel(pl)}
                  </Text>
                  {selected && <Ionicons name="checkmark" size={16} color="#2563eb" />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  if (loading && companies.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText} allowFontScaling={false}>
          Loading Companies Directory...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => fetchData(true)} tintColor="#2563eb" />
        }
      >
        {/* Header matching Web */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.title} allowFontScaling={false}>
              Companies Directory
            </Text>
            <Text style={styles.subtitle} allowFontScaling={false}>
              Manage SaaS client companies, config &amp; resource usage.
            </Text>
          </View>
          <TouchableOpacity style={styles.createBtn} onPress={openCreateModal} activeOpacity={0.85}>
            <Ionicons name="add" size={16} color="#ffffff" />
            <Text style={styles.createBtnText} allowFontScaling={false}>
              Create
            </Text>
          </TouchableOpacity>
        </View>

        {/* Search */}
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search companies..."
            placeholderTextColor={colors.placeholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
            allowFontScaling={false}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        {/* Companies List */}
        {filteredCompanies.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="business-outline" size={34} color={colors.textMuted} />
            <Text style={styles.emptyTitle} allowFontScaling={false}>
              No companies found
            </Text>
            <Text style={styles.emptySubtitle} allowFontScaling={false}>
              {searchQuery ? 'Try another search query.' : 'Tap + Create Company to onboard a new client.'}
            </Text>
          </View>
        ) : (
          filteredCompanies.map((company) => {
            const isSuspended = String(company.status || '').toLowerCase() === 'suspended';
            const planLabel = company.planName || '14-Day Free Trial';
            const mainContactLine = [company.contactName, company.email].filter(Boolean).join(' · ') || '—';

            return (
              <View key={company.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.companyName} numberOfLines={1} allowFontScaling={false}>
                      {company.name}
                    </Text>
                    <View style={styles.codeChip}>
                      <Text style={styles.codeChipText} allowFontScaling={false}>
                        {company.code}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.cardBadgesRight}>
                    <View style={styles.planPill}>
                      <Text style={styles.planPillText} numberOfLines={1} allowFontScaling={false}>
                        {planLabel}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor: isSuspended
                            ? 'rgba(239, 68, 68, 0.14)'
                            : isDarkMode
                            ? 'rgba(16, 185, 129, 0.18)'
                            : '#ecfdf5',
                          borderColor: isSuspended ? 'rgba(239, 68, 68, 0.35)' : 'rgba(16, 185, 129, 0.35)',
                        },
                      ]}
                    >
                      <Text
                        style={[styles.statusBadgeText, { color: isSuspended ? '#ef4444' : '#10b981' }]}
                        allowFontScaling={false}
                      >
                        {company.status || 'Active'}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.cardBottomRow}>
                  <View style={styles.compactMetaCol}>
                    <Text style={styles.compactMetaName} numberOfLines={1} allowFontScaling={false}>
                      {company.contactName || '—'}
                    </Text>
                    <Text style={styles.compactMetaEmail} numberOfLines={1} allowFontScaling={false}>
                      {company.email || '—'}
                    </Text>
                  </View>

                  {/* 4 Web-style compact icon actions */}
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      style={styles.iconActionBtn}
                      onPress={() => handleOpenDetails(company)}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="eye-outline" size={15} color={colors.textSecondary} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.iconActionBtn, styles.actionBtnBlue]}
                      onPress={() => handleOpenEdit(company)}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="create-outline" size={15} color="#2563eb" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.iconActionBtn, isSuspended ? styles.actionBtnGreen : styles.actionBtnAmber]}
                      onPress={() => handleToggleStatus(company)}
                      activeOpacity={0.75}
                    >
                      <Ionicons
                        name={isSuspended ? 'checkmark-circle-outline' : 'ban-outline'}
                        size={15}
                        color={isSuspended ? '#10b981' : '#d97706'}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.iconActionBtn, styles.actionBtnRed]}
                      onPress={() => handleDeleteCompany(company)}
                      activeOpacity={0.75}
                    >
                      <Ionicons name="trash-outline" size={15} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Create New Company Modal (1-to-1 with Web NewCompanyPage) */}
      <Modal visible={createVisible} transparent animationType="fade" onRequestClose={() => setCreateVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle} allowFontScaling={false}>
                  Create New Company
                </Text>
                <Text style={styles.modalSubtitle} allowFontScaling={false}>
                  Register a new subscriber tenant onto the SaaS platform.
                </Text>
              </View>
              <TouchableOpacity onPress={() => setCreateVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel} allowFontScaling={false}>
                COMPANY NAME *
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Enter company name"
                placeholderTextColor={colors.placeholder}
                value={createForm.name}
                onChangeText={(t) => setCreateForm((p) => ({ ...p, name: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                COMPANY CODE *
              </Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. APEX"
                placeholderTextColor={colors.placeholder}
                autoCapitalize="characters"
                value={createForm.code}
                onChangeText={(t) => setCreateForm((p) => ({ ...p, code: t.toUpperCase() }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                PRIMARY CONTACT PERSON
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Sarah Davis"
                placeholderTextColor={colors.placeholder}
                value={createForm.contactName}
                onChangeText={(t) => setCreateForm((p) => ({ ...p, contactName: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                EMAIL ADDRESS *
              </Text>
              <TextInput
                style={styles.input}
                placeholder="admin@company.com"
                placeholderTextColor={colors.placeholder}
                keyboardType="email-address"
                autoCapitalize="none"
                value={createForm.email}
                onChangeText={(t) => setCreateForm((p) => ({ ...p, email: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                PASSWORD *
              </Text>
              <View style={styles.passwordWrap}>
                <TextInput
                  style={styles.passwordInput}
                  placeholder="••••••••"
                  placeholderTextColor={colors.placeholder}
                  secureTextEntry={!showPassword}
                  value={createForm.password}
                  onChangeText={(t) => setCreateForm((p) => ({ ...p, password: t }))}
                  allowFontScaling={false}
                />
                <TouchableOpacity onPress={() => setShowPassword((s) => !s)} style={{ paddingHorizontal: 10 }}>
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                PHONE NUMBER
              </Text>
              <TextInput
                style={styles.input}
                placeholder="555-0199"
                placeholderTextColor={colors.placeholder}
                keyboardType="phone-pad"
                value={createForm.phone}
                onChangeText={(t) => setCreateForm((p) => ({ ...p, phone: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                SUBSCRIPTION PLAN
              </Text>
              {renderPlanDropdown(createForm.planName, createPlanOpen, setCreatePlanOpen, (name) =>
                setCreateForm((p) => ({ ...p, planName: name }))
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setCreateVisible(false)} disabled={creating}>
                <Text style={styles.cancelBtnText} allowFontScaling={false}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.submitBtn} onPress={handleCreateCompany} disabled={creating}>
                {creating ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.submitBtnText} allowFontScaling={false}>
                    Create Company
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Company Modal (1-to-1 with Web EditCompanyPage) */}
      <Modal visible={editVisible} transparent animationType="fade" onRequestClose={() => setEditVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle} allowFontScaling={false}>
                  Edit Company
                </Text>
                <Text style={styles.modalSubtitle} allowFontScaling={false}>
                  Update company profile &amp; subscription tier.
                </Text>
              </View>
              <TouchableOpacity onPress={() => setEditVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <Text style={styles.fieldLabel} allowFontScaling={false}>
                COMPANY NAME *
              </Text>
              <TextInput
                style={styles.input}
                value={editForm.name}
                onChangeText={(t) => setEditForm((p) => ({ ...p, name: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                COMPANY CODE *
              </Text>
              <TextInput
                style={styles.input}
                autoCapitalize="characters"
                value={editForm.code}
                onChangeText={(t) => setEditForm((p) => ({ ...p, code: t.toUpperCase() }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                EMAIL ADDRESS (LOCKED)
              </Text>
              <View style={[styles.input, styles.disabledInput]}>
                <Text style={{ color: colors.textMuted, fontSize: 13.5 }} allowFontScaling={false}>
                  {editEmail || '—'}
                </Text>
              </View>

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                PRIMARY CONTACT PERSON
              </Text>
              <TextInput
                style={styles.input}
                value={editForm.contactName}
                onChangeText={(t) => setEditForm((p) => ({ ...p, contactName: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                PHONE NUMBER
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="phone-pad"
                value={editForm.phone}
                onChangeText={(t) => setEditForm((p) => ({ ...p, phone: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                ADDRESS
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Company address"
                placeholderTextColor={colors.placeholder}
                value={editForm.address}
                onChangeText={(t) => setEditForm((p) => ({ ...p, address: t }))}
                allowFontScaling={false}
              />

              <Text style={styles.fieldLabel} allowFontScaling={false}>
                SUBSCRIPTION PLAN
              </Text>
              {renderPlanDropdown(editForm.planName, editPlanOpen, setEditPlanOpen, (name) =>
                setEditForm((p) => ({ ...p, planName: name }))
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setEditVisible(false)} disabled={savingEdit}>
                <Text style={styles.cancelBtnText} allowFontScaling={false}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.submitBtn} onPress={handleSaveEdit} disabled={savingEdit}>
                {savingEdit ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.submitBtnText} allowFontScaling={false}>
                    Save Changes
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* View Company Details Modal (1-to-1 with Web CompanyDetailsPage) */}
      <Modal visible={detailsVisible} transparent animationType="fade" onRequestClose={() => setDetailsVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle} allowFontScaling={false}>
                  {selectedDetails?.name || 'Company Details'}
                </Text>
                <Text style={styles.modalSubtitle} allowFontScaling={false}>
                  Code: {selectedDetails?.code || '—'} · {selectedDetails?.status || 'Active'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setDetailsVisible(false)}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {detailsLoading ? (
                <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color="#2563eb" />
                </View>
              ) : (
                <>
                  <Text style={styles.sectionMiniTitle} allowFontScaling={false}>
                    RESOURCE USAGE
                  </Text>
                  <View style={styles.usageGrid}>
                    <View style={styles.usageBox}>
                      <Text style={styles.usageVal} allowFontScaling={false}>
                        {selectedDetails?._count?.users ?? 0}
                      </Text>
                      <Text style={styles.usageLabel} allowFontScaling={false}>
                        Team Users
                      </Text>
                    </View>
                    <View style={styles.usageBox}>
                      <Text style={styles.usageVal} allowFontScaling={false}>
                        {selectedDetails?._count?.properties ?? 0}
                      </Text>
                      <Text style={styles.usageLabel} allowFontScaling={false}>
                        Properties
                      </Text>
                    </View>
                    <View style={styles.usageBox}>
                      <Text style={styles.usageVal} allowFontScaling={false}>
                        {selectedDetails?._count?.tenants ?? 0}
                      </Text>
                      <Text style={styles.usageLabel} allowFontScaling={false}>
                        Tenants
                      </Text>
                    </View>
                    <View style={styles.usageBox}>
                      <Text style={styles.usageVal} allowFontScaling={false}>
                        {selectedDetails?._count?.owners ?? 0}
                      </Text>
                      <Text style={styles.usageLabel} allowFontScaling={false}>
                        Owners
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.sectionMiniTitle, { marginTop: 14 }]} allowFontScaling={false}>
                    OPERATIONAL INFORMATION
                  </Text>
                  <View style={styles.detailCard}>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel} allowFontScaling={false}>Legal Name</Text>
                      <Text style={styles.infoValue} allowFontScaling={false}>{selectedDetails?.legalName || '—'}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel} allowFontScaling={false}>Contact</Text>
                      <Text style={styles.infoValue} allowFontScaling={false}>{selectedDetails?.contactName || '—'}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel} allowFontScaling={false}>Email</Text>
                      <Text style={styles.infoValue} allowFontScaling={false}>{selectedDetails?.email || '—'}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel} allowFontScaling={false}>Phone</Text>
                      <Text style={styles.infoValue} allowFontScaling={false}>{selectedDetails?.phone || '—'}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel} allowFontScaling={false}>Address</Text>
                      <Text style={styles.infoValue} allowFontScaling={false}>{selectedDetails?.address || '—'}</Text>
                    </View>
                    <View style={styles.infoRow}>
                      <Text style={styles.infoLabel} allowFontScaling={false}>Plan &amp; Cycle</Text>
                      <Text style={styles.infoValue} allowFontScaling={false}>
                        {selectedDetails?.planName || '14-Day Free Trial'} ({getPlanCycleLabel(selectedDetails?.planType)})
                      </Text>
                    </View>
                  </View>
                </>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.submitBtn, { flex: 1 }]}
                onPress={() => setDetailsVisible(false)}
              >
                <Text style={styles.submitBtnText} allowFontScaling={false}>
                  Close
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const getStyles = (colors, isDarkMode) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { padding: 16, paddingBottom: 60 },
    center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
    loadingText: { color: colors.textSecondary, marginTop: 10, fontSize: 13, fontWeight: '600' },

    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
    title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
    subtitle: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
    createBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: '#2563eb',
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: 10,
    },
    createBtnText: { color: '#ffffff', fontSize: 12.5, fontWeight: '800' },

    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      borderRadius: 11,
      paddingHorizontal: 12,
      height: 44,
      marginBottom: 14,
      gap: 8,
    },
    searchInput: { flex: 1, color: colors.textPrimary, fontSize: 13.5 },

    emptyCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      borderRadius: 14,
      padding: 28,
      alignItems: 'center',
    },
    emptyTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginTop: 10 },
    emptySubtitle: { fontSize: 12.5, color: colors.textSecondary, marginTop: 4, textAlign: 'center' },

    card: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      borderRadius: 14,
      paddingHorizontal: 15,
      paddingVertical: 14,
      marginBottom: 11,
    },
    cardTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 8,
    },
    cardTitleRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minWidth: 0,
    },
    companyName: { fontSize: 15.5, fontWeight: '800', color: colors.textPrimary, flexShrink: 1 },
    codeChip: {
      backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.2)' : '#eff6ff',
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: 5,
    },
    codeChipText: { color: '#2563eb', fontSize: 10.5, fontWeight: '800' },
    cardBadgesRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    planPill: {
      backgroundColor: isDarkMode ? '#334155' : '#f1f5f9',
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: 6,
      maxWidth: 116,
    },
    planPillText: { fontSize: 11, fontWeight: '700', color: colors.textPrimary },
    statusBadge: { paddingHorizontal: 8, paddingVertical: 3.5, borderRadius: 6, borderWidth: 1 },
    statusBadgeText: { fontSize: 11, fontWeight: '800' },
    cardBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 10,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor: colors.divider,
    },
    compactMetaCol: { flex: 1, gap: 2 },
    compactMetaName: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    compactMetaEmail: {
      fontSize: 12,
      color: colors.textSecondary,
    },

    infoRows: {
      borderTopWidth: 1,
      borderTopColor: colors.divider,
      paddingTop: 10,
      gap: 7,
    },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    infoLabel: { fontSize: 12.5, color: colors.textSecondary, fontWeight: '500' },
    infoValue: { fontSize: 12.5, color: colors.textPrimary, fontWeight: '700', textAlign: 'right', flex: 1 },

    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    iconActionBtn: {
      width: 32,
      height: 32,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc',
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    actionBtnBlue: {
      backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.14)' : '#eff6ff',
      borderColor: 'rgba(37, 99, 235, 0.28)',
    },
    actionBtnAmber: {
      backgroundColor: isDarkMode ? 'rgba(245, 158, 11, 0.14)' : '#fffbeb',
      borderColor: 'rgba(245, 158, 11, 0.3)',
    },
    actionBtnGreen: {
      backgroundColor: isDarkMode ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5',
      borderColor: 'rgba(16, 185, 129, 0.3)',
    },
    actionBtnRed: {
      backgroundColor: isDarkMode ? 'rgba(239, 68, 68, 0.14)' : '#fef2f2',
      borderColor: 'rgba(239, 68, 68, 0.28)',
    },
    actionBtnText: { fontSize: 11.5, fontWeight: '700', color: colors.textPrimary },

    modalBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(15, 23, 42, 0.65)',
      justifyContent: 'center',
      padding: 18,
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      maxHeight: '88%',
      overflow: 'hidden',
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      padding: 16,
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
      gap: 10,
    },
    modalTitle: { fontSize: 17, fontWeight: '800', color: colors.textPrimary },
    modalSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    modalBody: { paddingHorizontal: 16, paddingVertical: 12 },
    fieldLabel: {
      fontSize: 10.5,
      fontWeight: '800',
      color: colors.textSecondary,
      marginBottom: 5,
      marginTop: 8,
      letterSpacing: 0.4,
    },
    input: {
      backgroundColor: colors.inputBackground,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.textPrimary,
      fontSize: 13.5,
    },
    disabledInput: { justifyContent: 'center', opacity: 0.7 },
    passwordWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.inputBackground,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: 10,
    },
    passwordInput: {
      flex: 1,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.textPrimary,
      fontSize: 13.5,
    },
    dropdownWrap: { marginTop: 2, marginBottom: 10 },
    dropdownTrigger: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.inputBackground,
      borderWidth: 1,
      borderColor: colors.inputBorder,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 11,
    },
    dropdownTriggerActive: {
      borderColor: '#2563eb',
    },
    dropdownTriggerText: {
      flex: 1,
      fontSize: 13.5,
      fontWeight: '700',
      color: colors.textPrimary,
      paddingRight: 8,
    },
    dropdownMenu: {
      marginTop: 6,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      borderRadius: 10,
      overflow: 'hidden',
    },
    dropdownOption: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    dropdownOptionBorder: {
      borderBottomWidth: 1,
      borderBottomColor: colors.divider,
    },
    dropdownOptionSelected: {
      backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.16)' : '#eff6ff',
    },
    dropdownOptionText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
    dropdownOptionTextSelected: { color: '#2563eb', fontWeight: '800' },

    modalFooter: {
      flexDirection: 'row',
      gap: 10,
      padding: 14,
      borderTopWidth: 1,
      borderTopColor: colors.divider,
    },
    cancelBtn: {
      flex: 1,
      backgroundColor: colors.buttonSecondary,
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
    },
    cancelBtnText: { fontSize: 13.5, fontWeight: '700', color: colors.textPrimary },
    submitBtn: {
      flex: 1,
      backgroundColor: '#2563eb',
      borderRadius: 10,
      paddingVertical: 12,
      alignItems: 'center',
    },
    submitBtnText: { fontSize: 13.5, fontWeight: '800', color: '#ffffff' },

    sectionMiniTitle: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, marginBottom: 8, letterSpacing: 0.4 },
    usageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    usageBox: {
      width: '48%',
      backgroundColor: colors.inputBackground,
      borderRadius: 10,
      padding: 10,
      borderWidth: 1,
      borderColor: colors.cardBorder,
    },
    usageVal: { fontSize: 18, fontWeight: '800', color: '#2563eb' },
    usageLabel: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2, fontWeight: '600' },
    detailCard: {
      backgroundColor: colors.inputBackground,
      borderRadius: 10,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.cardBorder,
      gap: 8,
    },
  });
