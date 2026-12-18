import {CompanyCommunicationsSetup} from './components/CompanyCommunicationsSetup';
import {Modal,ScrollView} from 'react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Platform, LogBox, Dimensions, StatusBar as RNStatusBar, BackHandler, Keyboard, AppState } from 'react-native';
import Constants from 'expo-constants';
import { AppActivityIndicator as ActivityIndicator } from './components/AppActivityIndicator';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore, useThemeStore } from './store/useStore';
import { Ionicons } from '@expo/vector-icons';

LogBox.ignoreLogs([
  'Cannot connect to Expo CLI.',
  'Cannot connect to Expo CLI',
  'Non-serializable values were found in the navigation state',
]);

import { SplashScreen } from './components/SplashScreen';
import { LoginScreen } from './screens/LoginScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';

import { AdminDashboard } from './screens/AdminDashboard';
import { ManagerDashboard } from './screens/ManagerDashboard';
import { CollectionDashboard } from './screens/CollectionDashboard';
import { StaffDashboard } from './screens/StaffDashboard';
import { OwnerDashboard } from './screens/OwnerDashboard';
import { TenantDashboard } from './screens/TenantDashboard';
import { MaintenanceStaffDashboard } from './screens/MaintenanceStaffDashboard';

import { PropertiesScreen } from './screens/PropertiesScreen';
import { LeadsScreen } from './screens/LeadsScreen';
import { TenantsScreen } from './screens/TenantsScreen';
import { InspectionDetailsScreen } from './screens/InspectionDetailsScreen';
import { RentScreen } from './screens/RentScreen';
import { MaintenanceScreen } from './screens/MaintenanceScreen';
import { CompaniesScreen } from './screens/CompaniesScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { TenantLeaseScreen } from './screens/TenantLeaseScreen';
import { SubscriptionsScreen } from './screens/SubscriptionsScreen';
import { PlatformUsersScreen } from './screens/PlatformUsersScreen';
import { TenantNotificationsScreen } from './screens/TenantNotificationsScreen';
import { TenantMessagesScreen } from './screens/TenantMessagesScreen';
import { TenantDocumentsScreen } from './screens/TenantDocumentsScreen';
import { StatementsScreen } from './screens/StatementsScreen';
import { DistributionsScreen } from './screens/DistributionsScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { InvoicesScreen } from './screens/InvoicesScreen';
import { TenantLedgerScreen } from './screens/TenantLedgerScreen';
import { TenantServicesScreen } from './screens/TenantServicesScreen';
import { TenantMaintenanceScreen } from './screens/TenantMaintenanceScreen';
import { TenantProfileScreen } from './screens/TenantProfileScreen';
import { OwnerFinancialsScreen } from './screens/OwnerFinancialsScreen';
import { OwnerMaintenanceScreen } from './screens/OwnerMaintenanceScreen';
import { OwnerReportsScreen } from './screens/OwnerReportsScreen';
import { OwnerPropertiesScreen } from './screens/OwnerPropertiesScreen';
import { OwnerServicesScreen } from './screens/OwnerServicesScreen';
import { ManagerServicesScreen } from './screens/ManagerServicesScreen';
import { IntegrationsScreen } from './screens/IntegrationsScreen';
import { AIAssistantScreen } from './screens/AIAssistantScreen';
import { ManagerCommunicationScreen } from './screens/ManagerCommunicationScreen';
import { ManagerAccountingScreen } from './screens/ManagerAccountingScreen';
import { ManagerRentPaymentsScreen } from './screens/ManagerRentPaymentsScreen';
import { OwnersScreen } from './screens/OwnersScreen';
import { WordPressInquiriesScreen } from './screens/WordPressInquiriesScreen';
import { PlatformSettingsScreen } from './screens/PlatformSettingsScreen';
import { InspectionTemplatesScreen } from './screens/InspectionTemplatesScreen';
import { RolesPermissionsScreen } from './screens/RolesPermissionsScreen';
import { CompanySettingsScreen } from './screens/CompanySettingsScreen';
import { RestoreBinScreen } from './screens/RestoreBinScreen';
import { InactiveTenantsScreen } from './screens/InactiveTenantsScreen';
import { NavigationDrawer } from './components/NavigationDrawer';
import SubscriptionGuardModal from './components/SubscriptionGuardModal';

const EmployeeCommunications =
  Platform.OS === 'android' && process.env.EXPO_PUBLIC_NUMBER_PILOT === 'true' &&
  process.env.EXPO_PUBLIC_COMMUNICATIONS_URL
    ? require('./components/EmployeeCommunications').EmployeeCommunications
    : null;

const getAndroidNavBarInset = (screenHeight, windowHeight) => {
  if (Platform.OS !== 'android') return 0;
  const sH = screenHeight || Dimensions.get('screen').height;
  const wH = windowHeight || Dimensions.get('window').height;
  const diff = Math.round(sH - wH);

  // In non-edge-to-edge Android, diff is the system navigation bar height (usually ~48dp or 48 + statusBar)
  if (diff >= 28) {
    const sbH = RNStatusBar.currentHeight || 24;
    const navH = diff > 60 ? (diff - sbH) : diff;
    return Math.max(navH, 48);
  }
  // On modern edge-to-edge Android devices, sH === wH (diff === 0), but the 3-button
  // system navigation bar still overlays the bottom 48dp of the screen!
  // We must return at least 48dp so the tabs sit directly above the system buttons.
  return 48;
};

export default function App() {
  const { user, isAuthenticated, isLoaded, initializeAuth } = useAuthStore();
  const { theme, language } = useThemeStore();
  const [showSplash, setShowSplash] = useState(true);
  const [commsOpen,setCommsOpen]=useState(false);
  useEffect(()=>{setCommsOpen(false)},[user?.id,user?.companyId]);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [activeSubTab, setActiveSubTab] = useState(null);
  const [currentInspectionId, setCurrentInspectionId] = useState(null);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [navParams, setNavParams] = useState({});
  const [navBarInset, setNavBarInset] = useState(() => getAndroidNavBarInset());
  const [navHistory, setNavHistory] = useState([]);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    const handleDimensionChange = ({ screen, window }) => {
      setNavBarInset(getAndroidNavBarInset(screen?.height, window?.height));
    };

    const subscription = Dimensions.addEventListener('change', handleDimensionChange);
    return () => subscription?.remove();
  }, []);

  // Sync fresh permissions for Co-Managers
  useEffect(() => {
    if (user?.role === 'Co-Manager' || user?.isPrimary === false) {
      useAuthStore.getState().fetchPermissions?.();
    }
  }, [user?.role, user?.email]);

  // Sync live subscription status on login / mount & app foreground resume
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    useAuthStore.getState().syncSessionStatus?.();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        useAuthStore.getState().syncSessionStatus?.();
      }
    });
    return () => sub?.remove();
  }, [isAuthenticated, user?.id]);

  // System Edge Swipe & Hardware Back Button Handler: Prevents unexpected app exit
  const handleGoBack = () => {
    // 1. If navigation drawer is open, close it first
    if (drawerVisible) {
      setDrawerVisible(false);
      return true;
    }

    // 2. If in inspection view, exit back to previous tab
    if (currentInspectionId) {
      setCurrentInspectionId(null);
      return true;
    }

    // 3. If history stack exists, go back to previous screen
    if (navHistory.length > 0) {
      const last = navHistory[navHistory.length - 1];
      setNavHistory((prev) => prev.slice(0, -1));
      setActiveTab(last.tab || 'dashboard');
      setActiveSubTab(last.subTab || null);
      setNavParams(last.params || {});
      if (last.inspectionId) setCurrentInspectionId(last.inspectionId);
      return true;
    }

    // 4. If currently on a sub-tab, return to parent tab's main view
    if (activeSubTab) {
      setActiveSubTab(null);
      return true;
    }

    // 5. If on any tab other than 'dashboard', go to 'dashboard'
    if (activeTab !== 'dashboard') {
      setActiveTab('dashboard');
      setActiveSubTab(null);
      return true;
    }

    // 6. If already on dashboard with no history, let default OS exit happen
    return false;
  };

  useEffect(() => {
    const onBackPress = () => handleGoBack();
    const backSubscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => backSubscription.remove();
  }, [drawerVisible, currentInspectionId, navHistory, activeSubTab, activeTab, navParams]);

  const bottomBarPaddingBottom = Platform.OS === 'ios'
    ? 24
    : navBarInset > 0
      ? navBarInset + 4
      : 48;

  const handleNavigate = (tabId, paramsOrSubTab) => {
    if (tabId === 'back' || tabId === 'goBack') {
      return handleGoBack();
    }

    if (tabId === 'dashboard') {
      setNavHistory([]);
      setActiveTab('dashboard');
      setActiveSubTab(null);
      setNavParams({});
      return;
    }

    let subTab = typeof paramsOrSubTab === 'string' ? paramsOrSubTab : paramsOrSubTab?.tab || null;
    const params = typeof paramsOrSubTab === 'object' && paramsOrSubTab !== null ? paramsOrSubTab : {};
    setNavParams(params);

    if (activeTab !== tabId || activeSubTab !== subTab) {
      setNavHistory((prev) => [
        ...prev.slice(-25),
        { tab: activeTab, subTab: activeSubTab, params: navParams, inspectionId: currentInspectionId },
      ]);
    }

    if (tabId === 'inspection' && params && params.inspectionId) {
      setCurrentInspectionId(params.inspectionId);
    }

    // Direct route & sub-tab normalization
    switch (tabId) {
      case 'units':
      case 'drafts':
        setActiveTab('properties');
        setActiveSubTab(tabId);
        break;

      case 'properties':
        setActiveTab('properties');
        setActiveSubTab(subTab || 'properties');
        break;

      case 'leads':
      case 'applications':
      case 'screening':
      case 'leases':
      case 'leasing':
      case 'renewals':
      case 'movein':
      case 'moveout':
        setActiveTab('leads');
        setActiveSubTab(subTab || (tabId === 'leasing' ? 'leases' : tabId));
        break;

      case 'payments':
      case 'invoices':
      case 'rent-ledger':
      case 'ledger':
        if (role === 'Collection Manager') {
          if (tabId === 'invoices') {
            setActiveTab('invoices');
            setActiveSubTab('invoices');
          } else if (tabId === 'rent-ledger' || tabId === 'ledger') {
            setActiveTab('rent-ledger');
            setActiveSubTab('ledger');
          } else {
            setActiveTab('rent');
            setActiveSubTab('payments');
          }
        } else {
          setActiveTab('rent');
          setActiveSubTab(tabId === 'rent-ledger' ? 'ledger' : tabId);
        }
        break;

      case 'rent':
      case 'rent-dashboard':
        if (role === 'Collection Manager') {
          setActiveTab('rent');
          setActiveSubTab('payments');
        } else {
          setActiveTab('rent');
          setActiveSubTab(subTab || 'dashboard');
        }
        break;

      case 'chart-of-accounts':
      case 'income':
      case 'expenses':
        setActiveTab('accounting');
        setActiveSubTab(tabId === 'chart-of-accounts' ? 'coa' : tabId);
        break;

      case 'accounting':
        setActiveTab('accounting');
        setActiveSubTab(subTab || 'dashboard');
        break;

      case 'requests':
      case 'maintenance-requests':
      case 'work-orders':
      case 'violations':
      case 'vendors':
        setActiveTab('maintenance');
        setActiveSubTab(tabId === 'vendors' ? 'staff' : tabId === 'work-orders' ? 'work_orders' : tabId);
        break;

      case 'maintenance':
        setActiveTab('maintenance');
        setActiveSubTab(subTab || 'requests');
        break;

      case 'admin':
      case 'company-settings':
      case 'unit-deletion':
      case 'late-fees':
      case 'users':
      case 'roles':
      case 'payment-settings':
      case 'billing':
      case 'integrations':
      case 'connected':
        setActiveTab('company-settings');
        setActiveSubTab(
          subTab || (tabId === 'admin' || tabId === 'company-settings' ? 'menu' : tabId)
        );
        break;

      case 'more':
        setActiveTab('dashboard');
        setActiveSubTab(null);
        break;

      default:
        setActiveTab(tabId);
        setActiveSubTab(subTab);
        break;
    }
  };

  useEffect(() => {
    initializeAuth();
    useThemeStore.getState().loadTheme();
  }, []);

  // Reset active tab to 'dashboard' whenever user logs in or switches user
  useEffect(() => {
    if (isAuthenticated) {
      setActiveTab('dashboard');
      setActiveSubTab(null);
    }
  }, [user?.email, isAuthenticated]);

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  if (!isLoaded) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={styles.loadingText} allowFontScaling={false}>Initializing Portal...</Text>
      </View>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <StatusBar style="light" />
        <LoginScreen />
      </>
    );
  }

  const getNormalizedRole = (r) => {
    if (!r) return 'Property Manager';
    const lower = String(r).toLowerCase().replace(/_/g, ' ').replace(/-/g, ' ');
    if (lower.includes('super')) return 'Super Admin';
    if (lower.includes('collection')) return 'Collection Manager';
    if (lower.includes('owner')) return 'Owner';
    if (lower.includes('staff') || lower.includes('vendor')) return 'Maintenance Staff';
    if (lower.includes('tenant') || lower.includes('resident')) return 'Tenant';
    if (lower.includes('co manager') || lower.includes('sub manager') || (r === 'Property Manager' && user?.isPrimary === false)) return 'Co-Manager';
    return 'Property Manager';
  };

  const role = getNormalizedRole(user?.role);

  // Role-Specific Navigation Menu Tabs matching Web App strictly
  let moduleTabs = [];

  switch (role) {
    case 'Super Admin':
      moduleTabs = [
        { id: 'dashboard', label: language === 'es' ? 'Tablero' : 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
        { id: 'companies', label: language === 'es' ? 'Empresas' : 'Companies', icon: 'business-outline', activeIcon: 'business' },
        { id: 'subscriptions', label: language === 'es' ? 'Suscripciones' : 'Subscriptions', icon: 'card-outline', activeIcon: 'card' },
        { id: 'wordpress-inquiries', label: 'WP Leads', icon: 'chatbox-ellipses-outline', activeIcon: 'chatbox-ellipses' },
        { id: 'platform-settings', label: language === 'es' ? 'Ajustes' : 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
        { id: 'profile', label: language === 'es' ? 'Perfil' : 'Profile', icon: 'person-outline', activeIcon: 'person' },
      ];
      break;

    case 'Collection Manager':
      moduleTabs = [
        { id: 'dashboard', label: language === 'es' ? 'Tablero' : 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
        { id: 'invoices', label: language === 'es' ? 'Facturas' : 'Invoices', icon: 'document-text-outline', activeIcon: 'document-text' },
        { id: 'rent', label: language === 'es' ? 'Pagos' : 'Payments', icon: 'card-outline', activeIcon: 'card' },
        { id: 'rent-ledger', label: language === 'es' ? 'Libro' : 'Ledger', icon: 'book-outline', activeIcon: 'book' },
        { id: 'profile', label: language === 'es' ? 'Perfil' : 'Profile', icon: 'person-outline', activeIcon: 'person' },
      ];
      break;

    case 'Maintenance Staff':
      moduleTabs = [
        { id: 'dashboard', label: language === 'es' ? 'Tablero' : language === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
        { id: 'mytasks', label: language === 'es' ? 'Mis Tareas' : language === 'hi' ? 'कार्य' : 'My Tasks', icon: 'clipboard-outline', activeIcon: 'clipboard' },
        { id: 'history', label: language === 'es' ? 'Historial' : language === 'hi' ? 'इतिहास' : 'History', icon: 'time-outline', activeIcon: 'time' },
        { id: 'profile', label: language === 'es' ? 'Perfil' : language === 'hi' ? 'प्रोफ़ाइल' : 'Profile', icon: 'person-outline', activeIcon: 'person' },
      ];
      break;

    case 'Owner':
      moduleTabs = [
        { id: 'dashboard', label: language === 'es' ? 'Tablero' : 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
        { id: 'properties', label: language === 'es' ? 'Propiedades' : 'Properties', icon: 'business-outline', activeIcon: 'business' },
        { id: 'rent', label: language === 'es' ? 'Finanzas' : 'Financials', icon: 'card-outline', activeIcon: 'card' },
        { id: 'messages', label: language === 'es' ? 'Mensajes' : 'Messages', icon: 'chatbubbles-outline', activeIcon: 'chatbubbles' },
      ];
      break;

    case 'Tenant':
      moduleTabs = [
        { id: 'dashboard', label: language === 'es' ? 'Tablero' : language === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
        { id: 'lease', label: language === 'es' ? 'Contrato' : language === 'hi' ? 'लीज' : 'Lease', icon: 'document-text-outline', activeIcon: 'document-text' },
        { id: 'rent', label: language === 'es' ? 'Pagos' : language === 'hi' ? 'किराया' : 'Payments', icon: 'card-outline', activeIcon: 'card' },
        { id: 'maintenance', label: language === 'es' ? 'Mantenimiento' : language === 'hi' ? 'मेंटेनेंस' : 'Maintenance', icon: 'construct-outline', activeIcon: 'construct' },
      ];
      break;

    case 'Co-Manager': {
      const coPerms = user?.permissions;
      const canView = (mod) => {
        if (Array.isArray(coPerms) && coPerms.length > 0) {
          const p = coPerms.find((x) => x.module?.toLowerCase() === mod.toLowerCase());
          if (p) return Boolean(p.canView ?? p.view);
        }
        if (mod === 'Accounting' || mod === 'Reports') return false;
        return true;
      };
      moduleTabs = [
        { id: 'dashboard', label: language === 'es' ? 'Tablero' : language === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
      ];
      if (canView('Properties')) {
        moduleTabs.push({ id: 'properties', label: language === 'es' ? 'Propiedades' : language === 'hi' ? 'संपत्तियां' : 'Properties', icon: 'business-outline', activeIcon: 'business' });
      }
      if (canView('Tenants')) {
        moduleTabs.push({ id: 'tenants', label: language === 'es' ? 'Inquilinos' : language === 'hi' ? 'किरायेदार' : 'Tenants', icon: 'people-outline', activeIcon: 'people' });
      }
      if (canView('Owners')) {
        moduleTabs.push({ id: 'owners', label: language === 'es' ? 'Propietarios' : language === 'hi' ? 'मालिक' : 'Owners', icon: 'person-add-outline', activeIcon: 'person-add' });
      }
      if (canView('Rent & Payments') && moduleTabs.length < 5) {
        moduleTabs.push({ id: 'rent', label: language === 'es' ? 'Pagos' : language === 'hi' ? 'किराया' : 'Payments', icon: 'card-outline', activeIcon: 'card' });
      }
      break;
    }

    case 'Property Manager':
    default:
      moduleTabs = [
        { id: 'dashboard', label: language === 'es' ? 'Tablero' : language === 'hi' ? 'डैशबोर्ड' : 'Dashboard', icon: 'grid-outline', activeIcon: 'grid' },
        { id: 'properties', label: language === 'es' ? 'Propiedades' : language === 'hi' ? 'संपत्तियां' : 'Properties', icon: 'business-outline', activeIcon: 'business' },
        { id: 'owners', label: language === 'es' ? 'Propietarios' : language === 'hi' ? 'मालिक' : 'Owners', icon: 'person-add-outline', activeIcon: 'person-add' },
        { id: 'tenants', label: language === 'es' ? 'Inquilinos' : language === 'hi' ? 'किरायेदार' : 'Tenants', icon: 'people-outline', activeIcon: 'people' },
      ];
      break;
  }

  // 1-to-1 Dashboard & Screen Router for ALL 14 Web Menus
  const renderDashboardByRole = () => {
    switch (role) {
      case 'Super Admin':
        return <AdminDashboard onNavigate={(screenId) => handleNavigate(screenId)} onOpenMenu={() => setDrawerVisible(true)} />;
      case 'Co-Manager':
      case 'Property Manager':
        return <ManagerDashboard onNavigate={handleNavigate} onOpenMenu={() => setDrawerVisible(true)} />;
      case 'Collection Manager':
        return <CollectionDashboard onNavigate={handleNavigate} onOpenMenu={() => setDrawerVisible(true)} />;
      case 'Maintenance Staff':
        return <MaintenanceStaffDashboard activeSubTab="dashboard" onNavigate={handleNavigate} />;
      case 'Owner':
        return <OwnerDashboard onNavigate={handleNavigate} onOpenMenu={() => setDrawerVisible(true)} />;
      case 'Tenant':
        return <TenantDashboard onNavigate={handleNavigate} onOpenMenu={() => setDrawerVisible(true)} />;
      default:
        return <ManagerDashboard onNavigate={handleNavigate} onOpenMenu={() => setDrawerVisible(true)} />;
    }
  };

  const renderScreen = () => {
    if (role === 'Maintenance Staff') {
      if (activeTab === 'dashboard') return <MaintenanceStaffDashboard activeSubTab="dashboard" onNavigate={handleNavigate} onBack={handleGoBack} />;
      if (activeTab === 'mytasks') return <MaintenanceStaffDashboard activeSubTab="mytasks" onNavigate={handleNavigate} onBack={handleGoBack} />;
      if (activeTab === 'messages' || activeTab === 'communication') return <TenantMessagesScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      if (activeTab === 'history') return <MaintenanceStaffDashboard activeSubTab="history" onNavigate={handleNavigate} onBack={handleGoBack} />;
      if (activeTab === 'profile') return <ProfileScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
    }

    switch (activeTab) {
      case 'dashboard':
        return renderDashboardByRole();
      case 'subscriptions':
        return <SubscriptionsScreen />;
      case 'platform-users':
        return <PlatformUsersScreen />;
      case 'wordpress-inquiries':
        return <WordPressInquiriesScreen />;
      case 'platform-settings':
        return <PlatformSettingsScreen />;
      case 'inspection-templates':
        return <InspectionTemplatesScreen />;
      case 'roles-permissions':
        return <RolesPermissionsScreen />;
      case 'integrations':
        return <CompanySettingsScreen initialTab="integrations" onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'lease':
      case 'leasing':
        return role === 'Tenant' ? <TenantLeaseScreen /> : <LeadsScreen initialTab={activeSubTab || 'leases'} onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'properties':
        return role === 'Owner' ? (
          <OwnerPropertiesScreen onNavigate={handleNavigate} onBack={handleGoBack} />
        ) : (
          <PropertiesScreen
            initialTab={activeSubTab || 'properties'}
            initialUnitStatusFilter={navParams.statusFilter}
            targetUnitId={navParams.unitId}
            targetPropertyId={navParams.propertyId}
            onNavigate={handleNavigate}
            onBack={handleGoBack}
          />
        );
      case 'units':
        return (
          <PropertiesScreen
            initialTab="units"
            initialUnitStatusFilter={navParams.statusFilter}
            targetUnitId={navParams.unitId || navParams.id}
            targetPropertyId={navParams.propertyId}
            onNavigate={handleNavigate}
            onBack={handleGoBack}
          />
        );
      case 'drafts':
        return <PropertiesScreen initialTab="drafts" onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'leads':
      case 'applications':
      case 'screening':
      case 'leases':
      case 'renewals':
      case 'movein':
      case 'moveout':
        return (
          <LeadsScreen
            initialTab={activeSubTab || activeTab}
            targetLeaseId={navParams.leaseId || navParams.id}
            onNavigate={handleNavigate}
            onBack={handleGoBack}
          />
        );
      case 'inspection':
        return <InspectionDetailsScreen inspectionId={currentInspectionId} onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'tenants':
        return (
          <TenantsScreen
            initialStatusFilter={navParams.statusFilter || 'All'}
            initialAdoptionFilter={navParams.filter || navParams.adoptionFilter || null}
            targetTenantId={navParams.tenantId || navParams.id}
            onNavigate={handleNavigate}
            onBack={handleGoBack}
          />
        );
      case 'owners':
        return <OwnersScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'documents':
        return <TenantDocumentsScreen initialTab={activeSubTab || 'tenant'} onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'restore-bin':
        return <RestoreBinScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'inactive-tenants':
        return <InactiveTenantsScreen onBack={handleGoBack} />;
      case 'invoices':
        if (role === 'Property Manager' || role === 'Co-Manager' || role === 'Collection Manager') {
          return (
            <ManagerRentPaymentsScreen
              initialTab="invoices"
              initialStatusFilter={navParams.statusFilter || navParams.filter || ''}
              targetInvoiceId={navParams.invoiceId || navParams.id}
              targetPaymentId={navParams.paymentId}
              onNavigate={handleNavigate}
              onBack={handleGoBack}
            />
          );
        }
        return <InvoicesScreen />;
      case 'communication':
      case 'messages':
        return (role === 'Property Manager' || role === 'Co-Manager') ? <ManagerCommunicationScreen onNavigate={handleNavigate} onBack={handleGoBack} /> : <TenantMessagesScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'notifications':
        return role === 'Tenant' ? <TenantNotificationsScreen onNavigate={handleNavigate} onBack={handleGoBack} /> : <NotificationsScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'statements':
        return <StatementsScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'reports':
        return role === 'Owner' ? <OwnerReportsScreen onNavigate={handleNavigate} onBack={handleGoBack} /> : <ReportsScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'rent':
      case 'payments':
      case 'rent-dashboard':
        if (role === 'Owner') return <OwnerFinancialsScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
        if (role === 'Property Manager' || role === 'Co-Manager' || role === 'Collection Manager') {
          return (
            <ManagerRentPaymentsScreen
              initialTab={activeSubTab || (activeTab === 'payments' || role === 'Collection Manager' ? 'payments' : 'dashboard')}
              initialStatusFilter={navParams.statusFilter || navParams.filter || ''}
              targetPaymentId={navParams.paymentId || navParams.id}
              targetInvoiceId={navParams.invoiceId || navParams.id}
              onNavigate={handleNavigate}
              onBack={handleGoBack}
            />
          );
        }
        return <RentScreen />;
      case 'financials':
      case 'ledger':
      case 'rent-ledger':
        if (role === 'Owner') return <OwnerFinancialsScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
        if (role === 'Property Manager' || role === 'Co-Manager' || role === 'Collection Manager') {
          return (
            <ManagerRentPaymentsScreen
              initialTab="ledger"
              initialStatusFilter={navParams.statusFilter || navParams.filter || ''}
              targetPaymentId={navParams.paymentId || navParams.id}
              targetInvoiceId={navParams.invoiceId || navParams.id}
              onNavigate={handleNavigate}
              onBack={handleGoBack}
            />
          );
        }
        return <TenantLedgerScreen />;
      case 'accounting':
      case 'chart-of-accounts':
      case 'income':
      case 'expenses':
        if (role === 'Owner') return <OwnerFinancialsScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
        if (role === 'Property Manager' || role === 'Co-Manager' || role === 'Collection Manager') {
          return <ManagerAccountingScreen initialTab={activeSubTab || 'dashboard'} onNavigate={handleNavigate} onBack={handleGoBack} />;
        }
        return <TenantLedgerScreen />;
      case 'maintenance':
      case 'work-orders':
      case 'violations':
      case 'vendors': {
        const defaultMaintenanceTab = activeTab === 'work-orders'
          ? 'work_orders'
          : activeTab === 'violations'
          ? 'violations'
          : activeTab === 'vendors'
          ? 'staff'
          : 'requests';
        if (role === 'Tenant') {
          return <TenantMaintenanceScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
        }
        return role === 'Owner' ? (
          <OwnerMaintenanceScreen onNavigate={handleNavigate} onBack={handleGoBack} />
        ) : (
          <MaintenanceScreen
            initialTab={activeSubTab || defaultMaintenanceTab}
            initialStatusFilter={navParams.statusFilter || ''}
            targetWorkOrderId={navParams.workOrderId || navParams.id}
            isInternalFilter={Boolean(navParams.isInternal)}
            onNavigate={handleNavigate}
            onBack={handleGoBack}
          />
        );
      }
      case 'companies':
        return <CompaniesScreen />;
      case 'distributions':
        return <DistributionsScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'ai':
        return <AIAssistantScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'company-settings':
      case 'admin':
        return <CompanySettingsScreen initialTab={activeSubTab || 'menu'} onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'profile':
        if (role === 'Tenant') {
          return <TenantProfileScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
        }
        return <ProfileScreen onNavigate={handleNavigate} onBack={handleGoBack} />;
      case 'more':
        if (role === 'Tenant') {
          return (
            <TenantServicesScreen
              onNavigate={(screenId) => {
                if (screenId === 'logout') {
                  useAuthStore.getState().logout();
                } else {
                  handleNavigate(screenId);
                }
              }}
            />
          );
        }
        if (role === 'Owner') {
          return (
            <OwnerServicesScreen
              onNavigate={(screenId) => {
                if (screenId === 'logout') {
                  useAuthStore.getState().logout();
                } else {
                  handleNavigate(screenId);
                }
              }}
            />
          );
        }
        if (role === 'Property Manager' || role === 'Co-Manager') {
          return (
            <ManagerServicesScreen
              onNavigate={(screenId) => {
                if (screenId === 'logout') {
                  useAuthStore.getState().logout();
                } else {
                  handleNavigate(screenId);
                }
              }}
            />
          );
        }
        return renderDashboardByRole();
      default:
        return renderDashboardByRole();
    }
  };

  const handleTabPress = (tabId) => {
    handleNavigate(tabId);
  };

  const isDarkMode = theme === 'dark';

  return (
    <View style={[styles.container, { backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc' }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />


      {activeTab==='dashboard'&&user?.role==='Property Manager'&&user?.isPrimary&&user?.companyId&&<TouchableOpacity onPress={()=>setCommsOpen(true)} style={{padding:12}}><Text style={{color:'#2563eb'}}>Communications setup (optional)</Text></TouchableOpacity>}
      <Modal visible={!!(commsOpen&&user?.role==='Property Manager'&&user?.isPrimary&&user?.companyId)} onRequestClose={()=>setCommsOpen(false)} animationType='slide'><ScrollView contentContainerStyle={{padding:20,paddingTop:48}}>{user?.companyId&&<CompanyCommunicationsSetup key={user.id+user.companyId} companyId={user.companyId} onDone={()=>setCommsOpen(false)}/>}</ScrollView></Modal>
      {activeTab === 'dashboard' && !commsOpen && EmployeeCommunications && (
          <EmployeeCommunications
            key={JSON.stringify([user?.companyId, user?.id, user?.role])}
            user={user}
          />
        )}
      {/* Main Screen Content */}
      <View style={[styles.content, activeTab !== 'dashboard' && styles.nonDashboardContent]}>
        {renderScreen()}
      </View>

      {/* Fixed Bottom Navigation Bar - automatically hidden when keyboard is open */}
      {!isKeyboardVisible && (
        <View
          style={[
            styles.bottomBarContainer,
            {
              paddingBottom: bottomBarPaddingBottom,
              backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
              borderTopColor: isDarkMode ? '#334155' : '#e2e8f0',
            },
          ]}
        >
          <View style={styles.fixedBottomBar}>
            {moduleTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const useIonicon =
                typeof tab.icon === 'string' &&
                (tab.icon.includes('-outline') ||
                  ['grid', 'clipboard', 'time', 'person', 'menu', 'card', 'hammer', 'document-text', 'business', 'people', 'apps'].includes(tab.icon));
              return (
                <TouchableOpacity
                  key={`bottom-${tab.id}`}
                  style={[
                    styles.bottomTabItem,
                    isActive && { backgroundColor: isDarkMode ? 'rgba(56, 189, 248, 0.12)' : 'rgba(56, 189, 248, 0.08)' },
                  ]}
                  onPress={() => handleTabPress(tab.id)}
                  activeOpacity={0.7}
                >
                  {isActive && (
                    <View
                      style={{
                        height: 2.5,
                        backgroundColor: '#38bdf8',
                        position: 'absolute',
                        top: -8,
                        left: 10,
                        right: 10,
                        borderRadius: 2,
                      }}
                    />
                  )}
                  {useIonicon ? (
                    <Ionicons
                      name={isActive ? tab.activeIcon : tab.icon}
                      size={20}
                      color={isActive ? '#38bdf8' : isDarkMode ? '#94a3b8' : '#64748b'}
                      style={{ marginBottom: 2 }}
                    />
                  ) : (
                    <Text style={[styles.bottomTabIcon, { color: isActive ? '#38bdf8' : isDarkMode ? '#94a3b8' : '#64748b' }]} allowFontScaling={false}>
                      {tab.icon}
                    </Text>
                  )}
                  <Text
                    style={[
                      styles.bottomTabText,
                      isActive && styles.bottomTabTextActive,
                      { color: isActive ? '#38bdf8' : isDarkMode ? '#94a3b8' : '#64748b' },
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                    adjustsFontSizeToFit={true}
                    minimumFontScale={0.75}
                    allowFontScaling={false}
                    maxFontSizeMultiplier={1}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {/* Navigation Drawer (DoorLoop Photo 3 Style) */}
      <NavigationDrawer
        visible={drawerVisible}
        onClose={() => setDrawerVisible(false)}
        activeScreen={activeTab}
        activeTab={activeSubTab}
        onSelectScreen={(screenId, subTab) => {
          setDrawerVisible(false);
          handleNavigate(screenId, subTab);
        }}
      />

      <SubscriptionGuardModal />
    </View>
  );
}

const statusBarHeight = (Constants?.statusBarHeight && Constants.statusBarHeight > 0)
  ? (Platform.OS === 'ios' ? Math.max(Constants.statusBarHeight + 2, 52) : Constants.statusBarHeight)
  : (Platform.OS === 'ios' ? 52 : (RNStatusBar.currentHeight || 28));

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    paddingTop: statusBarHeight,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#94a3b8',
    marginTop: 12,
    fontSize: 13,
  },
  content: {
    flex: 1,
  },
  nonDashboardContent: {
    paddingTop: Platform.OS === 'ios' ? 16 : 14,
  },
  bottomBarContainer: {
    backgroundColor: '#1e293b',
    borderTopWidth: 1,
    borderTopColor: '#334155',
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 8,
  },
  fixedBottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  bottomTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 1,
    borderRadius: 8,
    minWidth: 0,
    overflow: 'hidden',
  },
  bottomTabItemActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  bottomTabIcon: {
    fontSize: 16,
    marginBottom: 2,
  },
  bottomTabText: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '600',
    marginTop: 2,
    letterSpacing: -0.3,
    textAlign: 'center',
    width: '100%',
  },
  bottomTabTextActive: {
    color: '#38bdf8',
    fontWeight: '700',
  },
});
