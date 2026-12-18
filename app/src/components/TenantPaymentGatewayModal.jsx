import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import apiClient from '../api/client';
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

const buildAuthNetHtml = (hostedUrl, token) => `<!DOCTYPE html>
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

const buildRazorpayHtml = (order, meta) => `<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>
      * { box-sizing: border-box; }
      body {
        background-color: #090d16; margin: 0; padding: 0; height: 100vh;
        display: flex; align-items: center; justify-content: center;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #f8fafc;
      }
      .loader { text-align: center; }
      .spinner {
        border: 3px solid rgba(56, 189, 248, 0.2); border-top: 3px solid #38bdf8;
        border-radius: 50%; width: 38px; height: 38px; animation: spin 0.8s linear infinite; margin: 0 auto 14px auto;
      }
      @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    </style>
    <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  </head>
  <body>
    <div class="loader">
      <div class="spinner"></div>
      <div style="font-size: 14px; font-weight: 700;">Launching Razorpay Checkout...</div>
      <div style="font-size: 12px; color: #94a3b8; margin-top: 4px;">Secure 256-Bit SSL Gateway</div>
    </div>
    <script>
      var options = {
        key: "${escapeHtmlAttr(order.keyId)}",
        amount: "${escapeHtmlAttr(order.amount)}",
        currency: "${escapeHtmlAttr(order.currency || 'USD')}",
        name: "${escapeHtmlAttr(meta.propertyName || 'Rent Payment')}",
        description: "Rent Payment${meta.unitNumber ? ' - ' + escapeHtmlAttr(meta.unitNumber) : ''}",
        order_id: "${escapeHtmlAttr(order.orderId)}",
        prefill: {
          name: "${escapeHtmlAttr(meta.tenantName || '')}",
          email: "${escapeHtmlAttr(meta.tenantEmail || '')}",
          contact: "${escapeHtmlAttr(meta.tenantPhone || '')}"
        },
        theme: { color: "#2563eb" },
        modal: {
          ondismiss: function() {
            window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'CANCELLED' }));
          }
        },
        handler: function(response) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            event: 'SUCCESS',
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature
          }));
        }
      };
      var rzp = new Razorpay(options);
      rzp.on('payment.failed', function(resp) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          event: 'FAILED',
          error: resp.error ? resp.error.description : 'Payment failed'
        }));
      });
      window.onload = function() {
        setTimeout(function() { rzp.open(); }, 250);
      };
    </script>
  </body>
</html>`;

const GATEWAY_LABELS = {
  AUTHORIZE_NET: 'Authorize.Net',
  STRIPE: 'Stripe',
  RAZORPAY: 'Razorpay',
};

export default function TenantPaymentGatewayModal({
  visible,
  onClose,
  amount = 0,
  propertyId,
  propertyName,
  unitNumber,
  tenantName,
  tenantEmail,
  tenantPhone,
  onPaymentSuccess,
}) {
  const { user, logout, refreshAccessToken } = useAuthStore();
  const { theme } = useThemeStore();
  const isDarkMode = theme === 'dark';
  const colors = useThemeColors();
  const styles = useMemo(() => getStyles(colors, isDarkMode), [colors, isDarkMode]);

  const [step, setStep] = useState('choose'); // 'choose' | 'submitting' | 'webview' | 'verifying'
  const [loadingGateway, setLoadingGateway] = useState(false);
  const [availableGateways, setAvailableGateways] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Active checkout session data
  const [activeWebMode, setActiveWebMode] = useState(''); // 'AUTHORIZE_NET' | 'STRIPE' | 'RAZORPAY'
  const [authNetSession, setAuthNetSession] = useState(null);
  const [stripeCheckoutUrl, setStripeCheckoutUrl] = useState('');
  const [razorpayOrder, setRazorpayOrder] = useState(null);
  const [webViewLoading, setWebViewLoading] = useState(false);

  const txHandledRef = useRef(false);
  const resolvedAmount = Number(amount) || 0;

  useEffect(() => {
    if (visible) {
      txHandledRef.current = false;
      setStep('choose');
      setErrorMsg('');
      setActiveWebMode('');
      setAuthNetSession(null);
      setStripeCheckoutUrl('');
      setRazorpayOrder(null);
      loadGateways();
    }
  }, [visible, propertyId]);

  const loadGateways = async () => {
    setLoadingGateway(true);
    try {
      const url = propertyId
        ? `/payments/active-gateway?propertyId=${encodeURIComponent(propertyId)}`
        : '/payments/active-gateway';
      const res = await apiClient.get(url, logout, refreshAccessToken);
      const gw = res?.data || res || {};
      const list = Array.isArray(gw.availableGateways) && gw.availableGateways.length > 0
        ? gw.availableGateways
        : gw.provider && ['RAZORPAY', 'STRIPE', 'AUTHORIZE_NET'].includes(gw.provider)
        ? [gw]
        : [];
      setAvailableGateways(list);
      setSelectedProvider(list[0]?.provider || '');
    } catch {
      setAvailableGateways([]);
      setSelectedProvider('');
    } finally {
      setLoadingGateway(false);
    }
  };

  const activeGatewayObj =
    availableGateways.find((g) => g.provider === selectedProvider) || availableGateways[0] || null;

  const handleProceedToPay = async () => {
    if (resolvedAmount <= 0) {
      setErrorMsg('Please enter a valid payment amount.');
      return;
    }
    if (!activeGatewayObj) {
      setErrorMsg('Online payment gateway is not configured by your property manager.');
      return;
    }

    const provider = activeGatewayObj.provider;
    setErrorMsg('');
    txHandledRef.current = false;
    setStep('submitting');

    try {
      if (provider === 'AUTHORIZE_NET') {
        const res = await apiClient.post(
          '/payments/authorizenet-token',
          { amount: resolvedAmount, propertyId, platform: 'mobile' },
          logout,
          refreshAccessToken
        );
        const data = res?.data || res;
        if (!data?.token) throw new Error('Failed to start Authorize.Net checkout session.');
        setAuthNetSession(data);
        setActiveWebMode('AUTHORIZE_NET');
        setWebViewLoading(true);
        setStep('webview');
        return;
      }

      if (provider === 'STRIPE') {
        const res = await apiClient.post(
          '/payments/stripe-session',
          { amount: resolvedAmount, propertyId, platform: 'mobile' },
          logout,
          refreshAccessToken
        );
        const data = res?.data || res;
        if (!data?.url) throw new Error('Failed to start Stripe Checkout session.');
        setStripeCheckoutUrl(data.url);
        setActiveWebMode('STRIPE');
        setWebViewLoading(true);
        setStep('webview');
        return;
      }

      if (provider === 'RAZORPAY') {
        const res = await apiClient.post(
          '/payments/razorpay-order',
          { amount: resolvedAmount, currency: 'USD', propertyId },
          logout,
          refreshAccessToken
        );
        const data = res?.data || res;
        if (!data?.orderId || !data?.keyId) throw new Error('Failed to create Razorpay order.');
        setRazorpayOrder(data);
        setActiveWebMode('RAZORPAY');
        setWebViewLoading(false);
        setStep('webview');
        return;
      }

      throw new Error('Unsupported payment gateway.');
    } catch (err) {
      setStep('choose');
      setErrorMsg(err?.message || 'Unable to launch payment gateway.');
    }
  };

  const resetToChooseWithError = (msg) => {
    setActiveWebMode('');
    setAuthNetSession(null);
    setStripeCheckoutUrl('');
    setRazorpayOrder(null);
    setStep('choose');
    if (msg) setErrorMsg(msg);
  };

  const handleAuthNetMessage = async (event) => {
    const raw = event?.nativeEvent?.data;
    if (typeof raw !== 'string') return;
    const data = raw.startsWith('#') ? raw.substring(1) : raw;

    if (data.includes('action=cancel')) {
      resetToChooseWithError('Payment cancelled. No charge or payment entry was recorded.');
      return;
    }

    if (data.includes('action=transactResponse')) {
      if (txHandledRef.current) return;
      txHandledRef.current = true;

      let transactionId = '';
      let responseCode = '';
      let declineMsg = '';
      try {
        const params = new URLSearchParams(data);
        const respStr = params.get('response');
        if (respStr) {
          const parsed = JSON.parse(respStr);
          transactionId = parsed.transId || parsed.transactionId || '';
          responseCode = String(parsed.responseCode || '');
          declineMsg = parsed?.errors?.[0]?.errorText || 'Transaction declined by Authorize.Net.';
        }
      } catch {}

      if (responseCode && responseCode !== '1') {
        resetToChooseWithError(declineMsg);
        return;
      }
      if (!transactionId) {
        resetToChooseWithError('Transaction ID missing from gateway response. Payment was not recorded.');
        return;
      }

      setStep('verifying');
      try {
        const verifyRes = await apiClient.post(
          '/payments/verify-authorizenet',
          { transactionId, amount: resolvedAmount, propertyId },
          logout,
          refreshAccessToken
        );
        const saved = verifyRes?.data || verifyRes;
        Alert.alert(
          'Payment Successful!',
          `Your rent payment of $${resolvedAmount.toFixed(2)} via Authorize.Net has been verified.\nReference: ${saved?.referenceNumber || `AUTHNET-${transactionId}`}`
        );
        onPaymentSuccess?.(saved);
        onClose();
      } catch (err) {
        resetToChooseWithError(err?.message || 'Authorize.Net verification failed.');
      }
    }
  };

  const handleRazorpayMessage = async (event) => {
    try {
      const data = JSON.parse(event?.nativeEvent?.data || '{}');
      if (data.event === 'CANCELLED') {
        resetToChooseWithError('Razorpay payment cancelled. No payment entry was recorded.');
        return;
      }
      if (data.event === 'FAILED') {
        resetToChooseWithError(data.error || 'Payment failed in Razorpay. No payment entry was recorded.');
        return;
      }
      if (data.event === 'SUCCESS') {
        if (txHandledRef.current) return;
        txHandledRef.current = true;
        setStep('verifying');
        const verifyRes = await apiClient.post(
          '/payments/verify-razorpay',
          {
            razorpayOrderId: data.razorpay_order_id,
            razorpayPaymentId: data.razorpay_payment_id,
            razorpaySignature: data.razorpay_signature,
            amount: resolvedAmount,
            propertyId,
          },
          logout,
          refreshAccessToken
        );
        const saved = verifyRes?.data || verifyRes;
        Alert.alert(
          'Payment Successful!',
          `Your rent payment of $${resolvedAmount.toFixed(2)} via Razorpay has been verified.\nReference: ${saved?.referenceNumber || `RAZORPAY-${data.razorpay_payment_id}`}`
        );
        onPaymentSuccess?.(saved);
        onClose();
      }
    } catch (err) {
      resetToChooseWithError(err?.message || 'Razorpay payment verification failed.');
    }
  };

  const handleStripeUrl = async (url) => {
    if (!url || !url.includes('/auth/hosted-return')) return false;
    if (txHandledRef.current) return true;

    if (url.includes('action=cancel')) {
      txHandledRef.current = true;
      resetToChooseWithError('Stripe checkout was cancelled. No payment entry was recorded.');
      return true;
    }

    if (url.includes('action=return')) {
      let sessionId = '';
      try {
        const queryPart = url.split('?')[1] || '';
        const params = new URLSearchParams(queryPart);
        sessionId = params.get('session_id') || '';
      } catch {}

      if (!sessionId) {
        txHandledRef.current = true;
        resetToChooseWithError('Stripe session ID missing. Payment was not recorded.');
        return true;
      }

      txHandledRef.current = true;
      setStep('verifying');
      try {
        const verifyRes = await apiClient.post(
          '/payments/verify-stripe',
          { sessionId, propertyId },
          logout,
          refreshAccessToken
        );
        const saved = verifyRes?.data || verifyRes;
        Alert.alert(
          'Payment Successful!',
          `Your rent payment of $${resolvedAmount.toFixed(2)} via Stripe has been verified.\nReference: ${saved?.referenceNumber || `STRIPE-${sessionId}`}`
        );
        onPaymentSuccess?.(saved);
        onClose();
      } catch (err) {
        resetToChooseWithError(err?.message || 'Stripe verification failed.');
      }
      return true;
    }
    return false;
  };

  const handleCancelOrClose = () => {
    if (step === 'webview') {
      Alert.alert(
        'Cancel Payment?',
        'Are you sure you want to cancel this payment? Nothing will be charged or saved.',
        [
          { text: 'No, Continue', style: 'cancel' },
          {
            text: 'Yes, Cancel',
            style: 'destructive',
            onPress: () => resetToChooseWithError('Payment cancelled. No payment was recorded.'),
          },
        ]
      );
      return;
    }
    onClose();
  };

  const razorpayHtml = useMemo(() => {
    if (!razorpayOrder) return '';
    return buildRazorpayHtml(razorpayOrder, {
      propertyName: activeGatewayObj?.propertyName || propertyName,
      unitNumber,
      tenantName: tenantName || user?.name || '',
      tenantEmail: tenantEmail || user?.email || '',
      tenantPhone: tenantPhone || user?.phone || '',
    });
  }, [razorpayOrder, activeGatewayObj, propertyName, unitNumber, tenantName, tenantEmail, tenantPhone, user]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      transparent={false}
      onRequestClose={handleCancelOrClose}
    >
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />

        <View style={styles.header}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text style={styles.headerTitle} numberOfLines={1} allowFontScaling={false}>
              {step === 'webview'
                ? `${GATEWAY_LABELS[activeWebMode] || 'Online'} Checkout`
                : 'Pay Rent Online'}
            </Text>
            <Text style={styles.headerSub} numberOfLines={1} allowFontScaling={false}>
              {propertyName || 'Rental Unit'}{unitNumber ? ` • ${unitNumber}` : ''} • ${resolvedAmount.toFixed(2)}
            </Text>
          </View>
          <TouchableOpacity onPress={handleCancelOrClose} style={styles.iconBtn} activeOpacity={0.75}>
            <Ionicons name="close" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {errorMsg ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={16} color="#ef4444" />
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {step === 'choose' && (
          <View style={{ flex: 1 }}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent}>
              <View style={styles.amountCard}>
                <Text style={styles.amountLabel} allowFontScaling={false}>AMOUNT TO PAY</Text>
                <Text style={styles.amountValue} allowFontScaling={false}>
                  ${resolvedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </Text>
              </View>

              {loadingGateway ? (
                <View style={styles.centerBox}>
                  <ActivityIndicator size="large" color="#2563eb" />
                  <Text style={styles.centerText}>Checking manager payment gateway...</Text>
                </View>
              ) : availableGateways.length === 0 ? (
                <View style={styles.warningBox}>
                  <Ionicons name="alert-circle-outline" size={20} color="#d97706" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.warningTitle}>Online Payment Gateway Not Configured</Text>
                    <Text style={styles.warningSub}>
                      Your property manager has not enabled an online payment gateway yet. Please contact management.
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={styles.sectionLabel} allowFontScaling={false}>
                    {availableGateways.length > 1 ? 'SELECT PAYMENT GATEWAY' : 'ACTIVE PAYMENT GATEWAY'}
                  </Text>
                  {availableGateways.map((gw) => {
                    const isSel = activeGatewayObj?.provider === gw.provider;
                    const label = GATEWAY_LABELS[gw.provider] || gw.provider;
                    const sourceText =
                      gw.source === 'PROPERTY' && gw.propertyName
                        ? `Direct Property Gateway (${gw.propertyName})`
                        : 'Company Integrated Gateway';
                    return (
                      <TouchableOpacity
                        key={gw.provider}
                        activeOpacity={0.88}
                        onPress={() => setSelectedProvider(gw.provider)}
                        style={[styles.gwCard, isSel && styles.gwCardSelected]}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                          <Ionicons
                            name={isSel ? 'checkmark-circle' : 'ellipse-outline'}
                            size={22}
                            color={isSel ? '#2563eb' : colors.textSecondary}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.gwName} allowFontScaling={false}>{label}</Text>
                            <Text style={styles.gwSub} allowFontScaling={false}>{sourceText}</Text>
                          </View>
                        </View>
                        <View style={styles.activePill}>
                          <Text style={styles.activePillText} allowFontScaling={false}>Active</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View style={styles.footerBar}>
              <TouchableOpacity
                style={[styles.payBtn, (!activeGatewayObj || resolvedAmount <= 0 || loadingGateway) && { opacity: 0.5 }]}
                disabled={!activeGatewayObj || resolvedAmount <= 0 || loadingGateway}
                onPress={handleProceedToPay}
                activeOpacity={0.88}
              >
                <Text style={styles.payBtnText} allowFontScaling={false}>
                  {activeGatewayObj
                    ? `Proceed to Pay $${resolvedAmount.toFixed(2)} via ${GATEWAY_LABELS[activeGatewayObj.provider] || activeGatewayObj.provider}`
                    : 'Online Payment Unavailable'}
                </Text>
                {activeGatewayObj ? <Ionicons name="arrow-forward" size={17} color="#fff" /> : null}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {(step === 'submitting' || step === 'verifying') && (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#2563eb" />
            <Text style={styles.centerTitle}>
              {step === 'verifying' ? 'Verifying Payment...' : 'Opening Secure Checkout...'}
            </Text>
            <Text style={styles.centerText}>
              {step === 'verifying'
                ? 'Confirming transaction with gateway before saving.'
                : 'Connecting to your property manager gateway.'}
            </Text>
          </View>
        )}

        {step === 'webview' && activeWebMode === 'AUTHORIZE_NET' && authNetSession?.token && (
          <View style={{ flex: 1 }}>
            {webViewLoading && (
              <View style={styles.wvOverlay}>
                <ActivityIndicator size="large" color="#2563eb" />
              </View>
            )}
            <WebView
              source={{
                html: buildAuthNetHtml(
                  authNetSession.hostedUrl || 'https://accept.authorize.net/payment/payment',
                  authNetSession.token
                ),
                baseUrl: getApiOrigin(),
              }}
              onMessage={handleAuthNetMessage}
              onLoadEnd={() => setWebViewLoading(false)}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              style={{ flex: 1 }}
            />
          </View>
        )}

        {step === 'webview' && activeWebMode === 'STRIPE' && !!stripeCheckoutUrl && (
          <View style={{ flex: 1 }}>
            {webViewLoading && (
              <View style={styles.wvOverlay}>
                <ActivityIndicator size="large" color="#2563eb" />
              </View>
            )}
            <WebView
              source={{ uri: stripeCheckoutUrl }}
              onNavigationStateChange={(navState) => {
                if (navState?.url) handleStripeUrl(navState.url);
              }}
              onShouldStartLoadWithRequest={(req) => {
                if (req?.url && req.url.includes('/auth/hosted-return')) {
                  handleStripeUrl(req.url);
                  return false;
                }
                return true;
              }}
              onLoadEnd={() => setWebViewLoading(false)}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              style={{ flex: 1 }}
            />
          </View>
        )}

        {step === 'webview' && activeWebMode === 'RAZORPAY' && !!razorpayHtml && (
          <View style={{ flex: 1 }}>
            <WebView
              originWhitelist={['*']}
              source={{ html: razorpayHtml }}
              onMessage={handleRazorpayMessage}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              startInLoadingState={true}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const getStyles = (colors, isDarkMode) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: isDarkMode ? '#0f172a' : '#f8fafc',
      paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: isDarkMode ? '#1e293b' : '#e2e8f0',
      backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
    },
    headerTitle: { fontSize: 17, fontWeight: '800', color: colors.textPrimary },
    headerSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    iconBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
    },
    errorBox: {
      marginHorizontal: 16,
      marginTop: 12,
      padding: 12,
      borderRadius: 12,
      backgroundColor: 'rgba(239, 68, 68, 0.12)',
      borderWidth: 1,
      borderColor: 'rgba(239, 68, 68, 0.3)',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    errorText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#ef4444' },
    scrollContent: { padding: 16, gap: 16 },
    amountCard: {
      padding: 18,
      borderRadius: 16,
      backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
      borderWidth: 1,
      borderColor: isDarkMode ? '#334155' : '#e2e8f0',
      alignItems: 'center',
    },
    amountLabel: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, letterSpacing: 0.8 },
    amountValue: { fontSize: 30, fontWeight: '900', color: '#2563eb', marginTop: 4 },
    sectionLabel: { fontSize: 11, fontWeight: '800', color: colors.textSecondary, letterSpacing: 0.6 },
    gwCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: 14,
      borderRadius: 14,
      backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
      borderWidth: 2,
      borderColor: isDarkMode ? '#334155' : '#e2e8f0',
    },
    gwCardSelected: {
      borderColor: '#2563eb',
      backgroundColor: isDarkMode ? 'rgba(37, 99, 235, 0.12)' : 'rgba(37, 99, 235, 0.05)',
    },
    gwName: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
    gwSub: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
    activePill: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
      backgroundColor: 'rgba(16, 185, 129, 0.15)',
      borderWidth: 1,
      borderColor: 'rgba(16, 185, 129, 0.3)',
    },
    activePillText: { fontSize: 10, fontWeight: '800', color: '#10b981' },
    warningBox: {
      padding: 14,
      borderRadius: 14,
      backgroundColor: 'rgba(245, 158, 11, 0.1)',
      borderWidth: 1,
      borderColor: 'rgba(245, 158, 11, 0.3)',
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    warningTitle: { fontSize: 13.5, fontWeight: '800', color: '#d97706' },
    warningSub: { fontSize: 12, color: colors.textSecondary, marginTop: 3, lineHeight: 17 },
    footerBar: {
      padding: 16,
      borderTopWidth: 1,
      borderTopColor: isDarkMode ? '#1e293b' : '#e2e8f0',
      backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
    },
    payBtn: {
      backgroundColor: '#2563eb',
      borderRadius: 14,
      paddingVertical: 14,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    payBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
    centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
    centerTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, marginTop: 6 },
    centerText: { fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
    wvOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.9)',
      zIndex: 10,
    },
  });

