import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  Animated,
  Easing,
  Platform,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
  Linking,
} from 'react-native';
import { AppActivityIndicator as ActivityIndicator } from '../components/AppActivityIndicator';
import apiClient from '../api/client';
import { useAuthStore, useThemeStore, safeStorage } from '../store/useStore';
import { useThemeColors } from '../theme';
import { Ionicons } from '@expo/vector-icons';
import { tenantSchema } from '../validations/mobile.validation';
import { CustomDatePicker } from '../components/CustomDatePicker';
import { softDeleteToBin } from '../utils/restoreBinHelper';

const normalizeGender = (g) => {
  if (!g) return 'Male';
  const s = String(g).trim().toLowerCase();
  if (s === 'female') return 'Female';
  if (s === 'other' || s.startsWith('oth')) return 'Other';
  return 'Male';
};

const formatUnitDisplay = (u) => {
  if (!u) return '';
  const str = String(u).trim();
  return str.toLowerCase().startsWith('unit') ? str : `Unit ${str}`;
};

// Animated Touchable Wrapper Component
const AnimatedTouchable = ({ children, onPress, style, disabled }) => {
  const scaleValue = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleValue, {
      toValue: 0.96,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleValue, {
      toValue: 1,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  };

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      disabled={disabled}
    >
      <Animated.View style={[style, { transform: [{ scale: scaleValue }] }]}>
        {children}
      </Animated.View>
    </TouchableOpacity>
  );
};

// Shimmer Skeleton Loader for Tenants
const SkeletonItem = ({ width: w, height: h, borderRadius = 8, style, isDarkMode }) => {
  const animatedValue = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, { toValue: 0.85, duration: 750, useNativeDriver: true }),
        Animated.timing(animatedValue, { toValue: 0.3, duration: 750, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [animatedValue]);
  const baseColor = isDarkMode ? 'rgba(255, 255, 255, 0.10)' : 'rgba(0, 0, 0, 0.07)';
  return (
    <Animated.View
      style={[
        { width: w || '100%', height: h || 20, borderRadius, backgroundColor: baseColor, opacity: animatedValue },
        style,
      ]}
    />
  );
};

const TenantsSkeleton = ({ isDarkMode }) => {
  const cardBg = isDarkMode ? '#1e293b' : '#ffffff';
  const cardBorder = isDarkMode ? '#334155' : '#e2e8f0';

  return (
    <View style={{ paddingTop: 4 }}>
      {[1, 2, 3, 4].map((i) => (
        <View
          key={i}
          style={{
            backgroundColor: cardBg,
            borderRadius: 16,
            padding: 16,
            marginBottom: 12,
            borderWidth: 1,
            borderColor: cardBorder,
          }}
        >
          {/* Header Row: Avatar + Tenant Name & Unit + Status Badge */}
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <SkeletonItem width={44} height={44} borderRadius={22} style={{ marginRight: 12 }} isDarkMode={isDarkMode} />
            <View style={{ flex: 1 }}>
              <SkeletonItem width="55%" height={16} borderRadius={5} style={{ marginBottom: 6 }} isDarkMode={isDarkMode} />
              <SkeletonItem width="75%" height={12} borderRadius={4} isDarkMode={isDarkMode} />
            </View>
            <SkeletonItem width={60} height={22} borderRadius={11} isDarkMode={isDarkMode} />
          </View>

          {/* Lease & Rent Stat Box */}
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              backgroundColor: isDarkMode ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
              borderRadius: 10,
              padding: 10,
              marginBottom: 12,
            }}
          >
            <View style={{ flex: 1 }}>
              <SkeletonItem width="50%" height={10} borderRadius={4} style={{ marginBottom: 4 }} isDarkMode={isDarkMode} />
              <SkeletonItem width="70%" height={14} borderRadius={4} isDarkMode={isDarkMode} />
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <SkeletonItem width="40%" height={10} borderRadius={4} style={{ marginBottom: 4 }} isDarkMode={isDarkMode} />
              <SkeletonItem width="60%" height={14} borderRadius={4} isDarkMode={isDarkMode} />
            </View>
          </View>

          {/* Action Row */}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <SkeletonItem width={68} height={28} borderRadius={6} isDarkMode={isDarkMode} />
            <SkeletonItem width={68} height={28} borderRadius={6} isDarkMode={isDarkMode} />
          </View>
        </View>
      ))}
    </View>
  );
};

export const TenantsScreen = ({
  initialStatusFilter = 'All',
  initialAdoptionFilter = null,
  targetTenantId = null,
  onNavigate,
  onBack,
}) => {
  const { logout, refreshAccessToken } = useAuthStore();
  const { language } = useThemeStore();
  const { colors, isDarkMode } = useThemeColors();
  const styles = getStyles(colors, isDarkMode);
  const [tenants, setTenants] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTenant, setSelectedTenant] = useState(null);
  const [tenantDetailTab, setTenantDetailTab] = useState('overview');
  const [tenantDetailExtra, setTenantDetailExtra] = useState({ tenant: null, payments: [], workOrders: [], loading: false });

  const handleOpenTenantView = async (item) => {
    setSelectedTenant(item);
    setTenantDetailTab('overview');
    setTenantDetailExtra({ tenant: item, payments: [], workOrders: [], loading: true });
    try {
      const [tRes, payRes, woRes] = await Promise.all([
        apiClient.get(`/tenants/${item.id}`, logout, refreshAccessToken).catch(() => null),
        apiClient.get('/payments', logout, refreshAccessToken).catch(() => null),
        apiClient.get('/work-orders', logout, refreshAccessToken).catch(() => null),
      ]);
      const fullTenant = tRes?.data || tRes || item;
      const allPayments = Array.isArray(payRes) ? payRes : (payRes?.data || []);
      const allWOs = Array.isArray(woRes) ? woRes : (woRes?.data || []);
      setTenantDetailExtra({
        tenant: fullTenant,
        payments: allPayments.filter((p) => p.tenantId === item.id || p.tenant?.id === item.id),
        workOrders: allWOs.filter((w) => w.tenantId === item.id || (fullTenant.unitId && w.unitId === fullTenant.unitId)),
        loading: false,
      });
    } catch {
      setTenantDetailExtra((prev) => ({ ...prev, loading: false }));
    }
  };

  // Add Tenant Modal Forms Active States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // --- Add Tenant Form States (Matching Web Frontend NewTenantPage 1-to-1) ---
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [preferredName, setPreferredName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('Male');
  const [nationality, setNationality] = useState('');
  const [showTenantExtraDetails, setShowTenantExtraDetails] = useState(false);

  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [password, setPassword] = useState('');
  const [smsOptIn, setSmsOptIn] = useState(false);

  const [idType, setIdType] = useState('Driver License');
  const [idNumber, setIdNumber] = useState('');

  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRelationship, setEmergencyRelationship] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  const [empName, setEmpName] = useState('');
  const [empPosition, setEmpPosition] = useState('');
  const [empIncome, setEmpIncome] = useState('');
  const [empStatus, setEmpStatus] = useState('Full-Time');

  const [currentAddress, setCurrentAddress] = useState('');
  const [previousAddress, setPreviousAddress] = useState('');

  const [petsList, setPetsList] = useState([]);
  const [vehiclesList, setVehiclesList] = useState([]);

  const [tStatus, setTStatus] = useState('Active');
  const [tenantErrors, setTenantErrors] = useState({});
  const [showDobPicker, setShowDobPicker] = useState(false);

  // Dropdowns active states
  const [showGenderDropdown, setShowGenderDropdown] = useState(false);
  const [showIdDropdown, setShowIdDropdown] = useState(false);
  const [showEmpDropdown, setShowEmpDropdown] = useState(false);
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  const runEntryAnimation = () => {
    fadeAnim.setValue(0);
    slideAnim.setValue(30);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 450,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Fetch live tenants
  const fetchLiveTenantsData = async () => {
    try {
      setLoading(true);
      const [tenantsRes, unitsRes] = await Promise.all([
        apiClient.get('/tenants', logout, refreshAccessToken).catch(() => null),
        apiClient.get('/units', logout, refreshAccessToken).catch(() => null),
      ]);

      const rawTenants = Array.isArray(tenantsRes) ? tenantsRes : (tenantsRes?.data || []);
      const rawUnits = Array.isArray(unitsRes) ? unitsRes : (unitsRes?.data || []);

      setTenants(rawTenants);
      setUnits(rawUnits);
    } catch (e) {
      console.log('Error fetching tenants list:', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      runEntryAnimation();
    }
  };

  useEffect(() => {
    fetchLiveTenantsData();
  }, []);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchLiveTenantsData();
  };

  const handleDeleteTenant = (id, name) => {
    Alert.alert(
      'Delete Tenant',
      `Are you sure you want to delete resident "${name}"? This will dissolve lease assignments and invoice ties in their account ledger.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              const target = tenants.find((t) => t.id === id);
              await softDeleteToBin({
                entityType: 'Tenant',
                entityId: id,
                title: name || (target ? `${target.firstName || ''} ${target.lastName || ''}`.trim() : 'Tenant'),
                subtitle: target?.email || target?.phone || '',
                data: target || { id, firstName: name },
                logout,
                refreshAccessToken,
              });
              Alert.alert('Success', 'Tenant moved to Restore Bin successfully');
              fetchLiveTenantsData();
            } catch (err) {
              Alert.alert('Error', err.message || 'Failed to delete tenant');
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleMarkInactiveTenant = (id, name) => {
    Alert.alert(
      'Mark Tenant as Inactive',
      `Mark "${name}" as Inactive? Their invoices, payments & balance will be hidden from active screens and financial reports, and their unit will become Vacant. You can reactivate them anytime from Inactive Tenants.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark Inactive',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              const target = tenants.find((t) => t.id === id);
              await softDeleteToBin({
                entityType: 'Tenant',
                entityId: id,
                title: name || (target ? `${target.firstName || ''} ${target.lastName || ''}`.trim() : 'Tenant'),
                subtitle: target?.email || target?.phone || '',
                data: { ...(target || { id, firstName: name }), archivedReason: 'inactive' },
                logout,
                refreshAccessToken,
              });
              Alert.alert('Success', `"${name}" marked as Inactive and moved to Inactive Tenants.`);
              fetchLiveTenantsData();
            } catch (err) {
              Alert.alert('Error', err.message || 'Failed to mark tenant inactive');
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleCreateTenant = async () => {
    if (submitting) return;
    setTenantErrors({});

    const finalGender = normalizeGender(gender);
    const payload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      preferredName: preferredName.trim() || undefined,
      dob: dob.trim() || undefined,
      gender: finalGender,
      nationality: finalGender,

      email: email.trim(),
      phone: phone.trim(),
      altPhone: altPhone.trim() || undefined,
      password: password.trim() || undefined,

      idType,
      idNumber: idNumber.trim() || undefined,

      emergencyName: emergencyName.trim() || undefined,
      emergencyRelationship: emergencyRelationship.trim() || undefined,
      emergencyPhone: emergencyPhone.trim() || undefined,

      employer: empName.trim() || undefined,
      position: empPosition.trim() || undefined,
      monthlyIncome: empIncome ? Number(empIncome) : undefined,
      employmentStatus: empStatus,

      currentAddress: currentAddress.trim() || undefined,
      previousAddress: previousAddress.trim() || undefined,

      pets: petsList.length > 0 ? petsList : undefined,
      vehicles: vehiclesList.length > 0 ? vehiclesList : undefined,
      role: 'Tenant',
      smsOptIn,
      consentSource: 'app_manager_add_tenant',
    };

    const valRes = tenantSchema.safeParse(payload);
    if (!valRes.success) {
      const errs = {};
      valRes.error.issues.forEach(issue => {
        errs[issue.path[0]] = issue.message;
      });
      setTenantErrors(errs);
      return;
    }

    try {
      setSubmitting(true);
      const res = await apiClient.post('/tenants', payload, logout, refreshAccessToken);
      const createdId = res?.data?.id || res?.id;
      if (createdId) {
        await safeStorage.setItem('tenant_gender_' + createdId, finalGender);
      }
      Alert.alert('Success', 'Tenant profile registered successfully.');
      setIsAddOpen(false);

      // Reset
      setFirstName('');
      setLastName('');
      setPreferredName('');
      setDob('');
      setGender('Male');
      setNationality('');
      setShowTenantExtraDetails(false);
      setEmail('');
      setPhone('');
      setAltPhone('');
      setPassword('');
      setSmsOptIn(false);
      setIdType('Driver License');
      setIdNumber('');
      setEmergencyName('');
      setEmergencyRelationship('');
      setEmergencyPhone('');
      setEmpName('');
      setEmpPosition('');
      setEmpIncome('');
      setEmpStatus('Full-Time');
      setCurrentAddress('');
      setPreviousAddress('');
      setPetsList([]);
      setVehiclesList([]);

      fetchLiveTenantsData();
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to register tenant');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Edit Tenant Handlers ---
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingTenantId, setEditingTenantId] = useState(null);

  const handleOpenEditTenant = async (item) => {
    setEditingTenantId(item.id);
    setFirstName(item.firstName || (item.name ? item.name.split(' ')[0] : ''));
    setLastName(item.lastName || (item.name ? item.name.split(' ').slice(1).join(' ') : ''));
    setPreferredName(item.preferredName || '');
    setDob(item.dob ? String(item.dob).split('T')[0] : '');

    const cachedG = item.id ? await safeStorage.getItem('tenant_gender_' + item.id) : null;
    const resolvedG = normalizeGender(cachedG || item.gender || (['Male', 'Female', 'Other'].includes(item.nationality) ? item.nationality : null) || 'Male');
    setGender(resolvedG);
    setNationality(item.nationality || 'American');

    setEmail(item.email || '');
    setPhone(item.phone || '');
    setAltPhone(item.altPhone || '');
    setPassword(''); // blank means keep unchanged

    setIdType(item.idType || 'Driver License');
    setIdNumber(item.idNumber || '');

    setEmergencyName(item.emergencyName || '');
    setEmergencyRelationship(item.emergencyRelationship || '');
    setEmergencyPhone(item.emergencyPhone || '');

    setEmpName(item.employer || item.employerName || '');
    setEmpPosition(item.position || '');
    setEmpIncome(item.monthlyIncome ? String(item.monthlyIncome) : '');
    setEmpStatus(item.employmentStatus || 'Full-Time');

    setCurrentAddress(item.currentAddress || '');
    setPreviousAddress(item.previousAddress || '');

    setPetsList(Array.isArray(item.pets) ? item.pets : []);
    setVehiclesList(Array.isArray(item.vehicles) ? item.vehicles : []);

    setTStatus(item.status || 'Active');
    setTenantErrors({});
    setIsEditOpen(true);
  };

  const handleUpdateTenant = async () => {
    if (submitting) return;
    setTenantErrors({});

    const finalGender = normalizeGender(gender);
    const payload = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      preferredName: preferredName.trim() || undefined,
      dob: dob ? String(dob).split('T')[0] : undefined,
      gender: finalGender,
      nationality: finalGender,

      email: email.trim(),
      phone: phone.trim(),
      altPhone: altPhone.trim() || undefined,
      password: password.trim() ? password.trim() : undefined,

      idType,
      idNumber: idNumber.trim() || undefined,

      emergencyName: emergencyName.trim() || undefined,
      emergencyRelationship: emergencyRelationship.trim() || undefined,
      emergencyPhone: emergencyPhone.trim() || undefined,

      employer: empName.trim() || undefined,
      position: empPosition.trim() || undefined,
      monthlyIncome: empIncome ? Number(empIncome) : undefined,
      employmentStatus: empStatus,

      currentAddress: currentAddress.trim() || undefined,
      previousAddress: previousAddress.trim() || undefined,

      pets: petsList.length > 0 ? petsList : undefined,
      vehicles: vehiclesList.length > 0 ? vehiclesList : undefined,
      status: tStatus,
    };

    try {
      setSubmitting(true);
      await apiClient.put(`/tenants/${editingTenantId}`, payload, logout, refreshAccessToken);
      await safeStorage.setItem('tenant_gender_' + editingTenantId, finalGender);
      Alert.alert('Success', 'Tenant profile updated successfully.');
      setIsEditOpen(false);

      fetchLiveTenantsData();
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to update tenant');
    } finally {
      setSubmitting(false);
    }
  };

  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || 'All');
  const [adoptionFilter, setAdoptionFilter] = useState(initialAdoptionFilter || null);

  useEffect(() => {
    if (initialStatusFilter) {
      setStatusFilter(initialStatusFilter);
    }
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialAdoptionFilter !== undefined) {
      setAdoptionFilter(initialAdoptionFilter || null);
    }
  }, [initialAdoptionFilter]);

  useEffect(() => {
    if (targetTenantId && tenants.length > 0) {
      const found = tenants.find((t) => String(t.id) === String(targetTenantId));
      if (found) {
        handleOpenTenantView(found);
      }
    }
  }, [targetTenantId, tenants]);

  const getAdoptionFilterLabel = (filter) => {
    switch (filter) {
      case 'missing_contact':
        return 'Missing Contact Details';
      case 'invalid_email':
        return 'Invalid Emails';
      case 'inactive':
        return 'Inactive Residents';
      case 'activated':
        return 'Activated in Portal';
      case 'payment_setup':
        return 'Payment Set Up';
      default:
        return 'Adoption Filter';
    }
  };

  const activeCount = tenants.filter(t => (t.status || 'Active').toLowerCase() === 'active').length;
  const pendingCount = tenants.filter(t => (t.status || '').toLowerCase() === 'pending').length;
  const inactiveCount = tenants.filter(t => ['inactive', 'past', 'evicted'].includes((t.status || '').toLowerCase())).length;

  const filteredTenants = tenants.filter((item) => {
    if (!item) return false;
    const q = searchQuery.toLowerCase().trim();
    const fullName = `${item.firstName || ''} ${item.lastName || ''} ${item.name || ''}`.toLowerCase();
    const propName = (item.unit?.property?.name || item.propertyName || '').toLowerCase();
    const unitNum = (item.unit?.unitNumber || item.unitNumber || '').toLowerCase();
    const emailStr = (item.email || '').toLowerCase();
    const phoneStr = (item.phone || '').toLowerCase();
    const matchesSearch = !q ||
           fullName.includes(q) ||
           propName.includes(q) ||
           unitNum.includes(q) ||
           emailStr.includes(q) ||
           phoneStr.includes(q);
    if (!matchesSearch) return false;

    // Adoption filter matching ManagerDashboard logic
    if (adoptionFilter) {
      const hasPhone = Boolean(item.phone && String(item.phone).trim().length > 3);
      const hasEmail = Boolean(item.email && String(item.email).trim().length > 3);
      const isValidEmail = hasEmail && String(item.email).includes('@');
      const isInactive = !item.status || ['inactive', 'pending', 'past', 'evicted'].includes(String(item.status).toLowerCase());
      const isActivated = Boolean(item.password || String(item.status).toLowerCase() === 'active');
      const hasPayment = Boolean(
        (item.invoices && item.invoices.some((inv) => String(inv.status).toLowerCase() === 'paid')) ||
        item.paymentMethod || item.autopay
      );

      if (adoptionFilter === 'missing_contact' && hasPhone && hasEmail) return false;
      if (adoptionFilter === 'invalid_email' && isValidEmail) return false;
      if (adoptionFilter === 'inactive' && !isInactive) return false;
      if (adoptionFilter === 'activated' && !isActivated) return false;
      if (adoptionFilter === 'payment_setup' && !hasPayment) return false;
    }

    const itemStatus = (item.status || 'Active').toLowerCase();
    if (statusFilter === 'All') return true;
    if (statusFilter === 'Active') return itemStatus === 'active';
    if (statusFilter === 'Pending') return itemStatus === 'pending';
    if (statusFilter === 'Inactive') return itemStatus === 'inactive' || itemStatus === 'past' || itemStatus === 'evicted';
    return true;
  });

  // Dropdown lists constant options
  const genderOptions = ['Male', 'Female', 'Other'];
  const idOptions = ['Driver License', 'Passport', 'State ID'];
  const empStatuses = ['Full-Time', 'Part-Time', 'Self-Employed', 'Unemployed'];
  const statuses = ['Active', 'Pending'];

  return (
    <View style={styles.mainWrapper}>
      {/* Header & Search controls (Fixed) */}
      <View style={{ paddingHorizontal: 16, paddingTop: Platform.OS === 'ios' ? 48 : 16 }}>
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
            <TouchableOpacity
              onPress={() => (onBack ? onBack() : onNavigate ? onNavigate('back') : null)}
              style={{ marginRight: 10, padding: 4 }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={24} color={colors.textPrimary || '#f8fafc'} />
            </TouchableOpacity>
            <Text style={[styles.title, { flex: 1, marginBottom: 0 }]} allowFontScaling={false}>
              {language === 'es' ? 'Directorio de Inquilinos' : language === 'hi' ? 'किरायेदार डायरेक्टरी' : 'Tenant Directory'}
            </Text>
          </View>
          <Text style={styles.subtitle} allowFontScaling={false}>
            {language === 'es'
              ? 'Residentes activos, estados de contrato y registros de contacto'
              : language === 'hi'
              ? 'सक्रिय निवासी, लीज की स्थिति और संपर्क रिकॉर्ड'
              : 'Active residents, lease statuses, and contact records'}
          </Text>
        </View>

        {/* Search Controls */}
        <View style={[styles.searchBarRow, { marginBottom: 10 }]}>
          <View style={styles.searchContainer}>
            <Ionicons name="search-outline" size={18} color="#64748b" style={{ marginRight: 6 }} />
            <TextInput
              style={styles.searchInput}
              placeholder={
                language === 'es'
                  ? 'Buscar por nombre, correo o unidad...'
                  : language === 'hi'
                  ? 'किरायेदार का नाम, ईमेल या यूनिट से खोजें...'
                  : 'Search by tenant name, email, or unit number...'
              }
              placeholderTextColor="#64748b"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color="#64748b" />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity style={styles.addBtn} onPress={() => setIsAddOpen(true)} activeOpacity={0.8}>
            <Ionicons name="add" size={18} color="#0f172a" />
            <Text style={styles.addBtnText} allowFontScaling={false}>
              {language === 'es' ? 'Inquilino' : language === 'hi' ? 'किरायेदार' : 'Add Tenant'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Horizontal Status Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 0, paddingBottom: 10, gap: 8 }}
          style={{ marginBottom: 4 }}
        >
          {[
            { key: 'All', label: `All (${tenants.length})` },
            { key: 'Active', label: `Active (${activeCount})` },
            { key: 'Pending', label: `Pending (${pendingCount})` },
            { key: 'Inactive', label: `Inactive (${inactiveCount})` },
          ].map((tab) => {
            const isActive = statusFilter === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setStatusFilter(tab.key)}
                style={[
                  styles.filterPill,
                  isActive && styles.filterPillActive,
                ]}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.filterPillText,
                    isActive && styles.filterPillTextActive,
                  ]}
                  allowFontScaling={false}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Active Adoption Filter Banner */}
        {adoptionFilter && (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
              borderWidth: 1,
              borderColor: '#38bdf8',
              borderRadius: 8,
              paddingHorizontal: 12,
              paddingVertical: 8,
              marginBottom: 8,
            }}
          >
            <Ionicons name="filter" size={14} color="#38bdf8" style={{ marginRight: 6 }} />
            <Text
              style={{
                flex: 1,
                fontSize: 12,
                color: colors.textPrimary || '#f8fafc',
                fontWeight: '500',
              }}
              allowFontScaling={false}
            >
              Filter: <Text style={{ fontWeight: '700', color: '#38bdf8' }}>{getAdoptionFilterLabel(adoptionFilter)}</Text>
            </Text>
            <TouchableOpacity
              onPress={() => setAdoptionFilter(null)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              activeOpacity={0.7}
            >
              <Ionicons name="close-circle" size={18} color="#94a3b8" />
            </TouchableOpacity>
          </View>
        )}
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={[styles.scrollContent, { paddingTop: 12 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#38bdf8" />}
      >
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          {/* Section title */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle} allowFontScaling={false}>
              {language === 'es' ? `RESIDENTES ACTIVOS (${filteredTenants.length})` : `ACTIVE RESIDENTS (${filteredTenants.length})`}
            </Text>
          </View>

          {/* Cards List */}
          {loading && !refreshing && tenants.length === 0 ? (
            <TenantsSkeleton isDarkMode={isDarkMode} />
          ) : filteredTenants.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="people-outline" size={48} color="#475569" style={{ marginBottom: 10 }} />
              <Text style={styles.emptyText} allowFontScaling={false}>
                {language === 'es' ? 'No se encontraron residentes' : 'No residents found'}
              </Text>
            </View>
          ) : (
            filteredTenants.map((item, idx) => {
              const name = item.name || `${item.firstName || ''} ${item.lastName || ''}`.trim() || 'Tenant';
              const initial = name.charAt(0).toUpperCase();
              const propName = item.unit?.property?.name || item.propertyName || '';
              const unitNum = item.unit?.unitNumber || item.unitNumber || '';
              const unitClean = formatUnitDisplay(unitNum);
              const unitSubtext = (propName || unitClean)
                ? `${propName || 'Unassigned'}${unitClean ? ` · ${unitClean}` : ''}`
                : 'Unassigned';
              const rent = Number(item.unit?.rentAmount || item.rentAmount || item.monthlyRent || 0);

              const statusColor = String(item.status).toLowerCase() === 'active' ? '#10b981' : '#f59e0b';
              const statusBg = String(item.status).toLowerCase() === 'active' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)';

              return (
                <View key={item.id || `tenant-${idx}`} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText} allowFontScaling={false}>{initial}</Text>
                    </View>
                    <View style={styles.tenantInfo}>
                      <Text style={styles.tenantName} allowFontScaling={false}>{name}</Text>
                      <Text style={styles.tenantSubText} allowFontScaling={false}>
                        {unitSubtext}
                      </Text>
                    </View>
                    <View style={styles.badgesRow}>
                      <TouchableOpacity
                        style={styles.eyeBtn}
                        onPress={() => handleOpenTenantView(item)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="eye-outline" size={16} color="#38bdf8" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.editBtn}
                        onPress={() => handleOpenEditTenant(item)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="create-outline" size={16} color="#f59e0b" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.editBtn, { backgroundColor: 'rgba(245, 158, 11, 0.14)' }]}
                        onPress={() => handleMarkInactiveTenant(item.id, name)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="person-remove-outline" size={16} color="#d97706" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.deleteBtn}
                        onPress={() => handleDeleteTenant(item.id, name)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="trash-outline" size={16} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.divider} />

                  {/* Metadata Row */}
                  <View style={styles.metaRow}>
                    <View style={styles.metaCol}>
                      <Ionicons name="mail-outline" size={13} color="#94a3b8" style={{ marginRight: 6 }} />
                      <Text style={styles.metaText} allowFontScaling={false} numberOfLines={1}>
                        {item.email}
                      </Text>
                    </View>
                    <View style={styles.metaCol}>
                      <Ionicons name="call-outline" size={13} color="#94a3b8" style={{ marginRight: 6 }} />
                      <Text style={styles.metaText} allowFontScaling={false} numberOfLines={1}>
                        {item.phone || 'N/A'}
                      </Text>
                    </View>
                  </View>

                  <View style={[styles.metaRow, { marginTop: 8 }]}>
                    <View style={styles.metaCol}>
                      <Ionicons name="card-outline" size={13} color="#10b981" style={{ marginRight: 6 }} />
                      <Text style={[styles.metaText, { color: '#10b981', fontWeight: '800' }]} allowFontScaling={false}>
                        ${rent ? rent.toLocaleString() : '0'}/mo Rent
                      </Text>
                    </View>
                    <View style={[styles.activeBadge, { backgroundColor: statusBg, borderColor: statusColor, paddingVertical: 2 }]}>
                      <Text style={[styles.activeBadgeText, { color: statusColor }]} allowFontScaling={false}>
                        {item.status || 'Active'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </Animated.View>
      </ScrollView>

      {/* --- ADD TENANT MODAL (Keyboard Responsive) --- */}
      <Modal visible={isAddOpen} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBg}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeaderRow}>
                <Text style={styles.modalTitle} allowFontScaling={false}>Add Tenant</Text>
                <TouchableOpacity onPress={() => setIsAddOpen(false)}>
                  <Ionicons name="close" size={24} color="#94a3b8" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalScroll} contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.modalSubHeader} allowFontScaling={false}>PERSONAL INFORMATION</Text>
                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>FIRST NAME *</Text>
                    <TextInput style={styles.formInput} placeholder="John" placeholderTextColor="#64748b" value={firstName} onChangeText={setFirstName} />
                    {tenantErrors.firstName && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.firstName}</Text>}
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>LAST NAME *</Text>
                    <TextInput style={styles.formInput} placeholder="Doe" placeholderTextColor="#64748b" value={lastName} onChangeText={setLastName} />
                    {tenantErrors.lastName && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.lastName}</Text>}
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>PREFERRED NAME</Text>
                  <TextInput style={styles.formInput} placeholder="Johnny" placeholderTextColor="#64748b" value={preferredName} onChangeText={setPreferredName} />
                </View>

                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>DATE OF BIRTH</Text>
                    <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowDobPicker(true)}>
                      <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{dob || 'Select Date...'}</Text>
                      <Ionicons name="calendar-outline" size={14} color="#cbd5e1" />
                    </TouchableOpacity>
                    <CustomDatePicker
                      visible={showDobPicker}
                      value={dob}
                      onSelect={(date) => setDob(date)}
                      onClose={() => setShowDobPicker(false)}
                    />
                  </View>

                  {/* Gender dropdown */}
                  <View style={[styles.formGroup, { flex: 1 }, showGenderDropdown && { zIndex: 9999, position: 'relative' }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>GENDER</Text>
                    <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowGenderDropdown(!showGenderDropdown)} activeOpacity={0.7}>
                      <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{gender}</Text>
                      <Ionicons name={showGenderDropdown ? "chevron-up" : "chevron-down"} size={14} color="#cbd5e1" />
                    </TouchableOpacity>
                    {showGenderDropdown && (
                      <View style={styles.dropdownContainer}>
                        {genderOptions.map((opt) => (
                          <TouchableOpacity key={opt} style={styles.dropdownItem} onPress={() => { setGender(opt); setShowGenderDropdown(false); }}>
                            <Text style={styles.dropdownItemText} allowFontScaling={false}>{opt}</Text>
                            {gender === opt && <Ionicons name="checkmark" size={16} color="#38bdf8" />}
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>NATIONALITY</Text>
                  <TextInput style={styles.formInput} placeholder="American" placeholderTextColor="#64748b" value={nationality} onChangeText={setNationality} />
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>CONTACT DETAILS</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>EMAIL ADDRESS *</Text>
                  <TextInput style={styles.formInput} placeholder="john.doe@gmail.com" placeholderTextColor="#64748b" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
                  {tenantErrors.email && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.email}</Text>}
                </View>

                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>MOBILE PHONE *</Text>
                    <TextInput style={styles.formInput} placeholder="(512) 555-0199" placeholderTextColor="#64748b" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
                    {tenantErrors.phone && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.phone}</Text>}
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>ALTERNATE PHONE</Text>
                    <TextInput style={styles.formInput} placeholder="(512) 555-4321" placeholderTextColor="#64748b" keyboardType="phone-pad" value={altPhone} onChangeText={setAltPhone} />
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>PASSWORD *</Text>
                  <TextInput style={styles.formInput} placeholder="••••••••" placeholderTextColor="#64748b" secureTextEntry autoCapitalize="none" value={password} onChangeText={setPassword} />
                  {tenantErrors.password && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.password}</Text>}
                </View>

                {/* ADDITIONAL DETAILS (OPTIONAL) ACCORDION */}
                <View style={styles.extraAccordionHeader}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.subSectionTitle} allowFontScaling={false}>
                      ADDITIONAL DETAILS (OPTIONAL)
                    </Text>
                    <Text style={styles.cleanHelperText} allowFontScaling={false} numberOfLines={1}>
                      Government IDs, Emergency Contacts, Employment Parameters & Address History
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.accordionToggleBtn}
                    onPress={() => setShowTenantExtraDetails(!showTenantExtraDetails)}
                    activeOpacity={0.7}
                  >
                    <Text style={styles.accordionToggleText} allowFontScaling={false}>
                      {showTenantExtraDetails ? 'Hide Details ⌃' : 'Show Details ⌵'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {showTenantExtraDetails && (
                  <View style={{ marginTop: 8 }}>
                    <Text style={styles.modalSubHeader} allowFontScaling={false}>GOVERNMENT IDS</Text>
                {/* ID Type dropdown */}
                <View style={[styles.formGroup, showIdDropdown && { zIndex: 9997, position: 'relative' }]}>
                  <Text style={styles.formLabel} allowFontScaling={false}>ID TYPE</Text>
                  <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowIdDropdown(!showIdDropdown)} activeOpacity={0.7}>
                    <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{idType}</Text>
                    <Ionicons name={showIdDropdown ? "chevron-up" : "chevron-down"} size={14} color="#cbd5e1" />
                  </TouchableOpacity>
                  {showIdDropdown && (
                    <View style={styles.dropdownContainer}>
                      {idOptions.map((opt) => (
                        <TouchableOpacity key={opt} style={styles.dropdownItem} onPress={() => { setIdType(opt); setShowIdDropdown(false); }}>
                          <Text style={styles.dropdownItemText} allowFontScaling={false}>{opt}</Text>
                          {idType === opt && <Ionicons name="checkmark" size={16} color="#38bdf8" />}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>ID NUMBER</Text>
                  <TextInput style={styles.formInput} placeholder="A1234567" placeholderTextColor="#64748b" value={idNumber} onChangeText={setIdNumber} />
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>EMERGENCY CONTACT</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>CONTACT NAME</Text>
                  <TextInput style={styles.formInput} placeholder="Mary Doe" placeholderTextColor="#64748b" value={emergencyName} onChangeText={setEmergencyName} />
                </View>
                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>RELATIONSHIP</Text>
                    <TextInput style={styles.formInput} placeholder="Spouse / Parent" placeholderTextColor="#64748b" value={emergencyRelationship} onChangeText={setEmergencyRelationship} />
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>EMERGENCY PHONE</Text>
                    <TextInput style={styles.formInput} placeholder="(512) 555-9876" placeholderTextColor="#64748b" keyboardType="phone-pad" value={emergencyPhone} onChangeText={setEmergencyPhone} />
                  </View>
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>EMPLOYMENT PARAMETERS</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>EMPLOYER NAME</Text>
                  <TextInput style={styles.formInput} placeholder="Google Inc." placeholderTextColor="#64748b" value={empName} onChangeText={setEmpName} />
                </View>
                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>POSITION</Text>
                    <TextInput style={styles.formInput} placeholder="Staff Engineer" placeholderTextColor="#64748b" value={empPosition} onChangeText={setEmpPosition} />
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>MONTHLY INCOME ($)</Text>
                    <TextInput style={styles.formInput} placeholder="3500" keyboardType="decimal-pad" placeholderTextColor="#64748b" value={empIncome} onChangeText={setEmpIncome} />
                    {tenantErrors.monthlyIncome && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.monthlyIncome}</Text>}
                  </View>
                </View>

                {/* Employment Status dropdown */}
                <View style={[styles.formGroup, showEmpDropdown && { zIndex: 9996, position: 'relative' }]}>
                  <Text style={styles.formLabel} allowFontScaling={false}>STATUS</Text>
                  <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowEmpDropdown(!showEmpDropdown)} activeOpacity={0.7}>
                    <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{empStatus}</Text>
                    <Ionicons name={showEmpDropdown ? "chevron-up" : "chevron-down"} size={14} color="#cbd5e1" />
                  </TouchableOpacity>
                  {showEmpDropdown && (
                    <View style={styles.dropdownContainer}>
                      {empStatuses.map((opt) => (
                        <TouchableOpacity key={opt} style={styles.dropdownItem} onPress={() => { setEmpStatus(opt); setShowEmpDropdown(false); }}>
                          <Text style={styles.dropdownItemText} allowFontScaling={false}>{opt}</Text>
                          {empStatus === opt && <Ionicons name="checkmark" size={16} color="#38bdf8" />}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>ADDRESS HISTORY</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>CURRENT ADDRESS</Text>
                  <TextInput style={styles.formInput} placeholder="789 Pine Rd, Austin, TX" placeholderTextColor="#64748b" value={currentAddress} onChangeText={setCurrentAddress} />
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>PREVIOUS ADDRESS (OPTIONAL)</Text>
                  <TextInput style={styles.formInput} placeholder="456 Elm St, Dallas, TX" placeholderTextColor="#64748b" value={previousAddress} onChangeText={setPreviousAddress} />
                </View>

                {/* PETS REGISTRY */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 8 }}>
                  <Text style={[styles.modalSubHeader, { marginTop: 0, marginBottom: 0 }]} allowFontScaling={false}>PETS REGISTRY</Text>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#38bdf820', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                    onPress={() => setPetsList([...petsList, { name: '', type: '', breed: '' }])}
                  >
                    <Ionicons name="add" size={14} color="#38bdf8" style={{ marginRight: 4 }} />
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#38bdf8' }} allowFontScaling={false}>+ Add Pet</Text>
                  </TouchableOpacity>
                </View>
                {petsList.map((pet, idx) => (
                  <View key={idx} style={{ backgroundColor: '#1e293b', padding: 10, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: '#334155' }}>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                      <TextInput
                        style={[styles.formInput, { flex: 1, height: 38 }]}
                        placeholder="Pet Name (e.g. Max)"
                        placeholderTextColor="#64748b"
                        value={pet.name}
                        onChangeText={(t) => {
                          const updated = [...petsList];
                          updated[idx].name = t;
                          setPetsList(updated);
                        }}
                      />
                      <TextInput
                        style={[styles.formInput, { flex: 1, height: 38 }]}
                        placeholder="Type (e.g. Dog)"
                        placeholderTextColor="#64748b"
                        value={pet.type}
                        onChangeText={(t) => {
                          const updated = [...petsList];
                          updated[idx].type = t;
                          setPetsList(updated);
                        }}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <TextInput
                        style={[styles.formInput, { flex: 1, height: 38 }]}
                        placeholder="Breed (e.g. Golden Retriever)"
                        placeholderTextColor="#64748b"
                        value={pet.breed}
                        onChangeText={(t) => {
                          const updated = [...petsList];
                          updated[idx].breed = t;
                          setPetsList(updated);
                        }}
                      />
                      <TouchableOpacity
                        onPress={() => setPetsList(petsList.filter((_, i) => i !== idx))}
                        style={{ padding: 6 }}
                      >
                        <Ionicons name="trash-outline" size={18} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}

                {/* VEHICLES REGISTRY */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, marginBottom: 8 }}>
                  <Text style={[styles.modalSubHeader, { marginTop: 0, marginBottom: 0 }]} allowFontScaling={false}>VEHICLES REGISTRY</Text>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#38bdf820', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}
                    onPress={() => setVehiclesList([...vehiclesList, { make: '', model: '', plate: '' }])}
                  >
                    <Ionicons name="add" size={14} color="#38bdf8" style={{ marginRight: 4 }} />
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#38bdf8' }} allowFontScaling={false}>+ Add Vehicle</Text>
                  </TouchableOpacity>
                </View>
                {vehiclesList.map((veh, idx) => (
                  <View key={idx} style={{ backgroundColor: '#1e293b', padding: 10, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: '#334155' }}>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                      <TextInput
                        style={[styles.formInput, { flex: 1, height: 38 }]}
                        placeholder="Make (e.g. Toyota)"
                        placeholderTextColor="#64748b"
                        value={veh.make}
                        onChangeText={(t) => {
                          const updated = [...vehiclesList];
                          updated[idx].make = t;
                          setVehiclesList(updated);
                        }}
                      />
                      <TextInput
                        style={[styles.formInput, { flex: 1, height: 38 }]}
                        placeholder="Model (e.g. RAV4)"
                        placeholderTextColor="#64748b"
                        value={veh.model}
                        onChangeText={(t) => {
                          const updated = [...vehiclesList];
                          updated[idx].model = t;
                          setVehiclesList(updated);
                        }}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <TextInput
                        style={[styles.formInput, { flex: 1, height: 38 }]}
                        placeholder="License Plate (e.g. TX-123XYZ)"
                        placeholderTextColor="#64748b"
                        value={veh.plate}
                        onChangeText={(t) => {
                          const updated = [...vehiclesList];
                          updated[idx].plate = t;
                          setVehiclesList(updated);
                        }}
                      />
                      <TouchableOpacity
                        onPress={() => setVehiclesList(vehiclesList.filter((_, i) => i !== idx))}
                        style={{ padding: 6 }}
                      >
                        <Ionicons name="trash-outline" size={18} color="#ef4444" />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}

                {/* Optional, default UNCHECKED SMS Consent Control (Twilio 10DLC) */}
                <View style={{ marginTop: 12, marginBottom: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.cardBorder, backgroundColor: isDarkMode ? 'rgba(15,23,42,0.35)' : 'rgba(241,245,249,0.9)' }}>
                  <TouchableOpacity
                    style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}
                    onPress={() => setSmsOptIn((v) => !v)}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={smsOptIn ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={smsOptIn ? '#38bdf8' : colors.textSecondary}
                      style={{ marginTop: 1 }}
                    />
                    <Text style={{ flex: 1, fontSize: 11.5, lineHeight: 16, color: colors.textSecondary }} allowFontScaling={false}>
                      <Text style={{ fontWeight: '800', color: colors.textPrimary }}>SMS Notifications Consent (Optional): </Text>
                      Tenant explicitly agrees to receive automated SMS notifications from WhatsLandlord (account updates, lease notices, and rent invoices). Msg frequency varies. Msg &amp; data rates may apply. Reply STOP to opt out, HELP for help.{' '}
                      <Text
                        style={{ color: '#38bdf8', textDecorationLine: 'underline', fontWeight: '700' }}
                        onPress={() => Linking.openURL('https://property.whatslandlord.com/sms-terms').catch(() => {})}
                      >
                        SMS Terms
                      </Text>
                      {' · '}
                      <Text
                        style={{ color: '#38bdf8', textDecorationLine: 'underline', fontWeight: '700' }}
                        onPress={() => Linking.openURL('https://property.whatslandlord.com/privacy-policy').catch(() => {})}
                      >
                        Privacy Policy
                      </Text>
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Save Buttons inside ScrollView */}
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsAddOpen(false)} disabled={submitting}>
                    <Text style={styles.cancelBtnText} allowFontScaling={false}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.submitBtn, submitting && styles.submitBtnDisabled]} onPress={handleCreateTenant} disabled={submitting}>
                    {submitting ? <ActivityIndicator size="small" color="#0f172a" /> : <Text style={styles.submitBtnText} allowFontScaling={false}>Save Tenant</Text>}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- EDIT TENANT MODAL (Keyboard Responsive) --- */}
      <Modal visible={isEditOpen} animationType="slide" transparent>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBg}>
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeaderRow}>
                <Text style={styles.modalTitle} allowFontScaling={false}>Edit Tenant</Text>
                <TouchableOpacity onPress={() => setIsEditOpen(false)}>
                  <Ionicons name="close" size={24} color="#94a3b8" />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalScroll} contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                <Text style={styles.modalSubHeader} allowFontScaling={false}>PERSONAL INFORMATION</Text>
                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>FIRST NAME *</Text>
                    <TextInput style={styles.formInput} placeholder="John" placeholderTextColor="#64748b" value={firstName} onChangeText={setFirstName} />
                    {tenantErrors.firstName && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.firstName}</Text>}
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>LAST NAME *</Text>
                    <TextInput style={styles.formInput} placeholder="Doe" placeholderTextColor="#64748b" value={lastName} onChangeText={setLastName} />
                    {tenantErrors.lastName && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.lastName}</Text>}
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>PREFERRED NAME</Text>
                  <TextInput style={styles.formInput} placeholder="Johnny" placeholderTextColor="#64748b" value={preferredName} onChangeText={setPreferredName} />
                </View>

                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>DATE OF BIRTH</Text>
                    <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowDobPicker(true)}>
                      <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{dob || 'Select Date...'}</Text>
                      <Ionicons name="calendar-outline" size={14} color="#cbd5e1" />
                    </TouchableOpacity>
                    <CustomDatePicker
                      visible={showDobPicker}
                      value={dob}
                      onSelect={(date) => setDob(date)}
                      onClose={() => setShowDobPicker(false)}
                    />
                  </View>

                  {/* Gender dropdown */}
                  <View style={[styles.formGroup, { flex: 1 }, showGenderDropdown && { zIndex: 9999, position: 'relative' }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>GENDER</Text>
                    <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowGenderDropdown(!showGenderDropdown)} activeOpacity={0.7}>
                      <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{gender}</Text>
                      <Ionicons name={showGenderDropdown ? "chevron-up" : "chevron-down"} size={14} color="#cbd5e1" />
                    </TouchableOpacity>
                    {showGenderDropdown && (
                      <View style={styles.dropdownContainer}>
                        {genderOptions.map((opt) => (
                          <TouchableOpacity key={opt} style={styles.dropdownItem} onPress={() => { setGender(opt); setShowGenderDropdown(false); }}>
                            <Text style={styles.dropdownItemText} allowFontScaling={false}>{opt}</Text>
                            {gender === opt && <Ionicons name="checkmark" size={16} color="#38bdf8" />}
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>NATIONALITY</Text>
                  <TextInput style={styles.formInput} placeholder="American" placeholderTextColor="#64748b" value={nationality} onChangeText={setNationality} />
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>CONTACT & CREDENTIALS</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>EMAIL ADDRESS *</Text>
                  <TextInput style={styles.formInput} placeholder="john.doe@gmail.com" placeholderTextColor="#64748b" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
                  {tenantErrors.email && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.email}</Text>}
                </View>

                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>MOBILE PHONE *</Text>
                    <TextInput style={styles.formInput} placeholder="(512) 555-0199" placeholderTextColor="#64748b" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
                    {tenantErrors.phone && <Text style={styles.errorLabel} allowFontScaling={false}>{tenantErrors.phone}</Text>}
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>ALTERNATE PHONE</Text>
                    <TextInput style={styles.formInput} placeholder="(512) 555-4321" placeholderTextColor="#64748b" keyboardType="phone-pad" value={altPhone} onChangeText={setAltPhone} />
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>NEW PASSWORD (LEAVE BLANK TO KEEP UNCHANGED)</Text>
                  <TextInput style={styles.formInput} placeholder="••••••••" placeholderTextColor="#64748b" secureTextEntry autoCapitalize="none" value={password} onChangeText={setPassword} />
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>GOVERNMENT IDS</Text>
                {/* ID Type dropdown */}
                <View style={[styles.formGroup, showIdDropdown && { zIndex: 9997, position: 'relative' }]}>
                  <Text style={styles.formLabel} allowFontScaling={false}>ID TYPE</Text>
                  <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowIdDropdown(!showIdDropdown)} activeOpacity={0.7}>
                    <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{idType}</Text>
                    <Ionicons name={showIdDropdown ? "chevron-up" : "chevron-down"} size={14} color="#cbd5e1" />
                  </TouchableOpacity>
                  {showIdDropdown && (
                    <View style={styles.dropdownContainer}>
                      {idOptions.map((opt) => (
                        <TouchableOpacity key={opt} style={styles.dropdownItem} onPress={() => { setIdType(opt); setShowIdDropdown(false); }}>
                          <Text style={styles.dropdownItemText} allowFontScaling={false}>{opt}</Text>
                          {idType === opt && <Ionicons name="checkmark" size={16} color="#38bdf8" />}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>ID NUMBER</Text>
                  <TextInput style={styles.formInput} placeholder="A1234567" placeholderTextColor="#64748b" value={idNumber} onChangeText={setIdNumber} />
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>EMERGENCY CONTACT</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>CONTACT NAME</Text>
                  <TextInput style={styles.formInput} placeholder="Mary Doe" placeholderTextColor="#64748b" value={emergencyName} onChangeText={setEmergencyName} />
                </View>
                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>RELATIONSHIP</Text>
                    <TextInput style={styles.formInput} placeholder="Spouse / Parent" placeholderTextColor="#64748b" value={emergencyRelationship} onChangeText={setEmergencyRelationship} />
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>EMERGENCY PHONE</Text>
                    <TextInput style={styles.formInput} placeholder="(512) 555-9876" placeholderTextColor="#64748b" keyboardType="phone-pad" value={emergencyPhone} onChangeText={setEmergencyPhone} />
                  </View>
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>EMPLOYMENT PARAMETERS</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>EMPLOYER NAME</Text>
                  <TextInput style={styles.formInput} placeholder="Google Inc." placeholderTextColor="#64748b" value={empName} onChangeText={setEmpName} />
                </View>
                <View style={styles.formRow}>
                  <View style={[styles.formGroup, { flex: 1, marginRight: 8 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>POSITION</Text>
                    <TextInput style={styles.formInput} placeholder="Staff Engineer" placeholderTextColor="#64748b" value={empPosition} onChangeText={setEmpPosition} />
                  </View>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel} allowFontScaling={false}>MONTHLY INCOME ($)</Text>
                    <TextInput style={styles.formInput} placeholder="3500" keyboardType="decimal-pad" placeholderTextColor="#64748b" value={empIncome} onChangeText={setEmpIncome} />
                  </View>
                </View>

                {/* Employment Status dropdown */}
                <View style={[styles.formGroup, showEmpDropdown && { zIndex: 9996, position: 'relative' }]}>
                  <Text style={styles.formLabel} allowFontScaling={false}>EMPLOYMENT STATUS</Text>
                  <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowEmpDropdown(!showEmpDropdown)} activeOpacity={0.7}>
                    <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{empStatus}</Text>
                    <Ionicons name={showEmpDropdown ? "chevron-up" : "chevron-down"} size={14} color="#cbd5e1" />
                  </TouchableOpacity>
                  {showEmpDropdown && (
                    <View style={styles.dropdownContainer}>
                      {empStatuses.map((opt) => (
                        <TouchableOpacity key={opt} style={styles.dropdownItem} onPress={() => { setEmpStatus(opt); setShowEmpDropdown(false); }}>
                          <Text style={styles.dropdownItemText} allowFontScaling={false}>{opt}</Text>
                          {empStatus === opt && <Ionicons name="checkmark" size={16} color="#38bdf8" />}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>

                {/* Account Status dropdown */}
                <View style={[styles.formGroup, showStatusDropdown && { zIndex: 9995, position: 'relative' }]}>
                  <Text style={styles.formLabel} allowFontScaling={false}>ACCOUNT STATUS</Text>
                  <TouchableOpacity style={styles.dropdownTrigger} onPress={() => setShowStatusDropdown(!showStatusDropdown)} activeOpacity={0.7}>
                    <Text style={styles.dropdownTriggerText} allowFontScaling={false}>{tStatus}</Text>
                    <Ionicons name={showStatusDropdown ? "chevron-up" : "chevron-down"} size={14} color="#cbd5e1" />
                  </TouchableOpacity>
                  {showStatusDropdown && (
                    <View style={styles.dropdownContainer}>
                      {statuses.map((opt) => (
                        <TouchableOpacity key={opt} style={styles.dropdownItem} onPress={() => { setTStatus(opt); setShowStatusDropdown(false); }}>
                          <Text style={styles.dropdownItemText} allowFontScaling={false}>{opt}</Text>
                          {tStatus === opt && <Ionicons name="checkmark" size={16} color="#38bdf8" />}
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>

                <Text style={styles.modalSubHeader} allowFontScaling={false}>ADDRESS HISTORY</Text>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>CURRENT ADDRESS</Text>
                  <TextInput style={styles.formInput} placeholder="789 Pine Rd, Austin, TX" placeholderTextColor="#64748b" value={currentAddress} onChangeText={setCurrentAddress} />
                </View>
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel} allowFontScaling={false}>PREVIOUS ADDRESS (OPTIONAL)</Text>
                  <TextInput style={styles.formInput} placeholder="456 Elm St, Dallas, TX" placeholderTextColor="#64748b" value={previousAddress} onChangeText={setPreviousAddress} />
                </View>

                {/* Save Buttons inside ScrollView */}
                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={() => setIsEditOpen(false)} disabled={submitting}>
                    <Text style={styles.cancelBtnText} allowFontScaling={false}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.submitBtn, submitting && styles.submitBtnDisabled]} onPress={handleUpdateTenant} disabled={submitting}>
                    {submitting ? <ActivityIndicator size="small" color="#0f172a" /> : <Text style={styles.submitBtnText} allowFontScaling={false}>Update Tenant</Text>}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>

      {/* --- DETAIL SPECIFICATIONS MODAL (Web 1:1 Responsive) --- */}
      <Modal visible={!!selectedTenant} animationType="slide" transparent>
        <View style={styles.modalBg}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            {(() => {
              const tObj = tenantDetailExtra.tenant?.id === selectedTenant?.id ? tenantDetailExtra.tenant : selectedTenant;
              if (!tObj) return null;
              const fullName = tObj.name || `${tObj.firstName || ''} ${tObj.lastName || ''}`.trim() || 'Resident';
              const propName = tObj.unit?.property?.name || tObj.propertyName || 'Unassigned';
              const unitNum = formatUnitDisplay(tObj.unit?.unitNumber || tObj.unitNumber) || 'Unassigned';
              const leasesList = Array.isArray(tObj.leases) ? tObj.leases : [];
              const activeLease = leasesList.find((l) => l.status === 'Active') || leasesList[0] || null;
              const invoicesList = Array.isArray(tObj.invoices) ? tObj.invoices : [];
              const currentBalance = (tObj.balanceDue !== undefined && tObj.balanceDue !== null)
                ? Math.max(0, Number(tObj.balanceDue) || 0)
                : invoicesList.reduce((sum, inv) => {
                    const st = String(inv.status || '').toLowerCase();
                    if (st === 'paid' || st === 'fully paid' || st === 'fullypaid' || st === 'void' || st === 'cancelled' || st === 'draft') return sum;
                    const bal = inv.balance !== undefined && inv.balance !== null ? Number(inv.balance) : Math.max(0, Number(inv.amount || 0) - Number(inv.paidAmount || 0));
                    return sum + Math.max(0, bal);
                  }, 0);
              const monthlyRent = Number(activeLease?.rentAmount ?? tObj.unit?.rentAmount ?? 0);
              const securityDeposit = Number(activeLease?.securityDeposit ?? tObj.unit?.securityDeposit ?? 0);
              const openRequestsCount = (tenantDetailExtra.workOrders || []).filter((w) => !['Completed', 'Closed', 'Resolved'].includes(w.status)).length;

              return (
                <>
                  <View style={[styles.modalHeaderRow, { gap: 10 }]}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <Ionicons name="person-circle-outline" size={20} color="#38bdf8" />
                        <Text style={[styles.modalTitle, { flexShrink: 1 }]} allowFontScaling={false}>
                          {fullName}
                        </Text>
                        <View style={{ backgroundColor: '#dcfce7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#15803d' }} allowFontScaling={false}>{tObj.status || 'Active'}</Text>
                        </View>
                      </View>
                      <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 2 }} allowFontScaling={false}>
                        {propName} · {unitNum}
                      </Text>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedTenant(null)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                      <Ionicons name="close" size={22} color="#94a3b8" />
                    </TouchableOpacity>
                  </View>

                  {/* Scrollable Tabs */}
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={{ flexGrow: 0, flexShrink: 0, minHeight: 46, height: 46, marginTop: 8, marginBottom: 8 }}
                    contentContainerStyle={{ gap: 8, alignItems: 'center', paddingHorizontal: 2, paddingVertical: 4 }}
                  >
                    {[
                      { id: 'overview', label: 'Overview' },
                      { id: 'lease', label: 'Lease' },
                      { id: 'payments', label: `Payments (${(tenantDetailExtra.payments || []).length})` },
                      { id: 'maintenance', label: `Maintenance (${(tenantDetailExtra.workOrders || []).length})` },
                    ].map((tab) => {
                      const active = tenantDetailTab === tab.id;
                      return (
                        <TouchableOpacity
                          key={tab.id}
                          onPress={() => setTenantDetailTab(tab.id)}
                          style={{
                            paddingHorizontal: 14,
                            height: 36,
                            borderRadius: 18,
                            justifyContent: 'center',
                            alignItems: 'center',
                            backgroundColor: active ? '#0284c7' : (isDarkMode ? 'rgba(30, 41, 59, 0.7)' : '#f1f5f9'),
                            borderWidth: 1,
                            borderColor: active ? '#0284c7' : colors.cardBorder,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: active ? '#ffffff' : (isDarkMode ? '#cbd5e1' : '#475569'),
                              includeFontPadding: false,
                            }}
                            allowFontScaling={false}
                          >
                            {tab.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
                    {tenantDetailTab === 'overview' && (
                      <View style={{ gap: 10, paddingBottom: 8 }}>
                        {/* 5 KPI Cards */}
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                          {[
                            { label: 'CURRENT BALANCE', val: `$${currentBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: currentBalance > 0 ? '#ef4444' : '#10b981' },
                            { label: 'LEASE STATUS', val: activeLease?.status || tObj.status || 'Active', color: '#10b981' },
                            { label: 'MONTHLY RENT', val: `$${monthlyRent.toLocaleString('en-US')}`, color: colors.textPrimary },
                            { label: 'SECURITY DEPOSIT', val: `$${securityDeposit.toLocaleString('en-US')}`, color: colors.textPrimary },
                            { label: 'OPEN REQUESTS', val: String(openRequestsCount), color: '#f59e0b' },
                          ].map((kpi) => (
                            <View
                              key={kpi.label}
                              style={{
                                minWidth: '45%',
                                flexGrow: 1,
                                backgroundColor: colors.background,
                                borderRadius: 10,
                                padding: 10,
                                borderWidth: 1,
                                borderColor: colors.cardBorder,
                              }}
                            >
                              <Text style={{ fontSize: 9.5, fontWeight: '700', color: colors.textMuted }} allowFontScaling={false}>{kpi.label}</Text>
                              <Text style={{ fontSize: 15, fontWeight: '800', color: kpi.color, marginTop: 2 }} allowFontScaling={false}>{kpi.val}</Text>
                            </View>
                          ))}
                        </View>

                        {/* 1. PERSONAL COORDINATES */}
                        <View style={styles.detailContainer}>
                          <Text style={[styles.modalSubHeader, { marginTop: 0, marginBottom: 8, color: '#38bdf8', fontSize: 10, fontWeight: '800' }]} allowFontScaling={false}>
                            PERSONAL COORDINATES
                          </Text>
                          {[
                            ['Email Channels', tObj.email || '—'],
                            ['Mobile Phone', tObj.phone || '—'],
                            ['Alternate Phone', tObj.altPhone || '—'],
                            ['Preferred Name', tObj.preferredName || tObj.firstName || '—'],
                            ['Gender', tObj.gender || '—'],
                            ['Birthdate', tObj.dob ? String(tObj.dob).split('T')[0] : '—'],
                            ['Nationality', tObj.nationality || '—'],
                            ['Government ID', tObj.idNumber ? `${tObj.idType || 'ID'}: ${tObj.idNumber}` : `${tObj.idType || 'Driver License'}: —`],
                            ['Current Address', tObj.currentAddress || '—'],
                            ['Previous Address', tObj.previousAddress || '—'],
                          ].map(([k, v], idx, arr) => (
                            <View key={k} style={[styles.detailRow, { gap: 10, alignItems: 'flex-start' }, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>{k}</Text>
                              <Text style={[styles.detailVal, { flex: 1, textAlign: 'right', flexShrink: 1 }]} allowFontScaling={false}>{v}</Text>
                            </View>
                          ))}
                        </View>

                        {/* 2. EMERGENCY CONTACT */}
                        <View style={styles.detailContainer}>
                          <Text style={[styles.modalSubHeader, { marginTop: 0, marginBottom: 8, color: '#38bdf8', fontSize: 10, fontWeight: '800' }]} allowFontScaling={false}>
                            EMERGENCY CONTACT
                          </Text>
                          {[
                            ['Contact Name', tObj.emergencyName || '—'],
                            ['Relationship', tObj.emergencyRelationship || '—'],
                            ['Emergency Phone', tObj.emergencyPhone || '—'],
                          ].map(([k, v], idx, arr) => (
                            <View key={k} style={[styles.detailRow, { gap: 10, alignItems: 'flex-start' }, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>{k}</Text>
                              <Text style={[styles.detailVal, { flex: 1, textAlign: 'right', flexShrink: 1 }]} allowFontScaling={false}>{v}</Text>
                            </View>
                          ))}
                        </View>

                        {/* 3. EMPLOYMENT STATUS */}
                        <View style={styles.detailContainer}>
                          <Text style={[styles.modalSubHeader, { marginTop: 0, marginBottom: 8, color: '#38bdf8', fontSize: 10, fontWeight: '800' }]} allowFontScaling={false}>
                            EMPLOYMENT STATUS
                          </Text>
                          {[
                            ['Employer / Org', tObj.employer || tObj.employerName || '—'],
                            ['Job Position / Role', tObj.position || '—'],
                            ['Employment Status', tObj.employmentStatus || '—'],
                            ['Monthly Income', tObj.monthlyIncome ? `$${Number(tObj.monthlyIncome).toLocaleString('en-US')}/mo` : '—'],
                          ].map(([k, v], idx, arr) => (
                            <View key={k} style={[styles.detailRow, { gap: 10, alignItems: 'flex-start' }, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>{k}</Text>
                              <Text style={[styles.detailVal, { flex: 1, textAlign: 'right', flexShrink: 1 }]} allowFontScaling={false}>{v}</Text>
                            </View>
                          ))}
                        </View>

                        {/* 4. LEASE & MOVE-IN COORDINATES */}
                        <View style={styles.detailContainer}>
                          <Text style={[styles.modalSubHeader, { marginTop: 0, marginBottom: 8, color: '#38bdf8', fontSize: 10, fontWeight: '800' }]} allowFontScaling={false}>
                            LEASE & MOVE-IN COORDINATES
                          </Text>
                          {[
                            ['Move-in Date', tObj.moveInDate ? String(tObj.moveInDate).split('T')[0] : (activeLease?.startDate ? String(activeLease.startDate).split('T')[0] : '—')],
                            ['Invoice Start Date', tObj.invoiceStartDate ? String(tObj.invoiceStartDate).split('T')[0] : '—'],
                            ['Assigned Property', propName],
                            ['Assigned Unit', unitNum],
                          ].map(([k, v], idx, arr) => (
                            <View key={k} style={[styles.detailRow, { gap: 10, alignItems: 'flex-start' }, idx === arr.length - 1 && { borderBottomWidth: 0 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>{k}</Text>
                              <Text style={[styles.detailVal, { flex: 1, textAlign: 'right', flexShrink: 1 }]} allowFontScaling={false}>{v}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    )}

                    {tenantDetailTab === 'lease' && (
                      <View style={{ gap: 10, paddingBottom: 8 }}>
                        {leasesList.length === 0 ? (
                          <Text style={{ textAlign: 'center', color: colors.textMuted, paddingVertical: 20 }} allowFontScaling={false}>No lease agreements found.</Text>
                        ) : leasesList.map((l) => (
                          <View key={l.id} style={styles.detailContainer}>
                            <View style={[styles.detailRow, { gap: 10 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>Lease Status</Text>
                              <Text style={[styles.detailVal, { color: '#10b981' }]} allowFontScaling={false}>{l.status}</Text>
                            </View>
                            <View style={[styles.detailRow, { gap: 10 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>Lease Term</Text>
                              <Text style={[styles.detailVal, { flex: 1, textAlign: 'right', flexShrink: 1 }]} allowFontScaling={false}>
                                {String(l.startDate || '').split('T')[0]} to {String(l.endDate || '').split('T')[0]}
                              </Text>
                            </View>
                            <View style={[styles.detailRow, { gap: 10 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>Monthly Rent</Text>
                              <Text style={styles.detailVal} allowFontScaling={false}>${Number(l.rentAmount || 0).toLocaleString('en-US')}/mo</Text>
                            </View>
                            <View style={[styles.detailRow, { gap: 10, borderBottomWidth: 0 }]}>
                              <Text style={styles.detailLabel} allowFontScaling={false}>Security Deposit</Text>
                              <Text style={styles.detailVal} allowFontScaling={false}>${Number(l.securityDeposit || 0).toLocaleString('en-US')}</Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    )}

                    {tenantDetailTab === 'payments' && (
                      <View style={{ gap: 8, paddingBottom: 8 }}>
                        {(tenantDetailExtra.payments || []).length === 0 ? (
                          <Text style={{ textAlign: 'center', color: colors.textMuted, paddingVertical: 20 }} allowFontScaling={false}>No payment records found.</Text>
                        ) : tenantDetailExtra.payments.map((p) => (
                          <View key={p.id} style={[styles.detailContainer, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.textPrimary }} allowFontScaling={false}>{p.paymentMethod || 'Rent Payment'}</Text>
                              <Text style={{ fontSize: 11.5, color: colors.textMuted }} allowFontScaling={false}>{String(p.paidDate || p.dueDate || '').split('T')[0]} · {p.status}</Text>
                            </View>
                            <Text style={{ fontSize: 14, fontWeight: '800', color: '#10b981' }} allowFontScaling={false}>${Number(p.amount || 0).toLocaleString('en-US')}</Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {tenantDetailTab === 'maintenance' && (
                      <View style={{ gap: 8, paddingBottom: 8 }}>
                        {(tenantDetailExtra.workOrders || []).length === 0 ? (
                          <Text style={{ textAlign: 'center', color: colors.textMuted, paddingVertical: 20 }} allowFontScaling={false}>No maintenance requests found.</Text>
                        ) : tenantDetailExtra.workOrders.map((w) => (
                          <View key={w.id} style={styles.detailContainer}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                              <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.textPrimary, flex: 1 }} allowFontScaling={false}>{w.title || w.issue || 'Work Order'}</Text>
                              <Text style={{ fontSize: 11, fontWeight: '700', color: '#38bdf8' }} allowFontScaling={false}>{w.status}</Text>
                            </View>
                            {w.description ? <Text style={{ fontSize: 12, color: colors.textMuted, marginTop: 4 }} allowFontScaling={false}>{w.description}</Text> : null}
                          </View>
                        ))}
                      </View>
                    )}
                  </ScrollView>

                  <TouchableOpacity style={styles.closeModalBtn} onPress={() => setSelectedTenant(null)}>
                    <Text style={styles.closeModalBtnText} allowFontScaling={false}>Close details</Text>
                  </TouchableOpacity>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const getStyles = (colors, isDarkMode) => StyleSheet.create({
  errorLabel: { color: '#ef4444', fontSize: 10.5, marginTop: 4, fontWeight: '700' },
  mainWrapper: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 60, width: '100%', maxWidth: 1024, alignSelf: 'center' },
  center: { flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: colors.textSecondary, marginTop: 8 },

  header: { marginBottom: 16 },
  title: { fontSize: 22, fontWeight: '800', color: colors.textPrimary },
  subtitle: { fontSize: 11.5, color: colors.textSecondary, marginTop: 4, lineHeight: 16 },

  searchBarRow: { flexDirection: 'row', gap: 10, marginBottom: 16, alignItems: 'center' },
  searchContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    height: 40,
  },
  searchInput: { color: colors.textPrimary, fontSize: 12, flex: 1, padding: 0 },
  addBtn: {
    backgroundColor: '#38bdf8',
    paddingHorizontal: 12,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 40,
  },
  addBtnText: { color: '#0f172a', fontSize: 12, fontWeight: '800' },

  sectionHeader: { marginBottom: 12 },
  sectionTitle: { fontSize: 10, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.8 },

  emptyCard: { backgroundColor: colors.surface, padding: 32, borderRadius: 16, alignItems: 'center', borderWidth: 1, borderColor: colors.cardBorder },
  emptyText: { color: colors.textPrimary, fontSize: 15, fontWeight: '700' },

  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.cardBorder },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#38bdf8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { color: '#0f172a', fontSize: 16, fontWeight: '800' },
  tenantInfo: { flex: 1 },
  tenantName: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  tenantSubText: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
  badgesRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inviteBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(56, 189, 248, 0.12)', alignItems: 'center', justifyContent: 'center' },
  deleteBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(239, 68, 68, 0.12)', alignItems: 'center', justifyContent: 'center' },
  editBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(245, 158, 11, 0.12)', alignItems: 'center', justifyContent: 'center' },
  eyeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(56, 189, 248, 0.12)', alignItems: 'center', justifyContent: 'center' },

  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: '#38bdf8',
  },
  filterPillText: {
    color: colors.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  filterPillTextActive: {
    color: '#38bdf8',
    fontWeight: '800',
  },
  resendInviteBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: '#38bdf8',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
  },
  resendInviteBtnText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '800',
  },

  divider: { height: 1, backgroundColor: colors.divider, marginVertical: 12 },

  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaCol: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 8 },
  metaText: { fontSize: 12, color: colors.textSecondary },
  activeBadge: { backgroundColor: 'rgba(16, 185, 129, 0.12)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: '#10b981' },
  activeBadgeText: { color: '#10b981', fontSize: 10, fontWeight: '800' },

  // Modal styling
  modalBg: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.85)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.cardBorder, maxHeight: '85%', width: '100%', maxWidth: 580, alignSelf: 'center' },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, flex: 1, flexShrink: 1, marginRight: 8 },
  modalSubHeader: { fontSize: 9, fontWeight: '850', color: '#38bdf8', letterSpacing: 0.8, marginTop: 10, marginBottom: 10 },
  modalScroll: { marginBottom: 16 },

  formGroup: { marginBottom: 14 },
  formRow: { flexDirection: 'row', gap: 10 },
  formLabel: { fontSize: 9.5, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.5, marginBottom: 6 },
  formInput: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    color: colors.textPrimary,
    fontSize: 13,
  },

  dropdownTrigger: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
  },
  dropdownTriggerText: { color: colors.textSecondary, fontSize: 13 },
  dropdownContainer: {
    position: 'absolute',
    top: 68,
    left: 0,
    right: 0,
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    zIndex: 9999,
    elevation: 5,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.surface,
  },
  dropdownItemText: { color: colors.textSecondary, fontSize: 12.5 },

  modalActions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 14, marginTop: 10 },
  cancelBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, borderWidth: 1, borderColor: colors.inputBorder },
  cancelBtnText: { color: colors.textSecondary, fontSize: 12.5, fontWeight: '700' },
  submitBtn: { backgroundColor: '#38bdf8', paddingVertical: 10, paddingHorizontal: 16, borderRadius: 10, minWidth: 110, alignItems: 'center', justifyContent: 'center' },
  submitBtnDisabled: { opacity: 0.5 },
  submitBtnText: { color: '#0f172a', fontSize: 12.5, fontWeight: '800' },

  // Detail Specs Modal
  modalTitleRow: { flexDirection: 'row', alignItems: 'center' },
  detailContainer: { backgroundColor: colors.inputBackground, borderRadius: 12, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.cardBorder },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.surface },
  detailLabel: { color: colors.textSecondary, fontSize: 12.5, fontWeight: '600' },
  detailVal: { color: colors.textPrimary, fontSize: 12.5, fontWeight: '700', textAlign: 'right', flex: 1, marginLeft: 16 },
  closeModalBtn: { backgroundColor: colors.buttonSecondary, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  closeModalBtnText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },

  // Additional Details Accordion Styles
  extraAccordionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
  },
  subSectionTitle: {
    fontSize: 10.5,
    fontWeight: '800',
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  cleanHelperText: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 3,
  },
  accordionToggleBtn: {
    backgroundColor: isDarkMode ? '#334155' : '#e2e8f0',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 5,
    flexShrink: 0,
  },
  accordionToggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textPrimary,
  },
});
