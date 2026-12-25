import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  Platform,
  LayoutAnimation,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '../store/useStore';
import { useTranslation } from '../i18n';
import { useThemeColors } from '../theme';
import { PlanUpgradeBadge } from './PlanUpgradeBadge';

export const NavigationDrawer = ({ visible, onClose, activeScreen, activeTab, onSelectScreen }) => {
  const { user, logout } = useAuthStore();
  const { t, language, roleLabel } = useTranslation();
  const { colors, isDarkMode } = useThemeColors();
  const styles = getStyles(colors, isDarkMode);

  // Submenu accordion state
  const [expandedMenus, setExpandedMenus] = useState({});

  const toggleSubmenu = (menuId) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedMenus((prev) => ({
      ...prev,
      [menuId]: !prev[menuId],
    }));
  };

  const roleLower = String(user?.role || '').toLowerCase();
  const isSuperAdmin = roleLower.includes('super');
  const isCollectionManager = roleLower.includes('collection');
  const isOwner = roleLower.includes('owner');
  const isTenant = roleLower.includes('tenant') || roleLower.includes('resident');
  const isStaff = roleLower.includes('staff') || roleLower.includes('vendor');
  const isCoManager = roleLower.includes('co manager') || roleLower.includes('co-manager') || roleLower.includes('sub manager') || (user?.role === 'Property Manager' && user?.isPrimary === false);

  // DOORLOOP-STYLE SPECIFICATION (Exact Photo 3 Structure)
  const managerMenus = [
    {
      id: 'dashboard',
      title: t('menu.overview'),
      icon: 'home-outline',
      screen: 'dashboard',
    },
    {
      id: 'ai',
      title: t('menu.aiAssistant'),
      icon: 'sparkles-outline',
      screen: 'ai',
      badge: 'PRO',
    },
    {
      id: 'properties',
      title: t('menu.properties'),
      icon: 'business-outline',
      screen: 'properties',
      submenus: [
        { id: 'prop-list', title: t('menu.properties'), screen: 'properties', tab: 'properties' },
        { id: 'prop-units', title: t('menu.units'), screen: 'properties', tab: 'units' },
        { id: 'prop-drafts', title: t('menu.drafts'), screen: 'properties', tab: 'drafts' },
      ],
    },
    {
      id: 'tenants',
      title: t('menu.tenants'),
      icon: 'people-outline',
      screen: 'tenants',
      submenus: [
        { id: 'tenants-dir', title: t('menu.tenantDirectory'), screen: 'tenants' },
        { id: 'inactive-tenants', title: t('menu.inactiveTenants'), screen: 'inactive-tenants' },
      ],
    },
    {
      id: 'owners',
      title: t('menu.owners'),
      icon: 'person-circle-outline',
      screen: 'owners',
    },
    {
      id: 'leasing',
      title: t('menu.leasing'),
      icon: 'document-text-outline',
      screen: 'leads',
      submenus: [
        { id: 'lease-leads', title: t('menu.leads'), screen: 'leads', tab: 'leads' },
        { id: 'lease-apps', title: t('menu.applications'), screen: 'leads', tab: 'applications' },
        { id: 'lease-screen', title: t('menu.tenantScreening'), screen: 'leads', tab: 'screening' },
        { id: 'lease-list', title: t('menu.activeLeases'), screen: 'leads', tab: 'leases' },
        { id: 'lease-renew', title: t('menu.renewals'), screen: 'leads', tab: 'renewals' },
        { id: 'lease-movein', title: t('menu.moveIn'), screen: 'leads', tab: 'movein' },
        { id: 'lease-moveout', title: t('menu.moveOut'), screen: 'leads', tab: 'moveout' },
        { id: 'lease-temp', title: t('menu.inspectionTemplates'), screen: 'inspection-templates' },
      ],
    },
    {
      id: 'maintenance',
      title: t('menu.maintenance'),
      icon: 'hammer-outline',
      screen: 'maintenance',
      submenus: [
        { id: 'maint-dash', title: t('menu.overview'), screen: 'maintenance', tab: 'dashboard' },
        { id: 'maint-req', title: t('menu.serviceRequests'), screen: 'maintenance', tab: 'requests' },
        { id: 'maint-wo', title: t('menu.workOrders'), screen: 'maintenance', tab: 'work_orders' },
        { id: 'maint-viol', title: t('menu.violations'), screen: 'maintenance', tab: 'violations' },
        { id: 'maint-vend', title: t('menu.maintenanceStaff'), screen: 'maintenance', tab: 'staff' },
      ],
    },
    {
      id: 'accounting',
      title: t('menu.accounting'),
      icon: 'calculator-outline',
      screen: 'accounting',
      submenus: [
        { id: 'acc-dash', title: t('menu.cashFlow'), screen: 'accounting', tab: 'dashboard' },
        { id: 'acc-coa', title: t('menu.chartOfAccounts'), screen: 'accounting', tab: 'coa' },
        { id: 'acc-inc', title: t('menu.income'), screen: 'accounting', tab: 'income' },
        { id: 'acc-exp', title: t('menu.expenses'), screen: 'accounting', tab: 'expenses' },
      ],
    },
    {
      id: 'rent',
      title: t('menu.rentAndPayments'),
      icon: 'card-outline',
      screen: 'rent',
      submenus: [
        { id: 'rent-pay', title: t('menu.receivedPayments'), screen: 'rent', tab: 'payments' },
        { id: 'rent-inv', title: t('menu.invoices'), screen: 'rent', tab: 'invoices' },
        { id: 'rent-ledg', title: t('menu.rentLedger'), screen: 'rent', tab: 'ledger' },
      ],
    },
    {
      id: 'communication',
      title: t('menu.communications'),
      icon: 'chatbubble-ellipses-outline',
      screen: 'communication',
    },
    {
      id: 'documents',
      title: t('menu.documents'),
      icon: 'folder-outline',
      screen: 'documents',
    },
    {
      id: 'restore-bin',
      title: t('menu.restoreBin'),
      icon: 'refresh-circle-outline',
      screen: 'restore-bin',
    },
    {
      id: 'reports',
      title: t('menu.reports'),
      icon: 'bar-chart-outline',
      screen: 'reports',
    },
  ];

  // Auto-refresh Co-Manager permissions on drawer open
  React.useEffect(() => {
    if (visible && isCoManager) {
      useAuthStore.getState().fetchPermissions?.();
    }
  }, [visible, isCoManager]);

  // Co-Manager filtered menus
  const filteredCoManagerMenus = managerMenus.filter((m) => {
    let moduleName = '';
    if (m.id === 'properties') moduleName = 'Properties';
    else if (m.id === 'tenants') moduleName = 'Tenants';
    else if (m.id === 'owners') moduleName = 'Owners';
    else if (m.id === 'leasing') moduleName = 'Leasing';
    else if (m.id === 'maintenance') moduleName = 'Maintenance';
    else if (m.id === 'accounting') moduleName = 'Accounting';
    else if (m.id === 'rent' || m.id === 'rent-payments') moduleName = 'Rent & Payments';
    else if (m.id === 'documents') moduleName = 'Documents';
    else if (m.id === 'reports') moduleName = 'Reports';
    else if (m.id === 'communication') moduleName = 'Communication';
    else if (m.id === 'ai') moduleName = 'AI Assistant';
    else if (m.id === 'restore-bin' || m.id === 'bin') moduleName = 'Restore Bin';

    if (!moduleName) return true;
    const userPerms = user?.permissions;
    if (Array.isArray(userPerms) && userPerms.length > 0) {
      const p = userPerms.find((x) => x.module?.toLowerCase() === moduleName.toLowerCase());
      if (p) return Boolean(p.canView ?? p.view);
    }
    // Block sensitive owner modules by default for Co-Managers
    if (moduleName === 'Accounting' || moduleName === 'Reports' || moduleName === 'Company Settings') {
      return false;
    }
    return true;
  });

  // Specific roles fallback
  let currentRoleMenus = isCoManager ? filteredCoManagerMenus : managerMenus;
  if (isSuperAdmin) {
    currentRoleMenus = [
      { id: 'dashboard', title: t('menu.dashboard'), icon: 'grid-outline', screen: 'dashboard' },
      { id: 'companies', title: t('menu.companies'), icon: 'business-outline', screen: 'companies' },
      { id: 'subscriptions', title: t('menu.subscriptions'), icon: 'card-outline', screen: 'subscriptions' },
      { id: 'platform-payments', title: t('menu.platformPayments'), icon: 'wallet-outline', screen: 'platform-payments' },
    ];
  } else if (isOwner) {
    currentRoleMenus = [
      { id: 'dashboard', title: t('menu.overview'), icon: 'home-outline', screen: 'dashboard' },
      { id: 'properties', title: t('menu.properties'), icon: 'business-outline', screen: 'properties' },
      { id: 'financials', title: t('menu.financials'), icon: 'card-outline', screen: 'financials' },
      { id: 'statements', title: t('menu.statements'), icon: 'document-text-outline', screen: 'statements' },
      { id: 'distributions', title: t('menu.distributions'), icon: 'cash-outline', screen: 'distributions' },
      { id: 'maintenance', title: t('menu.maintenance'), icon: 'checkbox-outline', screen: 'maintenance' },
      { id: 'documents', title: t('menu.documents'), icon: 'folder-outline', screen: 'documents' },
      { id: 'reports', title: t('menu.reports'), icon: 'bar-chart-outline', screen: 'reports' },
      { id: 'communication', title: t('menu.communications'), icon: 'chatbubble-ellipses-outline', screen: 'communication' },
    ];
  } else if (isTenant) {
    currentRoleMenus = [
      { id: 'dashboard', title: t('menu.overview'), icon: 'home-outline', screen: 'dashboard' },
      { id: 'lease', title: t('menu.myLease'), icon: 'document-text-outline', screen: 'lease' },
      { id: 'rent', title: t('menu.rentAndPayments'), icon: 'card-outline', screen: 'rent' },
      { id: 'maintenance', title: t('menu.maintenanceRequests'), icon: 'checkbox-outline', screen: 'maintenance' },
      { id: 'documents', title: t('menu.documents'), icon: 'folder-outline', screen: 'documents' },
      { id: 'communication', title: t('menu.messages'), icon: 'chatbubble-ellipses-outline', screen: 'communication' },
      { id: 'ai', title: t('menu.aiAssistant'), icon: 'sparkles-outline', screen: 'ai', badge: 'AI' },
    ];
  } else if (isCollectionManager) {
    currentRoleMenus = [
      { id: 'dashboard', title: t('menu.overview'), icon: 'home-outline', screen: 'dashboard' },
      { id: 'invoices', title: language === 'es' ? 'Facturas' : 'Tenant Invoices', icon: 'document-text-outline', screen: 'invoices' },
      { id: 'payments', title: language === 'es' ? 'Historial de Pagos' : 'Payment History', icon: 'card-outline', screen: 'payments' },
      { id: 'rent-ledger', title: language === 'es' ? 'Libro Mayor' : 'Tenant Ledger', icon: 'book-outline', screen: 'rent-ledger' },
      { id: 'profile', title: t('menu.profile'), icon: 'person-outline', screen: 'profile' },
    ];
  } else if (isStaff) {
    currentRoleMenus = [
      { id: 'dashboard', title: t('menu.overview'), icon: 'home-outline', screen: 'dashboard' },
      { id: 'mytasks', title: t('menu.myTasks'), icon: 'checkbox-outline', screen: 'mytasks' },
      { id: 'communication', title: t('menu.messages'), icon: 'chatbubble-ellipses-outline', screen: 'communication' },
      { id: 'history', title: t('menu.taskHistory'), icon: 'time-outline', screen: 'history' },
      { id: 'profile', title: t('menu.profile'), icon: 'person-outline', screen: 'profile' },
    ];
  }

  const handleSelect = (screenId, tabId) => {
    onSelectScreen(screenId, tabId);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={true} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={styles.drawerContainer}>
          <View style={styles.safeArea}>
            {/* Header User Card (Tap to view Profile) */}
            <View style={styles.userHeader}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}
                onPress={() => handleSelect('profile')}
                activeOpacity={0.8}
              >
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarText} allowFontScaling={false}>
                    {user?.firstName?.charAt(0) || user?.email?.charAt(0) || 'W'}
                  </Text>
                </View>
                <View style={styles.userInfo}>
                  <Text style={styles.userName} numberOfLines={1} allowFontScaling={false}>
                    {user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Property Manager'}
                  </Text>
                  <View style={styles.roleBadge}>
                    <Text style={styles.roleBadgeText} allowFontScaling={false}>
                      {roleLabel(user?.role || 'Property Manager')}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
              <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.divider} />

            <PlanUpgradeBadge
              variant="drawer"
              onNavigateToPlans={() => handleSelect('billing')}
            />

            {/* Scrollable Navigation Menu (Exact Photo 3 Clean Text Lines) */}
            <ScrollView
              style={styles.menuList}
              contentContainerStyle={styles.menuContentContainer}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled={true}
            >
              {currentRoleMenus.map((item, index) => {
                const hasSub = Array.isArray(item.submenus) && item.submenus.length > 0;
                const isExpanded = expandedMenus[item.id] || false;
                const isCurrentScreen = activeScreen === item.screen;

                return (
                  <View key={`${item.id}-${index}`} style={styles.menuItemWrapper}>
                    <TouchableOpacity
                      style={[
                        styles.menuItem,
                        isCurrentScreen && !hasSub && styles.menuItemActive,
                      ]}
                      onPress={() => {
                        handleSelect(item.screen, item.tab || null);
                      }}
                      activeOpacity={0.7}
                    >
                      <View style={styles.menuItemLeft}>
                        <Ionicons
                          name={item.icon}
                          size={19}
                          color={isCurrentScreen ? '#38bdf8' : colors.textPrimary}
                          style={{ marginRight: 12 }}
                        />
                        <Text
                          style={[
                            styles.menuItemText,
                            isCurrentScreen && styles.menuItemTextActive,
                          ]}
                          numberOfLines={1}
                          allowFontScaling={false}
                        >
                          {item.title}
                        </Text>
                      </View>

                      {item.badge ? (
                        <View style={styles.proBadge}>
                          <Ionicons name="sparkles" size={10} color="#f59e0b" style={{ marginRight: 3 }} />
                          <Text style={styles.proBadgeText} allowFontScaling={false}>{item.badge}</Text>
                        </View>
                      ) : null}

                      {hasSub && (
                        <TouchableOpacity
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          onPress={() => toggleSubmenu(item.id)}
                          style={{ padding: 4 }}
                        >
                          <Ionicons
                            name={isExpanded ? 'chevron-down' : 'chevron-forward'}
                            size={16}
                            color={colors.textMuted}
                          />
                        </TouchableOpacity>
                      )}
                    </TouchableOpacity>

                    {/* Submenus if expanded */}
                    {hasSub && isExpanded && (
                      <View style={styles.submenuContainer}>
                        {item.submenus.map((sub) => {
                          const isSubActive =
                            activeScreen === sub.screen && (!sub.tab || activeTab === sub.tab);
                          return (
                            <TouchableOpacity
                              key={sub.id}
                              style={[
                                styles.submenuItem,
                                isSubActive && styles.submenuItemActive,
                              ]}
                              onPress={() => handleSelect(sub.screen, sub.tab)}
                              activeOpacity={0.7}
                            >
                              <View style={[styles.subBullet, isSubActive && styles.subBulletActive]} />
                              <Text
                                style={[
                                  styles.submenuText,
                                  isSubActive && styles.submenuTextActive,
                                ]}
                                numberOfLines={1}
                                allowFontScaling={false}
                              >
                                {sub.title}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}

              <View style={[styles.divider, { marginVertical: 10 }]} />

              {/* Bottom Standard Menu Links */}
              {!isCollectionManager && !isStaff && (
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => handleSelect('profile')}
                  activeOpacity={0.7}
                >
                  <View style={styles.menuItemLeft}>
                    <Ionicons name="person-outline" size={19} color={colors.textPrimary} style={{ marginRight: 12 }} />
                    <Text style={styles.menuItemText} allowFontScaling={false}>{t('menu.profile')}</Text>
                  </View>
                </TouchableOpacity>
              )}

              {!isTenant && !isOwner && !isStaff && !isCollectionManager && !isCoManager && (
                <TouchableOpacity
                  style={styles.menuItem}
                  onPress={() => handleSelect('company-settings')}
                  activeOpacity={0.7}
                >
                  <View style={styles.menuItemLeft}>
                    <Ionicons name="settings-outline" size={19} color={colors.textPrimary} style={{ marginRight: 12 }} />
                    <Text style={styles.menuItemText} allowFontScaling={false}>{t('menu.settings')}</Text>
                  </View>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => handleSelect('notifications')}
                activeOpacity={0.7}
              >
                <View style={styles.menuItemLeft}>
                  <Ionicons name="notifications-outline" size={19} color={colors.textPrimary} style={{ marginRight: 12 }} />
                  <Text style={styles.menuItemText} allowFontScaling={false}>{t('menu.notifications')}</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.logoutButton}
                onPress={() => {
                  onClose();
                  logout();
                }}
                activeOpacity={0.8}
              >
                <Ionicons name="log-out-outline" size={18} color="#ef4444" style={{ marginRight: 8 }} />
                <Text style={styles.logoutText} allowFontScaling={false}>{t('menu.logout')}</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const getStyles = (colors, isDarkMode) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      flexDirection: 'row',
      backgroundColor: 'rgba(0, 0, 0, 0.55)',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    },
    drawerContainer: {
      width: '82%',
      maxWidth: 320,
      backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
      height: '100%',
      shadowColor: '#000',
      shadowOffset: { width: 4, height: 0 },
      shadowOpacity: isDarkMode ? 0.5 : 0.15,
      shadowRadius: 12,
      elevation: 16,
    },
    safeArea: {
      flex: 1,
      paddingTop: Platform.OS === 'android' ? 40 : 54,
    },
    userHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingBottom: 14,
    },
    avatarCircle: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: '#2563eb',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    avatarText: {
      color: '#ffffff',
      fontSize: 17,
      fontWeight: '800',
    },
    userInfo: {
      flex: 1,
    },
    userName: {
      color: colors.textPrimary,
      fontSize: 14.5,
      fontWeight: '800',
    },
    roleBadge: {
      alignSelf: 'flex-start',
      backgroundColor: 'rgba(56, 189, 248, 0.12)',
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 5,
      marginTop: 3,
    },
    roleBadgeText: {
      color: '#38bdf8',
      fontSize: 10,
      fontWeight: '700',
    },
    closeBtn: {
      padding: 6,
      borderRadius: 20,
    },
    divider: {
      height: 1,
      backgroundColor: colors.cardBorder,
      marginHorizontal: 16,
    },
    menuList: {
      flex: 1,
    },
    menuContentContainer: {
      paddingHorizontal: 10,
      paddingTop: 10,
      paddingBottom: 40,
    },
    menuItemWrapper: {
      marginBottom: 2,
    },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 11,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: 'transparent',
    },
    menuItemActive: {
      backgroundColor: 'rgba(56, 189, 248, 0.12)',
    },
    menuItemLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    menuItemText: {
      color: colors.textPrimary,
      fontSize: 13.5,
      fontWeight: '600',
    },
    menuItemTextActive: {
      color: '#38bdf8',
      fontWeight: '800',
    },
    proBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(245, 158, 11, 0.15)',
      borderWidth: 1,
      borderColor: 'rgba(245, 158, 11, 0.3)',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
      marginRight: 6,
    },
    proBadgeText: {
      color: '#f59e0b',
      fontSize: 9.5,
      fontWeight: '800',
    },
    submenuContainer: {
      paddingLeft: 22,
      paddingRight: 6,
      paddingVertical: 2,
      borderLeftWidth: 1.5,
      borderLeftColor: isDarkMode ? '#334155' : '#cbd5e1',
      marginLeft: 22,
      marginVertical: 2,
    },
    submenuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 6,
      marginBottom: 1,
    },
    submenuItemActive: {
      backgroundColor: 'rgba(56, 189, 248, 0.15)',
    },
    subBullet: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: colors.textMuted,
      marginRight: 8,
    },
    subBulletActive: {
      backgroundColor: '#38bdf8',
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    submenuText: {
      color: colors.textSecondary,
      fontSize: 12.5,
      fontWeight: '550',
    },
    submenuTextActive: {
      color: '#38bdf8',
      fontWeight: '750',
    },
    logoutButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 11,
      backgroundColor: 'rgba(239, 68, 68, 0.1)',
      borderRadius: 10,
      borderWidth: 1,
      borderColor: 'rgba(239, 68, 68, 0.25)',
      marginTop: 14,
      marginHorizontal: 4,
    },
    logoutText: {
      color: '#ef4444',
      fontSize: 13,
      fontWeight: '800',
    },
  });

export default NavigationDrawer;
