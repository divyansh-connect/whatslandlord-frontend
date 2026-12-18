import {CompanyCommunicationsFields} from './CompanyCommunicationsFields';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { apiClient } from '../api/client';

const STANDARD_CARD_FEATURES = [
  'PROPERTY MANAGEMENT',
  'TENANT MANAGEMENT',
  'RENT & PAYMENTS',
  'MAINTENANCE MANAGEMENT',
  'VENDOR MANAGEMENT',
  'COMMUNICATION',
  'PAYMENTS MADE EASY',
];

const DEFAULT_PLANS = [
  {
    name: 'Free Trial',
    price: 0,
    yearlyPrice: 0,
    overagePricePerUnit: 0,
    maxProperties: 10,
    maxUnits: 10,
    badge: 'FREE TRIAL',
    popular: false,
    features: STANDARD_CARD_FEATURES,
  },
  {
    name: 'Tier 1',
    price: 15,
    yearlyPrice: 120,
    overagePricePerUnit: 0,
    maxProperties: 10,
    maxUnits: 10,
    badge: 'MOST POPULAR',
    popular: true,
    features: STANDARD_CARD_FEATURES,
  },
  {
    name: 'Tier 2',
    price: 25,
    yearlyPrice: 180,
    overagePricePerUnit: 0,
    maxProperties: 50,
    maxUnits: 50,
    badge: 'GROWING PORTFOLIOS',
    popular: false,
    features: STANDARD_CARD_FEATURES,
  },
  {
    name: 'Tier 3',
    price: 50,
    yearlyPrice: 360,
    overagePricePerUnit: 0,
    maxProperties: 100,
    maxUnits: 100,
    badge: 'LARGE PORTFOLIOS',
    popular: false,
    features: STANDARD_CARD_FEATURES,
  },
  {
    name: 'Tier 4',
    price: 75,
    yearlyPrice: 600,
    overagePricePerUnit: 0.5,
    maxProperties: 999999,
    maxUnits: 100,
    badge: 'ENTERPRISE SCALE',
    popular: false,
    features: STANDARD_CARD_FEATURES,
  },
];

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
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #ffffff;
        overflow: hidden;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      #loader {
        position: fixed;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        background: #ffffff;
        z-index: 10;
      }
      .spinner {
        width: 32px;
        height: 32px;
        border: 3px solid #e2e8f0;
        border-top-color: #0066ff;
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
        margin-bottom: 12px;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
      p { font-size: 13px; color: #475569; font-weight: 600; margin: 0; text-align: center; }
      iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
      }
    </style>
  </head>
  <body>
    <div id="loader">
      <div class="spinner"></div>
      <p>Connecting to Authorize.Net Secure Payment...</p>
    </div>
    <iframe id="authMobileFrame" name="auth_mobile_iframe" title="Authorize.Net Payment"></iframe>
    <form id="authNetHostedForm" method="POST" action="${escapeHtmlAttr(hostedUrl)}" target="auth_mobile_iframe" style="display:none;">
      <input type="hidden" name="token" value="${escapeHtmlAttr(token)}" />
    </form>
    <script>
      window.AuthorizeNetIFrame = {
        onReceiveCommunication: function (str) {
          if (window.ReactNativeWebView && str) {
            window.ReactNativeWebView.postMessage(String(str));
          }
        }
      };
      window.addEventListener('message', function (event) {
        if (typeof event.data === 'string' && (event.data.indexOf('action=') !== -1 || event.data.indexOf('response=') !== -1)) {
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(event.data);
          }
        }
      });
      var frame = document.getElementById('authMobileFrame');
      frame.addEventListener('load', function () {
        var l = document.getElementById('loader');
        if (l) l.style.display = 'none';
      });
      setTimeout(function () {
        document.getElementById('authNetHostedForm').submit();
        setTimeout(function () {
          var l = document.getElementById('loader');
          if (l) l.style.display = 'none';
        }, 2500);
      }, 100);
    </script>
  </body>
</html>`;

const INJECTED_BRIDGE_JS = `
  (function () {
    try {
      if (window.location && window.location.href && window.location.href.indexOf('iframeCommunicator.html') !== -1) {
        var forwardHash = function () {
          var h = window.location.hash ? window.location.hash.substring(1) : '';
          if (h && window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(h);
          }
        };
        forwardHash();
        window.addEventListener('hashchange', forwardHash, false);
      }
      if (!window.AuthorizeNetIFrame) {
        window.AuthorizeNetIFrame = {
          onReceiveCommunication: function (str) {
            if (window.ReactNativeWebView && str) {
              window.ReactNativeWebView.postMessage(String(str));
            }
          }
        };
      }
      if (!window.__wlBridgeInstalled) {
        window.__wlBridgeInstalled = true;
        window.addEventListener('message', function (event) {
          if (typeof event.data === 'string' && (event.data.indexOf('action=') !== -1 || event.data.indexOf('response=') !== -1)) {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(event.data);
            }
          }
        });
      }
    } catch (e) {}
  })();
  true;
`;

const parseQueryParam = (queryStr, key) => {
  if (!queryStr) return '';
  const cleaned = queryStr.replace(/^[?#]/, '');
  const parts = cleaned.split('&');
  for (let i = 0; i < parts.length; i++) {
    const idx = parts[i].indexOf('=');
    if (idx === -1) continue;
    const k = decodeURIComponent(parts[i].slice(0, idx));
    if (k === key) {
      return decodeURIComponent(parts[i].slice(idx + 1).replace(/\+/g, ' '));
    }
  }
  return '';
};

export const CompanySignupModal = ({ visible, onClose, onRegistered }) => {
  const [step, setStep] = useState('plans'); // 'plans' | 'form' | 'payment' | 'submitting' | 'success'
  const [billingCycle, setBillingCycle] = useState('YEARLY');
  const [plans, setPlans] = useState(DEFAULT_PLANS);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState(null);

  // Registration form fields (matching Web LandingPage)
  const [companyName, setCompanyName] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');

  // Authorize.Net Hosted Payment state
  const [hostedToken, setHostedToken] = useState('');
  const [hostedUrl, setHostedUrl] = useState('');
  const [hostedEnv, setHostedEnv] = useState('sandbox');
  const [paymentAttemptId, setPaymentAttemptId] = useState('');
  const [webViewLoading, setWebViewLoading] = useState(true);
  const txHandledRef = useRef(false);

  // Input refs for smooth keyboard "Next" navigation
  const fullNameRef = useRef(null);
  const emailRef = useRef(null);
  const phoneRef = useRef(null);
  const addressRef = useRef(null);
  const passwordRef = useRef(null);
  const formScrollRef = useRef(null);

  useEffect(() => {
    if (visible) {
      setStep('plans');
      setFormError('');
      txHandledRef.current = false;
      fetchPublicPlans();
    }
  }, [visible]);

  const fetchPublicPlans = async () => {
    setLoadingPlans(true);
    try {
      const res = await apiClient.get('/auth/plans');
      const raw = res?.data || res;
      if (Array.isArray(raw) && raw.length > 0) {
        const mapped = raw.map((p) => {
          const lower = (p.name || '').toLowerCase();
          const isTrial = Number(p.price) === 0 || lower.includes('trial') || lower.includes('free');
          const isTier1 = lower.includes('tier 1');
          const isTier2 = lower.includes('tier 2');
          const isTier3 = lower.includes('tier 3');
          const isTier4 = lower.includes('tier 4') || Number(p.overagePricePerUnit || 0) > 0;
          const monthlyPrice = Number(p.price) || 0;
          const yearlyTotal = Number(p.yearlyPrice ?? (monthlyPrice > 0 ? monthlyPrice * 12 : 0));
          const feats =
            typeof p.features === 'string' && p.features.trim()
              ? p.features.split(',').map((f) => f.trim()).filter(Boolean).slice(0, 7)
              : STANDARD_CARD_FEATURES;
          return {
            name: p.name,
            isTrial,
            isTier4,
            price: monthlyPrice,
            yearlyPrice: yearlyTotal,
            overagePricePerUnit: Number(p.overagePricePerUnit ?? (isTier4 ? 0.5 : 0)),
            maxProperties: p.maxProperties ?? 10,
            maxUnits: p.maxUnits ?? 10,
            badge: isTrial ? 'FREE TRIAL' : isTier1 ? 'MOST POPULAR' : isTier2 ? 'GROWING PORTFOLIOS' : isTier3 ? 'LARGE PORTFOLIOS' : isTier4 ? 'ENTERPRISE SCALE' : 'PLAN',
            popular: isTier1,
            features: feats,
          };
        });
        setPlans(mapped);
      } else {
        setPlans(DEFAULT_PLANS);
      }
    } catch {
      setPlans(DEFAULT_PLANS);
    } finally {
      setLoadingPlans(false);
    }
  };

  const resetForm = () => {
    setCompanyName('');
    setFullName('');
    setEmail('');
    setPhone('');
    setAddress('');
    setPassword('');
    setFormError('');
    setHostedToken('');
    setHostedUrl('');
    setPaymentAttemptId('');
    txHandledRef.current = false;
  };

  const handleCloseAll = () => {
    resetForm();
    onClose();
  };

  const handleSelectPlan = (plan) => {
    const isTrial = plan.isTrial || plan.price === 0 || (plan.name || '').toLowerCase().includes('trial');
    const chargePrice = isTrial ? 0 : billingCycle === 'YEARLY' ? Number(plan.yearlyPrice ?? plan.price * 12) : Number(plan.price);
    setSelectedPlan({
      ...plan,
      price: chargePrice,
      billingCycle: isTrial ? 'FREE_TRIAL' : billingCycle,
    });
    setFormError('');
    setStep('form');
  };

  const logPaymentAttempt = async (payload) => {
    try {
      await apiClient.post('/auth/payment-attempt', payload);
    } catch {
      // Do not block UI feedback if logging fails
    }
  };

  const handleFormSubmit = async () => {
    setFormError('');
    if (!companyName.trim() || !fullName.trim() || !email.trim() || !phone.trim() || !address.trim() || !password) {
      setFormError('Please fill in all required fields including phone number and address.');
      return;
    }
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }

    const lowerPlan = (selectedPlan?.name || '').toLowerCase();
    const isFreeTrial = selectedPlan?.price === 0 || lowerPlan.includes('trial') || lowerPlan.includes('free');

    setStep('submitting');
    try {
      if (isFreeTrial) {
        await apiClient.post('/auth/register', {
          name: companyName.trim(),
          contactName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          password,
          planName: selectedPlan?.name || 'Free Trial',
          billingCycle: 'FREE_TRIAL',
          price: 0,
        });
        setStep('success');
        return;
      }

      const hostedRes = await apiClient.post('/auth/create-hosted-payment', {
        amount: selectedPlan?.price || 15,
        planName: selectedPlan?.name || 'Tier 1',
        billingCycle: selectedPlan?.billingCycle || billingCycle,
        description: `SaaS Plan Subscription (${selectedPlan?.name || 'Tier 1'} - ${selectedPlan?.billingCycle || billingCycle}) for ${companyName.trim()}`,
        email: email.trim(),
        companyName: companyName.trim(),
        contactName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        platform: 'mobile',
      });

      const hostedData = hostedRes?.data || hostedRes;
      if (hostedData && hostedData.token) {
        txHandledRef.current = false;
        setHostedToken(hostedData.token);
        setHostedUrl(hostedData.hostedUrl || 'https://accept.authorize.net/payment/payment');
        setHostedEnv(hostedData.environment || 'sandbox');
        setPaymentAttemptId(hostedData.paymentAttemptId || '');
        setWebViewLoading(true);
        setStep('payment');
      } else {
        throw new Error('Failed to obtain Authorize.Net hosted payment token.');
      }
    } catch (err) {
      setStep('form');
      setFormError(err?.message || 'Unable to start registration. Please try again.');
    }
  };

  const completePaidRegistration = async (transactionId, authCode) => {
    setStep('submitting');
    try {
      await apiClient.post('/auth/register', {
        name: companyName.trim(),
        contactName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        password,
        planName: selectedPlan?.name || 'Tier 1',
        billingCycle: selectedPlan?.billingCycle || billingCycle,
        price: selectedPlan?.price || 15,
        transactionId,
        authCode,
        paymentAttemptId: paymentAttemptId || undefined,
      });
      setStep('success');
    } catch (err) {
      setStep('form');
      setFormError(err?.message || 'Payment verification or account registration failed.');
    }
  };

  const handleCancelPayment = () => {
    setStep('form');
    logPaymentAttempt({
      paymentAttemptId: paymentAttemptId || undefined,
      status: 'CANCELLED',
      failureReason: 'User cancelled Authorize.Net checkout in mobile app.',
      email: email.trim(),
      companyName: companyName.trim(),
      contactName: fullName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      planName: selectedPlan?.name || 'Tier 1',
      billingCycle: selectedPlan?.billingCycle || billingCycle,
    });
  };

  const handleWebViewMessage = (event) => {
    const raw = event?.nativeEvent?.data;
    if (typeof raw !== 'string') return;
    const data = raw.startsWith('#') ? raw.substring(1) : raw;

    if (data.includes('action=transactResponse')) {
      if (txHandledRef.current) return;
      txHandledRef.current = true;

      let transactionId = '';
      let responseCode = '';
      let authCode;
      let gatewayMessage = '';

      const responseStr = parseQueryParam(data, 'response');
      if (responseStr) {
        try {
          const parsed = JSON.parse(responseStr);
          transactionId = parsed.transId ? String(parsed.transId).trim() : '';
          responseCode = parsed.responseCode !== undefined ? String(parsed.responseCode) : '';
          authCode = parsed.authorizationCode || parsed.authorization || undefined;
          gatewayMessage =
            parsed.errors?.[0]?.errorText ||
            parsed.responseReasonDescription ||
            parsed.message ||
            '';
        } catch {
          // Ignore malformed JSON
        }
      }

      const isApproved = responseCode === '1' && Boolean(transactionId) && transactionId !== '0';
      if (isApproved) {
        completePaidRegistration(transactionId, authCode);
      } else {
        const errMsg =
          gatewayMessage ||
          (transactionId === '0'
            ? 'Gateway is in Test Mode and did not generate a verifiable transaction ID (transId: 0).'
            : 'Transaction was declined or could not be verified.');
        setFormError(errMsg);
        setStep('form');
        logPaymentAttempt({
          paymentAttemptId: paymentAttemptId || undefined,
          status: 'FAILED',
          failureReason: errMsg,
          transactionId: transactionId && transactionId !== '0' ? transactionId : undefined,
          email: email.trim(),
          companyName: companyName.trim(),
          contactName: fullName.trim(),
          phone: phone.trim(),
          address: address.trim(),
          planName: selectedPlan?.name || 'Monthly Plan',
        });
      }
    } else if (data.includes('action=successfulSave')) {
      if (txHandledRef.current) return;
      txHandledRef.current = true;
      const msg = 'Payment confirmation did not include a valid transaction ID.';
      setFormError(msg);
      setStep('form');
      logPaymentAttempt({
        paymentAttemptId: paymentAttemptId || undefined,
        status: 'FAILED',
        failureReason: msg,
        email: email.trim(),
        companyName: companyName.trim(),
        contactName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        planName: selectedPlan?.name || 'Monthly Plan',
      });
    } else if (data.includes('action=cancel')) {
      if (txHandledRef.current) return;
      txHandledRef.current = true;
      handleCancelPayment();
    }
  };

  const isYearlyPlan =
    (selectedPlan?.name || '').toLowerCase().includes('year') ||
    (selectedPlan?.name || '').toLowerCase().includes('annual') ||
    selectedPlan?.price === 120;

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={handleCloseAll}>
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" backgroundColor="#f8fbff" />
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? (step === 'payment' ? undefined : 'padding') : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
        >
          {/* Top Header */}
          <View style={styles.headerBar}>
            {step === 'form' ? (
              <TouchableOpacity onPress={() => setStep('plans')} style={styles.iconBtn} hitSlop={10}>
                <Ionicons name="arrow-back" size={22} color="#0f172a" />
              </TouchableOpacity>
            ) : step === 'payment' ? (
              <TouchableOpacity onPress={handleCancelPayment} style={styles.iconBtn} hitSlop={10}>
                <Ionicons name="arrow-back" size={22} color="#0f172a" />
              </TouchableOpacity>
            ) : (
              <View style={{ width: 38 }} />
            )}

            <View style={{ alignItems: 'center', flex: 1 }}>
              <Text style={styles.headerTitle} allowFontScaling={false}>
                {step === 'plans'
                  ? 'Subscription Pricing Plans'
                  : step === 'payment'
                  ? 'Authorize.Net Payment'
                  : step === 'success'
                  ? 'Account Ready'
                  : 'Create Your Account'}
              </Text>
              <Text style={styles.headerSub} allowFontScaling={false}>
                {step === 'plans'
                  ? 'Start with a 14-day Free Trial or choose your portfolio tier'
                  : step === 'payment'
                  ? `${selectedPlan?.name || ''} • $${selectedPlan?.price || 15}${selectedPlan?.billingCycle === 'YEARLY' ? '/yr' : '/mo'}`
                  : 'Register your property management company'}
              </Text>
            </View>

            <TouchableOpacity onPress={handleCloseAll} style={styles.iconBtn} hitSlop={10}>
              <Ionicons name="close" size={22} color="#0f172a" />
            </TouchableOpacity>
          </View>

          {/* STEP 1: PLANS LIST */}
          {step === 'plans' && (
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={styles.plansScrollContent}
              showsVerticalScrollIndicator={false}
            >
              {loadingPlans ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="large" color="#0066ff" />
                  <Text style={styles.loadingText}>Loading subscription plans...</Text>
                </View>
              ) : (
                <>
                  <View style={styles.cycleToggleRow}>
                    <TouchableOpacity
                      style={[styles.cycleBtn, billingCycle === 'MONTHLY' && styles.cycleBtnActive]}
                      onPress={() => setBillingCycle('MONTHLY')}
                    >
                      <Text style={[styles.cycleBtnText, billingCycle === 'MONTHLY' && styles.cycleBtnTextActive]} allowFontScaling={false}>
                        Monthly
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.cycleBtn, billingCycle === 'YEARLY' && styles.cycleBtnActive]}
                      onPress={() => setBillingCycle('YEARLY')}
                    >
                      <Text style={[styles.cycleBtnText, billingCycle === 'YEARLY' && styles.cycleBtnTextActive]} allowFontScaling={false}>
                        Yearly (Save up to 40%)
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {plans.map((plan) => {
                    const isTrial = plan.isTrial || plan.price === 0 || (plan.name || '').toLowerCase().includes('trial');
                    const isYearlyView = !isTrial && billingCycle === 'YEARLY';
                    const yearlyTotal = Number(plan.yearlyPrice ?? (plan.price > 0 ? plan.price * 12 : 0));
                    const shownPrice = isTrial ? 0 : isYearlyView ? Math.round((yearlyTotal / 12) * 100) / 100 : Number(plan.price);
                    const isTier4 = plan.isTier4 || (plan.name || '').toLowerCase().includes('tier 4') || Number(plan.overagePricePerUnit || 0) > 0;
                    const propText = (plan.maxProperties ?? 10) >= 999999 ? 'Unlimited Properties' : `Up to ${plan.maxProperties ?? 10} Properties`;
                    const unitText = isTier4
                      ? `${plan.maxUnits ?? 100} Units Included (+$${Number(plan.overagePricePerUnit || 0.5).toFixed(2)}/mo extra unit)`
                      : `Up to ${plan.maxUnits ?? 10} Units`;
                    const ctaText = isTrial ? 'START FREE TRIAL' : `SELECT ${plan.name.toUpperCase()}`;

                    return (
                      <View
                        key={plan.name}
                        style={[styles.planCard, plan.popular && styles.planCardPopular]}
                      >
                        <View style={[styles.planBadge, plan.popular && styles.planBadgePopular]}>
                          <Text style={[styles.planBadgeText, plan.popular && styles.planBadgeTextPopular]}>
                            {plan.badge}
                          </Text>
                        </View>

                        <Text style={styles.planName}>{plan.name}</Text>
                        <View style={styles.priceRow}>
                          <Text style={styles.priceValue}>${shownPrice}</Text>
                          <Text style={styles.priceCycle}>
                            {isTrial ? '/ 14 days free' : isYearlyView ? `/ month ($${yearlyTotal}/yr)` : '/ month'}
                          </Text>
                        </View>

                        <View style={styles.limitBox}>
                          <Text style={styles.limitBoxText}>🏢 {propText}</Text>
                          <Text style={styles.limitBoxText}>🚪 {unitText}</Text>
                        </View>

                        <View style={styles.divider} />
                        <Text style={styles.featuresHeading}>INCLUDED FEATURES:</Text>

                        {plan.features.map((feat) => (
                          <View key={feat} style={styles.featureRow}>
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={16}
                              color={plan.popular ? '#0066ff' : '#64748b'}
                            />
                            <Text style={styles.featureText}>{feat}</Text>
                          </View>
                        ))}

                        <TouchableOpacity
                          style={[styles.planCtaBtn, plan.popular && styles.planCtaBtnPopular]}
                          activeOpacity={0.85}
                          onPress={() => handleSelectPlan(plan)}
                        >
                          <Text style={styles.planCtaText}>{ctaText}</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </>
              )}
            </ScrollView>
          )}

          {/* STEP 2: ACCOUNT REGISTRATION FORM */}
          {step === 'form' && (
            <ScrollView
              ref={formScrollRef}
              style={{ flex: 1 }}
              contentContainerStyle={styles.formScrollContent}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets={true}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.formCard}>
                <View style={styles.selectedPlanPill}>
                  <Text style={styles.selectedPlanPillText}>
                    SELECTED: {(selectedPlan?.name || '14-Day Free Trial').toUpperCase()} (${selectedPlan?.price ?? 0})
                  </Text>
                </View>

                <Text style={styles.formHeading}>Create Your Account</Text>
                <Text style={styles.formSub}>Register your property management company to get started.</Text>

                {formError ? (
                  <View style={styles.errorBanner}>
                    <Ionicons name="alert-circle" size={18} color="#dc2626" style={{ marginTop: 1 }} />
                    <Text style={styles.errorBannerText}>{formError}</Text>
                  </View>
                ) : null}

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Company Name *</Text>
                  <TextInput
                    style={styles.fieldInput}
                    placeholder="E.g. Apex Property Management"
                    placeholderTextColor="#94a3b8"
                    value={companyName}
                    onChangeText={setCompanyName}
                    returnKeyType="next"
                    onSubmitEditing={() => fullNameRef.current?.focus()}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Full Contact Name *</Text>
                  <TextInput
                    ref={fullNameRef}
                    style={styles.fieldInput}
                    placeholder="E.g. Divine User"
                    placeholderTextColor="#94a3b8"
                    value={fullName}
                    onChangeText={setFullName}
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Email Address *</Text>
                  <TextInput
                    ref={emailRef}
                    style={styles.fieldInput}
                    placeholder="manager@company.com"
                    placeholderTextColor="#94a3b8"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    onSubmitEditing={() => phoneRef.current?.focus()}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Phone Number *</Text>
                  <TextInput
                    ref={phoneRef}
                    style={styles.fieldInput}
                    placeholder="E.g. (555) 123-4567"
                    placeholderTextColor="#94a3b8"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    returnKeyType="next"
                    onSubmitEditing={() => addressRef.current?.focus()}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Address *</Text>
                  <TextInput
                    ref={addressRef}
                    style={styles.fieldInput}
                    placeholder="E.g. 123 Main St, Suite 200, New York, NY"
                    placeholderTextColor="#94a3b8"
                    value={address}
                    onChangeText={setAddress}
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Password *</Text>
                  <View style={styles.passwordWrap}>
                    <TextInput
                      ref={passwordRef}
                      style={styles.passwordInput}
                      placeholder="Minimum 6 characters"
                      placeholderTextColor="#94a3b8"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      returnKeyType="done"
                      onFocus={() => {
                        setTimeout(() => {
                          formScrollRef.current?.scrollToEnd({ animated: true });
                        }, 200);
                      }}
                      onSubmitEditing={handleFormSubmit}
                    />
                    <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn} hitSlop={8}>
                      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#64748b" />
                    </TouchableOpacity>
                  </View>
                </View>

                <CompanyCommunicationsFields options={null} value={{phoneNumberId:null,profileId:null}} onChange={()=>{}} disabled />
                <Text style={styles.inputLabel}>Optional: after registration, sign in and open Communications setup on your dashboard.</Text>
                <TouchableOpacity style={styles.submitBtn} activeOpacity={0.85} onPress={handleFormSubmit}>
                  <Text style={styles.submitBtnText}>
                    {selectedPlan?.price === 0
                      ? 'COMPLETE REGISTRATION'
                      : `PROCEED TO PAY $${selectedPlan?.price || 15}`}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}

          {/* STEP 3: AUTHORIZE.NET WEBVIEW */}
          {step === 'payment' && (
            <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
              <View style={styles.gatewayBanner}>
                <Ionicons name="lock-closed" size={14} color="#059669" />
                <Text style={styles.gatewayBannerText}>
                  Authorize.Net {hostedEnv === 'sandbox' ? 'Sandbox' : 'Live'} Secure Gateway
                </Text>
              </View>

              <View style={{ flex: 1 }}>
                {webViewLoading && (
                  <View style={styles.webViewOverlay}>
                    <ActivityIndicator size="large" color="#0066ff" />
                    <Text style={styles.loadingText}>Loading secure payment form...</Text>
                  </View>
                )}
                <WebView
                  source={{ html: buildHostedFormHtml(hostedUrl, hostedToken), baseUrl: getApiOrigin() }}
                  onMessage={handleWebViewMessage}
                  onNavigationStateChange={(navState) => {
                    if (navState?.url) {
                      if (navState.url.includes('action=cancel') || navState.url.includes('/hosted-return?action=cancel')) {
                        handleWebViewMessage({ nativeEvent: { data: 'action=cancel' } });
                      } else if (navState.url.includes('action=')) {
                        const idx = navState.url.indexOf('action=');
                        handleWebViewMessage({ nativeEvent: { data: navState.url.slice(idx) } });
                      }
                    }
                  }}
                  injectedJavaScript={INJECTED_BRIDGE_JS}
                  injectedJavaScriptForMainFrameOnly={false}
                  javaScriptEnabled={true}
                  domStorageEnabled={true}
                  mixedContentMode="compatibility"
                  onLoadEnd={() => setWebViewLoading(false)}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          )}

          {/* STEP 4: LOADING / SUBMITTING */}
          {step === 'submitting' && (
            <View style={styles.centerBox}>
              <ActivityIndicator size="large" color="#0066ff" />
              <Text style={styles.statusTitle}>Processing...</Text>
              <Text style={styles.loadingText}>Verifying and setting up your company workspace</Text>
            </View>
          )}

          {/* STEP 5: SUCCESS */}
          {step === 'success' && (
            <View style={styles.centerBox}>
              <View style={styles.successCircle}>
                <Ionicons name="checkmark" size={34} color="#059669" />
              </View>
              <Text style={styles.statusTitle}>Registration Successful!</Text>
              <Text style={styles.successSub}>
                Your account for {companyName} is active. Log in now with {email.trim()}.
              </Text>
              <TouchableOpacity
                style={[styles.submitBtn, { paddingHorizontal: 28, marginTop: 20 }]}
                onPress={() => {
                  const registeredEmail = email.trim();
                  resetForm();
                  onRegistered?.(registeredEmail);
                  onClose();
                }}
              >
                <Text style={styles.submitBtnText}>GO TO LOGIN</Text>
              </TouchableOpacity>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#eef7ff',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 10 : 12,
    paddingBottom: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#dbeafe',
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 1,
  },
  cycleToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#dbeafe',
    borderRadius: 12,
    padding: 4,
  },
  cycleBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  cycleBtnActive: {
    backgroundColor: '#0066ff',
  },
  cycleBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
  },
  cycleBtnTextActive: {
    color: '#ffffff',
  },
  limitBox: {
    marginTop: 10,
    backgroundColor: '#f0f7ff',
    borderWidth: 1,
    borderColor: '#cde3fd',
    borderRadius: 12,
    padding: 10,
    gap: 4,
  },
  limitBoxText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
  },
  plansScrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 16,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  planCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#d2e4f7',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  planCardPopular: {
    borderColor: '#0066ff',
    borderWidth: 2,
  },
  planBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 10,
  },
  planBadgePopular: {
    backgroundColor: '#0066ff',
  },
  planBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.5,
  },
  planBadgeTextPopular: {
    color: '#ffffff',
  },
  planName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 6,
    gap: 4,
  },
  priceValue: {
    fontSize: 32,
    fontWeight: '900',
    color: '#0f172a',
  },
  priceCycle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  divider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 14,
  },
  featuresHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 7,
  },
  featureText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  planCtaBtn: {
    marginTop: 14,
    backgroundColor: '#0f172a',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  planCtaBtnPopular: {
    backgroundColor: '#0066ff',
  },
  planCtaText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  formScrollContent: {
    padding: 16,
    paddingBottom: 140,
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#d2e4f7',
  },
  selectedPlanPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(0, 102, 255, 0.1)',
    borderColor: 'rgba(0, 102, 255, 0.25)',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 8,
  },
  selectedPlanPillText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#0066ff',
    letterSpacing: 0.4,
  },
  formHeading: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  formSub: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748b',
    marginTop: 2,
    marginBottom: 14,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#dc2626',
    lineHeight: 17,
  },
  fieldGroup: {
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 5,
  },
  fieldInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#d2e4f7',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#d2e4f7',
    borderRadius: 12,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  submitBtn: {
    marginTop: 8,
    backgroundColor: '#0066ff',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#0066ff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  gatewayBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  gatewayBannerText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  webViewOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
    textAlign: 'center',
  },
  statusTitle: {
    marginTop: 14,
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#d1fae5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successSub: {
    marginTop: 8,
    fontSize: 13,
    fontWeight: '500',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 19,
  },
});

export default CompanySignupModal;
