import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { apiClient } from '../api/client';
import { useAuthStore, useThemeStore } from '../store/useStore';
import { useThemeColors } from '../theme';

const escapeHtmlAttr = (val) =>
  String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const getApiOrigin = () => {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL || 'https://whatslandlord-backend-production.up.railway.app/api/v1';
  return apiUrl.replace(/\/api\/v1\/?$/, '');
};

const buildHostedFormHtml = (hostedUrl, token) => `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
    <style>
      html, body {
        margin: 0; padding: 0; width: 100%; height: 100%;
        background: #ffffff; overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      #loader {
        position: fixed; inset: 0; display: flex; flex-direction: column;
        align-items: center; justify-content: center; background: #ffffff; z-index: 10;
      }
      .spinner {
        width: 32px; height: 32px; border: 3px solid #e2e8f0; border-top-color: #2563eb;
        border-radius: 50%; animation: spin 0.8s linear infinite;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
    </style>
  </head>
  <body>
    <div id="loader">
      <div class="spinner"></div>
      <p style="margin-top: 12px; font-size: 13px; font-weight: 600; color: #475569;">Connecting to Authorize.Net...</p>
    </div>
    <iframe id="authFrame" name="authFrame" style="width:100%;height:100%;border:none;" onload="document.getElementById('loader').style.display='none'"></iframe>
    <form id="hostedForm" method="POST" action="${escapeHtmlAttr(hostedUrl)}" target="authFrame" style="display:none;">
      <input type="hidden" name="token" value="${escapeHtmlAttr(token)}" />
    </form>
    <script>
      window.AuthorizeNetIFrame = {
        onReceiveCommunication: function (str) {
          try { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(String(str || '')); } catch (e) {}
        }
      };
      window.addEventListener('message', function (e) {
        if (e && e.data && typeof e.data === 'string') {
          try { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(e.data); } catch (err) {}
        }
      });
      document.getElementById('hostedForm').submit();
    </script>
  </body>
</html>`;

export default function UpgradePlanModal({
  visible,
  onClose,
  onUpgraded,
  mode = 'switch',
  initialPlanName = 'Tier 2',
  initialCycle = 'YEARLY',
  pendingInvoice = null,
  embedded = false,
}) {
  const { user, logout, refreshAccessToken, updateUser } = useAuthStore();
  const { theme } = useThemeStore();
  const isDarkMode = theme === 'dark';
  const colors = useThemeColors();
  const styles = useMemo(() => getStyles(colors, isDarkMode), [colors, isDarkMode]);

  const [step, setStep] = useState('plans'); // 'plans' | 'payment' | 'submitting' | 'success'
  const [viewMode, setViewMode] = useState(mode); // 'renew' | 'switch'
  const [plans, setPlans] = useState([]);
  const [currentActiveProperties, setCurrentActiveProperties] = useState(0);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [billingCycle, setBillingCycle] = useState(initialCycle);
  const [selectedPlanName, setSelectedPlanName] = useState(initialPlanName);
  const [errorMsg, setErrorMsg] = useState('');

  const [hostedToken, setHostedToken] = useState('');
  const [hostedUrl, setHostedUrl] = useState('');
  const [paymentAttemptId, setPaymentAttemptId] = useState('');
  const [checkoutAmount, setCheckoutAmount] = useState(0);
  const [checkoutPlanLabel, setCheckoutPlanLabel] = useState('');
  const [webViewLoading, setWebViewLoading] = useState(false);

  const txHandledRef = useRef(false);

  const curPlanLower = String(user?.planName || '').trim().toLowerCase();
  const isTrialUser =
    !curPlanLower || curPlanLower.includes('trial') || curPlanLower.includes('free') || curPlanLower.includes('starter');

  const pickNonCurrentPlan = (list) => {
    const idx = list.findIndex((p) => String(p.name || '').trim().toLowerCase() === curPlanLower);
    if (idx >= 0 && list.length > 1) {
      return list[idx + 1 < list.length ? idx + 1 : 0];
    }
    return list[0];
  };

  useEffect(() => {
    if (visible) {
      setErrorMsg('');
      txHandledRef.current = false;
      setBillingCycle(initialCycle);
      const effectiveMode = mode === 'renew' && !isTrialUser ? 'renew' : 'switch';
      setViewMode(effectiveMode);
      setSelectedPlanName(initialPlanName);
      if (pendingInvoice) {
        startCheckout(undefined, pendingInvoice.id);
      } else {
        setStep('plans');
        loadPlans(effectiveMode);
      }
    }
  }, [visible, initialPlanName, initialCycle, pendingInvoice, mode]);

  const loadPlans = async (activeViewMode = viewMode) => {
    setLoadingPlans(true);
    try {
      const [res, subRes] = await Promise.all([
        apiClient.get('/auth/plans'),
        apiClient.get('/superadmin/billing', logout, refreshAccessToken).catch(() => null),
      ]);
      const raw = res?.data || res;
      const bData = subRes?.data || subRes;
      if (bData && bData.currentProperties !== undefined) {
        setCurrentActiveProperties(Number(bData.currentProperties || 0));
      }
      const paid = (Array.isArray(raw) ? raw : []).filter(
        (p) => Number(p.price) > 0 && !String(p.name || '').toLowerCase().includes('trial') && !String(p.name || '').toLowerCase().includes('free')
      );
      setPlans(paid);
      if (paid.length > 0) {
        if (activeViewMode === 'renew') {
          const curMatch = paid.find((p) => String(p.name || '').trim().toLowerCase() === curPlanLower);
          if (curMatch) setSelectedPlanName(curMatch.name);
        } else if (!isTrialUser) {
          const curSelected = String(initialPlanName || selectedPlanName || '').trim().toLowerCase();
          if (!paid.some((p) => p.name === selectedPlanName) || curSelected === curPlanLower) {
            const suggested = pickNonCurrentPlan(paid);
            if (suggested) setSelectedPlanName(suggested.name);
          }
        } else if (!paid.some((p) => p.name === selectedPlanName)) {
          setSelectedPlanName(paid[0].name);
        }
      }
    } catch {
      setPlans([]);
    } finally {
      setLoadingPlans(false);
    }
  };

  const startCheckout = async (planOverride, invoiceId) => {
    setErrorMsg('');
    setStep('submitting');
    try {
      const targetPlan = planOverride || activePlanObj?.name || selectedPlanName;
      if (planOverride) setSelectedPlanName(planOverride);
      const res = await apiClient.post(
        '/superadmin/upgrade/accept-hosted-token',
        invoiceId
          ? { invoiceId, platform: 'mobile' }
          : { planName: targetPlan, billingCycle, platform: 'mobile' },
        logout,
        refreshAccessToken
      );
      const data = res?.data || res;
      if (data && data.token) {
        txHandledRef.current = false;
        setHostedToken(data.token);
        setHostedUrl(data.hostedUrl || 'https://accept.authorize.net/payment/payment');
        setPaymentAttemptId(data.paymentAttemptId || '');
        setCheckoutAmount(Number(data.amount || 0));
        setCheckoutPlanLabel(data.planName || targetPlan);
        setWebViewLoading(true);
        setStep('payment');
      } else {
        throw new Error('Failed to start Authorize.Net checkout session.');
      }
    } catch (err) {
      setStep('plans');
      setErrorMsg(err?.message || 'Unable to initiate Authorize.Net payment.');
    }
  };

  const confirmUpgrade = async (transactionId, authCode) => {
    setStep('submitting');
    try {
      const res = await apiClient.post(
        '/superadmin/upgrade/confirm',
        {
          ...(pendingInvoice ? { invoiceId: pendingInvoice.id } : { planName: activePlanObj?.name || selectedPlanName, billingCycle }),
          transactionId,
          authCode,
          paymentAttemptId: paymentAttemptId || undefined,
        },
        logout,
        refreshAccessToken
      );
      const result = res?.data || res;
      if (result?.company) {
        await updateUser({
          planName: result.company.planName,
          planType: result.company.planType,
          trialEndsAt: null,
          planEndsAt: result.company.planEndsAt,
          graceEndsAt: result.company.graceEndsAt,
          isTrialExpired: false,
          isInGracePeriod: false,
          isAccessBlocked: false,
          maxProperties: result.company.maxProperties,
          maxUnits: result.company.maxUnits,
        });
      }
      setStep('success');
      setTimeout(() => {
        onUpgraded?.(result);
        onClose();
      }, 1000);
    } catch (err) {
      setStep('plans');
      setErrorMsg(err?.message || 'Payment verification failed.');
    }
  };

  const logAttempt = async (status, reason, txId) => {
    try {
      await apiClient.post(
        '/superadmin/upgrade/log-attempt',
        {
          paymentAttemptId: paymentAttemptId || undefined,
          status,
          failureReason: reason,
          transactionId: txId,
          planName: selectedPlanName,
          billingCycle,
          amount: checkoutAmount,
        },
        logout,
        refreshAccessToken
      );
    } catch {}
  };

  const handleCancelPayment = () => {
    logAttempt('CANCELLED', 'User cancelled Authorize.Net upgrade checkout in mobile app.');
    if (pendingInvoice) {
      onClose();
    } else {
      setStep('plans');
    }
  };

  const handleWebViewMessage = (event) => {
    const raw = event?.nativeEvent?.data;
    if (typeof raw !== 'string') return;
    const data = raw.startsWith('#') ? raw.substring(1) : raw;

    if (data.includes('action=transactResponse')) {
      if (txHandledRef.current) return;
      txHandledRef.current = true;
      let transactionId = '';
      let authCode = '';
      let responseCode = '';
      try {
        const params = new URLSearchParams(data);
        const respStr = params.get('response');
        if (respStr) {
          const parsed = JSON.parse(respStr);
          transactionId = parsed.transId || parsed.transactionId || '';
          authCode = parsed.authorization || parsed.authCode || '';
          responseCode = String(parsed.responseCode || '');
          if (responseCode && responseCode !== '1') {
            const declineMsg = parsed?.errors?.[0]?.errorText || 'Transaction declined by Authorize.Net.';
            logAttempt('FAILED', declineMsg, transactionId);
            setStep('plans');
            setErrorMsg(declineMsg);
            return;
          }
        }
      } catch {}

      if (transactionId) {
        confirmUpgrade(transactionId, authCode);
      } else {
        logAttempt('FAILED', 'Payment verification failed: Transaction ID missing.');
        setStep('plans');
        setErrorMsg('Transaction ID missing from gateway response.');
      }
      return;
    }

    if (data.includes('action=cancel')) {
      handleCancelPayment();
    }
  };

  const activePlanObj =
    viewMode === 'renew'
      ? plans.find((p) => String(p.name || '').trim().toLowerCase() === curPlanLower) ||
        plans.find((p) => p.name === selectedPlanName) ||
        plans[0]
      : plans.find((p) => p.name === selectedPlanName) || (!isTrialUser ? pickNonCurrentPlan(plans) : plans[0]);
  const isSwitchDisabledCurrent =
    viewMode === 'switch' &&
    !isTrialUser &&
    String(activePlanObj?.name || '').trim().toLowerCase() === curPlanLower;
  const isSelectedTier4 = String(activePlanObj?.name || '').toLowerCase().includes('tier 4');
  const selectedMaxProps = activePlanObj
    ? isSelectedTier4 && (activePlanObj.maxProperties ?? 999999) >= 999999
      ? 200
      : Number(activePlanObj.maxProperties ?? 999999)
    : 999999;
  const selectedExtraProps =
    selectedMaxProps < 999999 && currentActiveProperties > selectedMaxProps
      ? currentActiveProperties - selectedMaxProps
      : 0;
  const baseSelectedDue = activePlanObj
    ? billingCycle === 'YEARLY'
      ? Number(activePlanObj.yearlyPrice ?? activePlanObj.price * 12)
      : Number(activePlanObj.price)
    : 0;
  const selectedDue = billingCycle === 'MONTHLY' ? baseSelectedDue + selectedExtraProps : baseSelectedDue;

  const content = (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />

        <View style={styles.header}>
          {step === 'payment' ? (
            <TouchableOpacity onPress={handleCancelPayment} style={styles.iconBtn} activeOpacity={0.75}>
              <Ionicons name="arrow-back" size={19} color={colors.textPrimary} />
            </TouchableOpacity>
          ) : null}

          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
              {step === 'payment'
                ? 'Authorize.Net Payment'
                : viewMode === 'renew'
                ? `Renew ${activePlanObj?.name || user?.planName || 'Plan'}`
                : 'Choose a Plan'}
            </Text>
            <Text style={styles.headerSub} numberOfLines={1} allowFontScaling={false}>
              {step === 'payment'
                ? `${checkoutPlanLabel} • $${checkoutAmount.toFixed(2)}`
                : viewMode === 'renew'
                ? 'Extends your current plan by 1 full cycle — no days lost'
                : `Current plan: ${user?.planName || 'Free Trial'} • Switch tier anytime`}
            </Text>
          </View>

          <TouchableOpacity onPress={onClose} style={styles.iconBtn} activeOpacity={0.75}>
            <Ionicons name="close" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {errorMsg ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={16} color="#ef4444" />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {step === 'plans' && (
          <View style={{ flex: 1 }}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
              <View style={styles.cycleToggleRow}>
                <TouchableOpacity
                  style={[styles.cycleBtn, billingCycle === 'MONTHLY' && styles.cycleBtnActive]}
                  onPress={() => setBillingCycle('MONTHLY')}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.cycleBtnText, billingCycle === 'MONTHLY' && styles.cycleBtnTextActive]} allowFontScaling={false}>
                    Monthly
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.cycleBtn, billingCycle === 'YEARLY' && styles.cycleBtnActive]}
                  onPress={() => setBillingCycle('YEARLY')}
                  activeOpacity={0.85}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={[styles.cycleBtnText, billingCycle === 'YEARLY' && styles.cycleBtnTextActive]} allowFontScaling={false}>
                      Yearly
                    </Text>
                    <View style={styles.saveBadge}>
                      <Text style={styles.saveBadgeText} allowFontScaling={false}>Save 40%</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              </View>

              {loadingPlans ? (
                <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 40 }} />
              ) : viewMode === 'renew' && activePlanObj ? (
                (() => {
                  const p = activePlanObj;
                  const isYearly = billingCycle === 'YEARLY';
                  const perMo = isYearly
                    ? Math.round((Number(p.yearlyPrice ?? p.price * 12) / 12) * 100) / 100
                    : Number(p.price);
                  const totalDue = isYearly ? Number(p.yearlyPrice ?? p.price * 12) : Number(p.price);
                  const isTier4 = String(p.name || '').toLowerCase().includes('tier 4');
                  const propCap = isTier4 && (p.maxProperties ?? 999999) >= 999999 ? 200 : p.maxProperties ?? 10;
                  const unitCap = isTier4 && ((p.maxUnits ?? 200) === 100 || (p.maxUnits ?? 200) >= 999999) ? 200 : p.maxUnits ?? 10;
                  const propText = propCap >= 999999 ? 'Unlimited Properties' : `Up to ${propCap} Properties`;
                  const unitText = `Up to ${unitCap} Units`;

                  return (
                    <View style={{ gap: 12 }}>
                      <View style={[styles.planCard, styles.planCardSelected]}>
                        <View style={styles.cardTopRow}>
                          <View style={styles.cardTitleGroup}>
                            <Ionicons name="checkmark-circle" size={22} color="#2563eb" />
                            <Text style={styles.planName} allowFontScaling={false}>{p.name}</Text>
                            <View style={styles.currentBadge}>
                              <Text style={styles.currentBadgeText} allowFontScaling={false}>Current</Text>
                            </View>
                          </View>

                          <View style={{ alignItems: 'flex-end' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                              <Text style={[styles.planPrice, { color: isDarkMode ? '#60a5fa' : '#1d4ed8' }]} allowFontScaling={false}>
                                ${perMo}
                              </Text>
                              <Text style={styles.planPerMo} allowFontScaling={false}>/mo</Text>
                            </View>
                            {isYearly && (
                              <Text style={styles.planYearlySub} allowFontScaling={false}>
                                ${totalDue} billed yearly
                              </Text>
                            )}
                          </View>
                        </View>

                        <View style={styles.cardMetaRow}>
                          <Ionicons name="checkmark" size={14} color="#10b981" />
                          <Text style={styles.limitText} numberOfLines={2} allowFontScaling={false}>
                            {propText}  •  {unitText}
                          </Text>
                        </View>
                        {isTier4 && (
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb', marginTop: 4 }} allowFontScaling={false}>
                            📧 Above 200? Email sales@whatslandlord.com
                          </Text>
                        )}
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: isDarkMode ? '#334155' : '#cbd5e1', backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc', gap: 10 }}>
                        <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: colors.textSecondary }} allowFontScaling={false}>
                          Want to upgrade or downgrade to another tier?
                        </Text>
                        <TouchableOpacity
                          onPress={() => {
                            const nextPlan = pickNonCurrentPlan(plans);
                            if (nextPlan) setSelectedPlanName(nextPlan.name);
                            setViewMode('switch');
                          }}
                          style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#2563eb', backgroundColor: isDarkMode ? '#0f172a' : '#fff' }}
                          activeOpacity={0.8}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#2563eb' }} allowFontScaling={false}>
                            Switch Plan
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })()
              ) : (
                plans.map((p) => {
                  const isCurrentPlan = !isTrialUser && String(p.name || '').trim().toLowerCase() === curPlanLower;
                  const isSelected = !isCurrentPlan && selectedPlanName === p.name;
                  const isTier1 = String(p.name || '').toLowerCase().includes('tier 1');
                  const isYearly = billingCycle === 'YEARLY';
                  const perMo = isYearly
                    ? Math.round((Number(p.yearlyPrice ?? p.price * 12) / 12) * 100) / 100
                    : Number(p.price);
                  const totalDue = isYearly ? Number(p.yearlyPrice ?? p.price * 12) : Number(p.price);
                  const isTier4 = String(p.name || '').toLowerCase().includes('tier 4');
                  const propCap = isTier4 && (p.maxProperties ?? 999999) >= 999999 ? 200 : p.maxProperties ?? 10;
                  const unitCap = isTier4 && ((p.maxUnits ?? 200) === 100 || (p.maxUnits ?? 200) >= 999999) ? 200 : p.maxUnits ?? 10;
                  const propText = propCap >= 999999 ? 'Unlimited Properties' : `Up to ${propCap} Properties`;
                  const unitText = `Up to ${unitCap} Units`;
                  const planExtraProps =
                    propCap < 999999 && currentActiveProperties > propCap
                      ? currentActiveProperties - propCap
                      : 0;

                  return (
                    <TouchableOpacity
                      key={p.id || p.name}
                      activeOpacity={isCurrentPlan ? 1 : 0.9}
                      disabled={isCurrentPlan}
                      onPress={() => {
                        if (!isCurrentPlan) setSelectedPlanName(p.name);
                      }}
                      style={[
                        styles.planCard,
                        isSelected && styles.planCardSelected,
                        isCurrentPlan && { opacity: 0.52 },
                      ]}
                    >
                      <View style={styles.cardTopRow}>
                        <View style={styles.cardTitleGroup}>
                          <Ionicons
                            name={isCurrentPlan ? 'lock-closed' : isSelected ? 'checkmark-circle' : 'ellipse-outline'}
                            size={20}
                            color={isCurrentPlan ? '#94a3b8' : isSelected ? '#2563eb' : isDarkMode ? '#475569' : '#cbd5e1'}
                          />
                          <Text style={styles.planName} allowFontScaling={false}>{p.name}</Text>
                          {isCurrentPlan ? (
                            <View style={styles.currentBadge}>
                              <Text style={styles.currentBadgeText} allowFontScaling={false}>Current Plan</Text>
                            </View>
                          ) : isTier1 ? (
                            <View style={styles.popularBadge}>
                              <Text style={styles.popularBadgeText} allowFontScaling={false}>Popular</Text>
                            </View>
                          ) : null}
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                            <Text style={[styles.planPrice, isSelected && { color: isDarkMode ? '#60a5fa' : '#1d4ed8' }]} allowFontScaling={false}>
                              ${perMo}
                            </Text>
                            <Text style={styles.planPerMo} allowFontScaling={false}>/mo</Text>
                          </View>
                          {isYearly && (
                            <Text style={styles.planYearlySub} allowFontScaling={false}>
                              ${totalDue} billed yearly
                            </Text>
                          )}
                        </View>
                      </View>

                      <View style={styles.cardMetaRow}>
                        <Ionicons name="checkmark" size={14} color="#10b981" />
                        <Text style={styles.limitText} numberOfLines={2} allowFontScaling={false}>
                          {propText}  •  {unitText}
                        </Text>
                      </View>
                      {isTier4 && (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#2563eb', marginTop: 4 }} allowFontScaling={false}>
                          📧 Above 200? Email sales@whatslandlord.com
                        </Text>
                      )}
                      {!isCurrentPlan && planExtraProps > 0 && (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#d97706', marginTop: 4 }} allowFontScaling={false}>
                          +${planExtraProps}/mo ({planExtraProps} extra props × $1)
                        </Text>
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
              {selectedExtraProps > 0 && (
                <View style={{ backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#f59e0b', borderRadius: 12, padding: 12, marginTop: 6 }}>
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#92400e', lineHeight: 16 }} allowFontScaling={false}>
                    Downgrade Notice: You have {currentActiveProperties} active properties (tier limit: {selectedMaxProps}). Keeping {selectedExtraProps} extra {selectedExtraProps === 1 ? 'property' : 'properties'} adds ${selectedExtraProps}/mo ($1/property){billingCycle === 'YEARLY' ? ' billed monthly.' : ' in today’s checkout.'}
                  </Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.footerBar}>
              <TouchableOpacity
                style={[styles.payBtn, (!activePlanObj || isSwitchDisabledCurrent) && { opacity: 0.5 }]}
                disabled={!activePlanObj || isSwitchDisabledCurrent}
                onPress={() => startCheckout(activePlanObj?.name)}
                activeOpacity={0.88}
              >
                <Text style={styles.payBtnText} allowFontScaling={false}>
                  {viewMode === 'renew' ? `Renew & Pay $${selectedDue}` : `Proceed to Pay $${selectedDue}`}
                </Text>
                <Ionicons name="arrow-forward" size={17} color="#fff" />
              </TouchableOpacity>
              <View style={styles.securityNote}>
                <Ionicons name="lock-closed" size={12} color="#10b981" />
                <Text style={styles.securityText} allowFontScaling={false}>
                  Secured by Authorize.Net Accept Hosted
                </Text>
              </View>
            </View>
          </View>
        )}

        {step === 'payment' && !!hostedToken && (
          <View style={{ flex: 1 }}>
            {webViewLoading && (
              <View style={styles.wvOverlay}>
                <ActivityIndicator size="large" color="#2563eb" />
              </View>
            )}
            <WebView
              source={{ html: buildHostedFormHtml(hostedUrl, hostedToken), baseUrl: getApiOrigin() }}
              onMessage={handleWebViewMessage}
              onLoadEnd={() => setWebViewLoading(false)}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              style={{ flex: 1 }}
            />
          </View>
        )}

        {step === 'submitting' && (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#2563eb" />
            <Text style={styles.statusText} allowFontScaling={false}>Processing Authorize.Net upgrade...</Text>
          </View>
        )}

        {step === 'success' && (
          <View style={styles.centerBox}>
            <Ionicons name="checkmark-circle" size={64} color="#10b981" />
            <Text style={styles.successTitle} allowFontScaling={false}>Plan Upgraded!</Text>
            <Text style={styles.statusText} allowFontScaling={false}>Your new limits are now active.</Text>
          </View>
        )}
      </SafeAreaView>
  );

  if (embedded) {
    return visible ? content : null;
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      {content}
    </Modal>
  );
}

const getStyles = (colors, isDarkMode) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDarkMode ? '#0b1120' : '#f5f7fb',
      paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 14,
      paddingBottom: 10,
      gap: 10,
    },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: isDarkMode ? 'rgba(255,255,255,0.08)' : '#e9eef6',
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerTitle: { fontSize: 22, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.3 },
    headerSub: { fontSize: 12.5, fontWeight: '500', color: colors.textSecondary, marginTop: 3 },
    scrollContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 28, gap: 12 },
    cycleToggleRow: {
      flexDirection: 'row',
      backgroundColor: isDarkMode ? '#182235' : '#e7edf5',
      borderRadius: 999,
      padding: 4,
      marginBottom: 4,
    },
    cycleBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 999,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cycleBtnActive: {
      backgroundColor: isDarkMode ? '#2563eb' : '#ffffff',
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDarkMode ? 0.25 : 0.07,
      shadowRadius: 6,
      elevation: 2,
    },
    cycleBtnText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
    cycleBtnTextActive: { color: isDarkMode ? '#ffffff' : '#0f172a', fontWeight: '800' },
    saveBadge: { backgroundColor: '#10b981', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
    saveBadgeText: { fontSize: 10, fontWeight: '800', color: '#fff' },
    planCard: {
      backgroundColor: isDarkMode ? '#151f32' : '#ffffff',
      borderRadius: 20,
      paddingHorizontal: 18,
      paddingVertical: 16,
      borderWidth: 2,
      borderColor: isDarkMode ? 'rgba(255,255,255,0.04)' : 'transparent',
      shadowColor: '#0f172a',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDarkMode ? 0.2 : 0.045,
      shadowRadius: 12,
      elevation: 2,
      gap: 10,
    },
    planCardSelected: {
      borderColor: '#2563eb',
      backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.16)' : '#f2f7ff',
      shadowColor: '#2563eb',
      shadowOpacity: isDarkMode ? 0.25 : 0.1,
    },
    cardTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    cardTitleGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    planName: { fontSize: 17, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.2 },
    currentBadge: {
      backgroundColor: 'rgba(16, 185, 129, 0.14)',
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    currentBadgeText: { fontSize: 10, fontWeight: '800', color: '#10b981' },
    popularBadge: {
      backgroundColor: isDarkMode ? 'rgba(96, 165, 250, 0.16)' : '#dbeafe',
      borderRadius: 999,
      paddingHorizontal: 8,
      paddingVertical: 3,
    },
    popularBadgeText: { fontSize: 10, fontWeight: '800', color: isDarkMode ? '#93c5fd' : '#2563eb' },
    planPrice: { fontSize: 20, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.3 },
    planPerMo: { fontSize: 12.5, fontWeight: '600', color: colors.textSecondary, marginLeft: 1 },
    planYearlySub: { fontSize: 11, fontWeight: '600', color: colors.textMuted, marginTop: 1 },
    cardMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingLeft: 32,
    },
    limitText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary, flex: 1 },
    footerBar: {
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: Platform.OS === 'ios' ? 12 : 18,
      backgroundColor: isDarkMode ? '#0b1120' : '#f5f7fb',
      gap: 10,
    },
    payBtn: {
      backgroundColor: '#2563eb',
      borderRadius: 16,
      paddingVertical: 15,
      paddingHorizontal: 20,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 8,
      shadowColor: '#2563eb',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 4,
    },
    payBtnText: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
    securityNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    securityText: { fontSize: 11.5, fontWeight: '500', color: colors.textMuted },
    errorBox: {
      marginHorizontal: 20,
      marginTop: 6,
      padding: 12,
      backgroundColor: isDarkMode ? 'rgba(239, 68, 68, 0.14)' : '#fef2f2',
      borderRadius: 14,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    errorText: { color: isDarkMode ? '#fca5a5' : '#dc2626', fontSize: 12, fontWeight: '600', flex: 1 },
    centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
    successTitle: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
    statusText: { fontSize: 13, fontWeight: '500', color: colors.textSecondary },
    wvOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 5,
    },
  });

