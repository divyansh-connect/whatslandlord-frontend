import { create } from 'zustand';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { apiClient } from '../api/client';
import { setAutoTranslateLanguage, translateText } from '../i18n/autoTranslate';
import { getLanguage } from '../i18n/languages';

// Native popups are not rendered through JSX, so translate their text here
const nativeAlert = Alert.alert.bind(Alert);
Alert.alert = (title, message, buttons, ...rest) =>
  nativeAlert(
    translateText(title),
    translateText(message),
    Array.isArray(buttons) ? buttons.map((b) => ({ ...b, text: translateText(b.text) })) : buttons,
    ...rest
  );

// Safe storage wrapper to prevent native module crashes in Expo Go
let localCache = {};
export const safeStorage = {
  getItem: async (key) => {
    try {
      if (AsyncStorage && typeof AsyncStorage.getItem === 'function') {
        const val = await AsyncStorage.getItem(key);
        if (val !== null) return val;
      }
    } catch (e) {
      console.log('AsyncStorage.getItem fallback:', e.message);
    }
    return localCache[key] || null;
  },
  setItem: async (key, value) => {
    localCache[key] = value;
    try {
      if (AsyncStorage && typeof AsyncStorage.setItem === 'function') {
        await AsyncStorage.setItem(key, value);
      }
    } catch (e) {
      console.log('AsyncStorage.setItem fallback:', e.message);
    }
  },
  removeItem: async (key) => {
    delete localCache[key];
    try {
      if (AsyncStorage && typeof AsyncStorage.removeItem === 'function') {
        await AsyncStorage.removeItem(key);
      }
    } catch (e) {
      console.log('AsyncStorage.removeItem fallback:', e.message);
    }
  }
};

// --- Theme & Language Store ---
export const useThemeStore = create((set, get) => ({
  theme: 'light', // Default is Light Mode (Dark mode OFF)
  language: 'en', // a code from i18n/languages.js
  toggleTheme: async () => {
    set((state) => {
      const newTheme = state.theme === 'light' ? 'dark' : 'light';
      safeStorage.setItem('theme', newTheme);
      return { theme: newTheme };
    });
  },
  setTheme: async (theme) => {
    await safeStorage.setItem('theme', theme);
    set({ theme });
  },
  // Changes the language on this device only
  applyLanguage: async (language) => {
    const next = getLanguage(language).code;
    setAutoTranslateLanguage(next);
    set({ language: next });
    await safeStorage.setItem('language', next);
  },
  // The user picked a language: apply it and save it on their account (shared with the web app)
  setLanguage: async (language) => {
    await get().applyLanguage(language);
    const auth = useAuthStore.getState();
    const userId = auth.user?.id;
    if (!userId) return;
    try {
      await apiClient.put('/auth/language', { language }, auth.logout, auth.refreshAccessToken);
      if (useAuthStore.getState().user?.id === userId) {
        await useAuthStore.getState().updateUser({ language });
      }
    } catch (e) {
      console.log('Could not save language to the account:', e.message);
    }
  },
  loadTheme: async () => {
    const savedTheme = await safeStorage.getItem('theme');
    const savedLang = await safeStorage.getItem('language');
    setAutoTranslateLanguage(savedLang);
    set({
      theme: savedTheme === 'dark' ? 'dark' : 'light', // Defaults to light unless user explicitly saved 'dark'
      language: savedLang === 'hi' ? savedLang : getLanguage(savedLang).code,
    });
  },
}));

// Role Mapper based on Email / RoleName matching project DB user credentials
const getRoleFromEmail = (email = '') => {
  const lower = email.toLowerCase();
  if (lower.includes('companyb') || lower.includes('manager')) return 'Property Manager';
  if (lower.includes('person1b') || lower.includes('tenant')) return 'Tenant';
  if (lower.includes('owner1b') || lower.includes('owner')) return 'Owner';
  if (lower.includes('vendor1b') || lower.includes('vendor') || lower.includes('maintenance')) return 'Maintenance Staff';
  if (lower.includes('admin')) return 'Super Admin';
  if (lower.includes('collection')) return 'Collection Manager';
  return 'Property Manager';
};

// --- Auth Store ---
export const useAuthStore = create((set, get) => ({
  user: null,
  isAuthenticated: false,
  isLoaded: false,
  initializeAuth: async () => {
    const userStr = await safeStorage.getItem('user');
    if (userStr) {
      try {
        const parsed = JSON.parse(userStr);
        if (parsed?.token) apiClient.setAuthToken(parsed.token);
        set({ user: parsed, isAuthenticated: true, isLoaded: true });
        // Automatically refresh fresh permissions in background for Co-Managers
        if (parsed?.role === 'Co-Manager' || parsed?.isPrimary === false) {
          get().fetchPermissions();
        }
      } catch {
        set({ user: null, isAuthenticated: false, isLoaded: true });
      }
    } else {
      set({ user: null, isAuthenticated: false, isLoaded: true });
    }
  },
  fetchPermissions: async () => {
    const state = get();
    if (!state.user?.email || state.user?.isPrimary === true) return;
    try {
      const res = await apiClient.get('/superadmin/company-users', () => state.logout(), () => state.refreshAccessToken()).catch(() => null);
      const list = res?.data || [];
      const myRecord = list.find((u) => u.email?.trim().toLowerCase() === state.user.email.trim().toLowerCase());
      if (myRecord && Array.isArray(myRecord.permissions)) {
        const updatedUser = {
          ...state.user,
          isPrimary: myRecord.isPrimary ?? false,
          permissions: myRecord.permissions,
        };
        await safeStorage.setItem('user', JSON.stringify(updatedUser));
        set({ user: updatedUser });
      }
    } catch (e) {
      console.log('fetchPermissions error:', e.message);
    }
  },
  login: async (email, password) => {
    try {
      const resData = await apiClient.post(
        '/auth/login',
        { email, password: password || 'admin123' },
        () => get().logout(),
        () => get().refreshAccessToken()
      );

      if (resData && resData.data && resData.data.user) {
        const apiUser = resData.data.user;
        const token = resData.data.accessToken;
        const refreshToken = resData.data.refreshToken;

        const loggedInUser = {
          id: apiUser.id,
          firstName: apiUser.firstName || 'User',
          lastName: apiUser.lastName || '',
          name: `${apiUser.firstName || ''} ${apiUser.lastName || ''}`.trim() || 'User',
          email: apiUser.email,
          role: apiUser.roleName,
          isPrimary: apiUser.isPrimary,
          permissions: apiUser.permissions,
          companyId: apiUser.companyId || apiUser.company?.id || null,
          companyName: apiUser.companyName || apiUser.company?.name || 'Divine Properties',
          planName: apiUser.planName || null,
          planType: apiUser.planType || null,
          maxProperties: apiUser.maxProperties ?? 10,
          maxUnits: apiUser.maxUnits ?? 10,
          trialEndsAt: apiUser.trialEndsAt || apiUser.planEndsAt || null,
          planEndsAt: apiUser.planEndsAt || apiUser.trialEndsAt || null,
          graceEndsAt: apiUser.graceEndsAt || null,
          isTrialExpired: Boolean(apiUser.isTrialExpired),
          isInGracePeriod: Boolean(apiUser.isInGracePeriod),
          isAccessBlocked: Boolean(apiUser.isAccessBlocked),
          language: apiUser.language,
          token: token,
          refreshToken: refreshToken,
        };

        if (token) apiClient.setAuthToken(token);
        await safeStorage.setItem('user', JSON.stringify(loggedInUser));
        const savedTheme = await safeStorage.getItem('theme');
        if (savedTheme !== 'dark') {
          useThemeStore.getState().setTheme('light');
        }
        // null = no choice saved yet -> English; undefined = server could not tell -> keep device language
        if (apiUser.language !== undefined) {
          await useThemeStore.getState().applyLanguage(apiUser.language);
        }
        set({ user: loggedInUser, isAuthenticated: true });
        return true;
      }
      return false;
    } catch (e) {
      console.log('Backend login failed:', e.message);
      return false;
    }
  },
  updateUser: async (updatedData) => {
    const current = get().user;
    if (!current) return;
    const nextUser = { ...current, ...updatedData };
    await safeStorage.setItem('user', JSON.stringify(nextUser));
    set({ user: nextUser });
  },
  logout: async () => {
    apiClient.setAuthToken(null);
    await safeStorage.removeItem('user');
    await safeStorage.removeItem('theme'); // Reset theme on logout so next login starts in default light mode
    try {
      await safeStorage.removeItem('cache_manager_dashboard');
      await safeStorage.removeItem('cache_properties_screen');
    } catch (_) {}
    useThemeStore.getState().setTheme('light');
    set({ user: null, isAuthenticated: false });
  },
  refreshAccessToken: async () => {
    try {
      const userStr = await safeStorage.getItem('user');
      if (!userStr) return false;
      const userData = JSON.parse(userStr);
      if (!userData.refreshToken) return false;

      const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://whatsland-backend-production.up.railway.app/api/v1';

      const response = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: userData.refreshToken }),
      });

      if (!response.ok) return false;

      const resData = await response.json();
      const newToken = resData.data.accessToken;

      const updatedUser = { ...userData, token: newToken };
      apiClient.setAuthToken(newToken);
      await safeStorage.setItem('user', JSON.stringify(updatedUser));
      set({ user: updatedUser });
      return true;
    } catch {
      return false;
    }
  },
  syncSessionStatus: async () => {
    const state = get();
    if (!state.user?.token) return;
    try {
      const res = await apiClient.get(
        '/auth/session-status',
        () => get().logout(),
        () => get().refreshAccessToken()
      );
      const statusData = res?.data;
      if (!statusData) return;

      if (statusData.forceLogout) {
        if (statusData.reason) {
          Alert.alert('Subscription Expired', statusData.reason);
        }
        await get().logout();
        return;
      }

      // Follow a change made on another device, unless the user changed language here meanwhile
      const languageChanged =
        statusData.language &&
        statusData.language !== state.user.language &&
        get().user?.language === state.user.language;
      if (languageChanged) {
        await useThemeStore.getState().applyLanguage(statusData.language);
      }

      await get().updateUser({
        ...(languageChanged ? { language: statusData.language } : {}),
        planName: statusData.planName ?? state.user.planName,
        planType: statusData.planType ?? state.user.planType,
        maxProperties: statusData.maxProperties ?? state.user.maxProperties,
        maxUnits: statusData.maxUnits ?? state.user.maxUnits,
        trialEndsAt: statusData.trialEndsAt ?? null,
        planEndsAt: statusData.planEndsAt ?? null,
        graceEndsAt: statusData.graceEndsAt ?? null,
        isTrialExpired: Boolean(statusData.isTrialExpired),
        isInGracePeriod: Boolean(statusData.isInGracePeriod),
        isAccessBlocked: Boolean(statusData.isAccessBlocked),
      });
    } catch {
      // Ignore transient network errors during background sync
    }
  },
}));

// --- Notifications Store ---
export const useNotificationStore = create((set) => ({
  unreadCount: 0,
  setUnreadCount: (count) => set({ unreadCount: typeof count === 'function' ? count : Math.max(0, count) }),
  decrementUnread: () => set((state) => ({ unreadCount: Math.max(0, state.unreadCount - 1) })),
  resetUnread: () => set({ unreadCount: 0 }),
  notifications: [
    { id: 'notif-1', title: 'New Maintenance Request', message: 'AC Not Cooling in Unit 301 (Sunset Villas)', time: '10m ago', read: false, type: 'warning', role: 'Property Manager', targetId: 'sr-1' },
    { id: 'notif-2', title: 'Payment Received', message: 'John Doe paid $1,850 rent for Unit 101', time: '1h ago', read: false, type: 'success', role: 'Property Manager', targetId: 'pay-8001' },
    { id: 'notif-3', title: 'Lease Expiring Soon', message: 'Jane Smith (Unit 102) lease expires in 12 days', time: '1d ago', read: true, type: 'info', role: 'Property Manager', targetId: 'lease-1' },
    { id: 'notif-13', title: 'New Company Registered', message: 'Acme Corp registered on the platform', time: '10m ago', read: false, type: 'success', role: 'Super Admin' },
    { id: 'notif-14', title: 'Subscription Renewed', message: 'Elite Properties renewed their Enterprise Plan', time: '1h ago', read: false, type: 'success', role: 'Super Admin' },
    { id: 'notif-4', title: 'Rent Payment Due', message: 'Your rent of $1,850 for Unit 301 is due in 3 days', time: '2h ago', read: false, type: 'warning', role: 'Tenant', targetId: 'tenant-pay-1' },
    { id: 'notif-5', title: 'Maintenance Update', message: 'AC Maintenance scheduled for tomorrow at 10:00 AM', time: '5h ago', read: false, type: 'info', role: 'Tenant', targetId: 'tenant-sr-1' },
    { id: 'notif-7', title: 'Monthly Distribution Ready', message: 'Owner payout of $4,500 has been sent to your account', time: '3h ago', read: false, type: 'success', role: 'Owner' }
  ],
  addNotification: (n) => set((state) => ({
    unreadCount: state.unreadCount + 1,
    notifications: [
      {
        ...n,
        id: `notif-${Date.now()}`,
        time: 'Just now',
        read: false,
        role: n.role || 'Property Manager',
        targetId: n.targetId,
      },
      ...state.notifications
    ]
  })),
  markAsRead: (id) => set((state) => ({
    unreadCount: Math.max(0, state.unreadCount - 1),
    notifications: state.notifications.map((n) => n.id === id ? { ...n, read: true } : n)
  })),
  markAllAsRead: (role) => set((state) => ({
    unreadCount: 0,
    notifications: state.notifications.map((n) => (role ? n.role === role : true) ? { ...n, read: true } : n)
  })),
  clearAll: (role) => set((state) => ({
    unreadCount: 0,
    notifications: state.notifications.filter((n) => role ? n.role !== role : false)
  })),
}));
