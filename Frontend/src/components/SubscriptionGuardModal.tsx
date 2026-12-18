import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAuthStore } from '../store/useStore';
import api from '../api';
import { ShieldAlert, Check, AlertTriangle, Loader2, LogOut, Building2, Zap, ShieldCheck } from 'lucide-react';
import { Button } from './ui/Button';
import { AcceptHostedModal } from './AcceptHostedModal';

interface SubscriptionGuardModalProps {
  onSuccess?: () => void;
}

export const SubscriptionGuardModal: React.FC<SubscriptionGuardModalProps> = ({ onSuccess }) => {
  const { user, updateUser, logout } = useAuthStore();

  const [plans, setPlans] = useState<any[]>([]);
  const [currentActiveProperties, setCurrentActiveProperties] = useState<number>(0);
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('YEARLY');
  const [selectedPlanName, setSelectedPlanName] = useState<string>('Tier 1');

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showGraceBannerOnly, setShowGraceBannerOnly] = useState<boolean>(!user?.isAccessBlocked && !!user?.isInGracePeriod);

  // Authorize.Net Accept Hosted state
  const [isHostedOpen, setIsHostedOpen] = useState(false);
  const [hostedToken, setHostedToken] = useState('');
  const [hostedUrl, setHostedUrl] = useState('');
  const [hostedEnv, setHostedEnv] = useState('');
  const [paymentAttemptId, setPaymentAttemptId] = useState('');
  const [checkoutAmount, setCheckoutAmount] = useState(0);

  useEffect(() => {
    if (!user || user.role === 'Super Admin') return;
    if (!(user.isAccessBlocked || user.isTrialExpired || user.isInGracePeriod)) return;
    api.plans
      .getPublic()
      .then((list) => {
        const paid = (Array.isArray(list) ? list : []).filter(
          (p: any) => Number(p.price) > 0 && !String(p.name || '').toLowerCase().includes('trial') && !String(p.name || '').toLowerCase().includes('free')
        );
        setPlans(paid);
        if (paid.length > 0 && !paid.some((p: any) => p.name === selectedPlanName)) {
          setSelectedPlanName(paid[0].name);
        }
      })
      .catch(() => {});
    api.billing
      .getSubscription()
      .then((sub) => {
        if (sub && sub.currentProperties !== undefined) {
          setCurrentActiveProperties(Number(sub.currentProperties || 0));
        }
      })
      .catch(() => {});
  }, [user?.id, user?.isAccessBlocked, user?.isTrialExpired, user?.isInGracePeriod]);

  if (!user || user.role === 'Super Admin') {
    return null;
  }

  const rawPlanType = String(user.planType || ((user.planName || '').toLowerCase().includes('trial') ? 'FREE_TRIAL' : '')).toUpperCase();
  const endStr = user.planEndsAt || (user as any).trialEndsAt;
  const endMs = endStr ? new Date(endStr).getTime() : NaN;
  const isFreeTrialClientExpired =
    rawPlanType === 'FREE_TRIAL' && !Number.isNaN(endMs) && Date.now() > endMs;

  const isBlocked = Boolean(user.isAccessBlocked || user.isTrialExpired || isFreeTrialClientExpired);
  const isInGrace = Boolean(!isBlocked && user.isInGracePeriod);

  if (!isBlocked && !isInGrace) {
    return null;
  }

  if (isInGrace && !isBlocked && showGraceBannerOnly) {
    if (typeof document === 'undefined') return null;
    return createPortal(
      <div className="fixed top-0 left-0 right-0 z-[9999] bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white px-4 py-2.5 shadow-lg border-b border-amber-400/30 flex items-center justify-between flex-wrap gap-2 text-xs font-semibold animate-in slide-in-from-top duration-300">
        <div className="flex items-center space-x-2.5 max-w-4xl">
          <div className="p-1 bg-white/20 rounded-full animate-pulse shrink-0">
            <AlertTriangle className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="font-extrabold uppercase tracking-wide bg-white/20 text-white text-[10px] px-2 py-0.5 rounded-full mr-2">1-Week Extension Active</span>
            <span>Your plan has expired! You are in a 1-week grace period. Please renew your plan before service is shut OFF.</span>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <Button
            size="sm"
            onClick={() => setShowGraceBannerOnly(false)}
            className="bg-white text-amber-900 hover:bg-amber-50 font-extrabold text-[11px] h-7 px-3 shadow"
          >
            Renew Plan Now
          </Button>
        </div>
      </div>,
      document.body
    );
  }

  const activePlanObj = plans.find((p) => p.name === selectedPlanName) || plans[0];
  const isActivePlanTier4 = String(activePlanObj?.name || '').toLowerCase().includes('tier 4');
  const activeMaxProps = activePlanObj
    ? isActivePlanTier4 && (activePlanObj.maxProperties ?? 999999) >= 999999
      ? 200
      : Number(activePlanObj.maxProperties ?? 999999)
    : 999999;
  const activeExtraProps =
    activeMaxProps < 999999 && currentActiveProperties > activeMaxProps
      ? currentActiveProperties - activeMaxProps
      : 0;
  const baseAmount = activePlanObj
    ? billingCycle === 'YEARLY'
      ? Number(activePlanObj.yearlyPrice ?? activePlanObj.price * 12)
      : Number(activePlanObj.price)
    : billingCycle === 'YEARLY'
    ? 120
    : 15;
  const amount = billingCycle === 'MONTHLY' ? baseAmount + activeExtraProps : baseAmount;

  const handleStartCheckout = async () => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await api.plans.initiateUpgrade({
        planName: selectedPlanName,
        billingCycle,
      });
      if (res && res.token) {
        setHostedToken(res.token);
        if (res.hostedUrl) setHostedUrl(res.hostedUrl);
        setHostedEnv(res.environment || '');
        setPaymentAttemptId(res.paymentAttemptId || '');
        setCheckoutAmount(Number(res.amount || amount));
        setIsHostedOpen(true);
      } else {
        throw new Error('Failed to start Authorize.Net checkout session.');
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Payment initiation failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleHostedSuccess = async (txData: { transactionId: string; authCode?: string }) => {
    setIsHostedOpen(false);
    setLoading(true);
    try {
      const result = await api.plans.confirmUpgrade({
        planName: selectedPlanName,
        billingCycle,
        transactionId: txData.transactionId,
        authCode: txData.authCode,
        paymentAttemptId: paymentAttemptId || undefined,
      });
      if (result?.company) {
        updateUser({
          planName: result.company.planName,
          planType: result.company.planType,
          isTrialExpired: false,
          isInGracePeriod: false,
          isAccessBlocked: false,
          trialEndsAt: null,
          planEndsAt: result.company.planEndsAt,
          graceEndsAt: result.company.graceEndsAt,
          ...(result.company.maxProperties ? { maxProperties: result.company.maxProperties } : {}),
          ...(result.company.maxUnits ? { maxUnits: result.company.maxUnits } : {}),
        } as any);
      }
      setSuccessMessage('Payment verified! Subscription plan unlocked.');
      setTimeout(() => {
        onSuccess?.();
        window.location.reload();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || err?.message || 'Payment verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-card border border-primary/20 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden my-auto">
            <div className="bg-gradient-to-r from-primary via-indigo-600 to-purple-700 text-white p-5 sm:p-6 relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  logout();
                  window.location.href = '/';
                }}
                className="absolute top-4 right-4 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-white/20"
              >
                <LogOut className="w-3.5 h-3.5" /> <span>Sign Out</span>
              </button>
              <div className="flex items-center space-x-3 pr-24">
                <div className="p-3 bg-white/10 rounded-xl backdrop-blur-sm border border-white/20 shrink-0">
                  <ShieldAlert className="w-7 h-7 text-white" />
                </div>
                <div>
                  <span className="bg-white/20 text-white text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full tracking-wider">
                    {user.isTrialExpired ? 'Free Trial Expired' : 'Plan Expiration Guard'}
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold mt-1 text-white">Select a Subscription Plan to Continue</h2>
                  <p className="text-xs text-white/80 font-medium">Choose a tier below and pay via Authorize.Net Accept Hosted to unlock access.</p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
              {errorMessage && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-500 text-xs font-semibold flex items-center space-x-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {successMessage && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-500 text-xs font-semibold flex items-center space-x-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              <div className="flex justify-end">
                <div className="inline-flex items-center bg-secondary p-1 rounded-xl border border-border">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('MONTHLY')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                      billingCycle === 'MONTHLY' ? 'bg-primary text-white shadow' : 'text-muted-foreground'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillingCycle('YEARLY')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                      billingCycle === 'YEARLY' ? 'bg-primary text-white shadow' : 'text-muted-foreground'
                    }`}
                  >
                    Yearly (Save up to 40%)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {plans.map((p: any) => {
                  const isSelected = selectedPlanName === p.name;
                  const isYearly = billingCycle === 'YEARLY';
                  const monthlyDisplay = isYearly
                    ? Math.round((Number(p.yearlyPrice ?? p.price * 12) / 12) * 100) / 100
                    : Number(p.price);
                  const totalDue = isYearly ? Number(p.yearlyPrice ?? p.price * 12) : Number(p.price);
                  const isTier4 = String(p.name || '').toLowerCase().includes('tier 4');
                  const propCap = isTier4 && (p.maxProperties ?? 999999) >= 999999 ? 200 : p.maxProperties ?? 10;
                  const unitCap = isTier4 && ((p.maxUnits ?? 200) === 100 || (p.maxUnits ?? 200) >= 999999) ? 200 : p.maxUnits ?? 10;
                  const cardExtra = propCap < 999999 && currentActiveProperties > propCap ? currentActiveProperties - propCap : 0;
                  return (
                    <div
                      key={p.id || p.name}
                      onClick={() => setSelectedPlanName(p.name)}
                      className={`cursor-pointer border-2 rounded-xl p-4 transition flex flex-col justify-between ${
                        isSelected ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-md' : 'border-border bg-card hover:border-primary/40'
                      }`}
                    >
                      <div className="space-y-2">
                        <h3 className="font-extrabold text-sm text-foreground">{p.name}</h3>
                        <div>
                          <span className="text-2xl font-extrabold text-foreground">${monthlyDisplay}</span>
                          <span className="text-[11px] text-muted-foreground font-semibold"> / mo</span>
                          {isYearly && <p className="text-[10px] font-bold text-primary">Billed ${totalDue}/yr</p>}
                        </div>
                        <div className="pt-2 border-t border-border/60 space-y-1 text-[11px] font-semibold text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>{propCap >= 999999 ? 'Unlimited Properties' : `Up to ${propCap} Properties`}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>{`Up to ${unitCap} Units`}</span>
                          </div>
                          {isTier4 && (
                            <p className="text-[10px] font-bold text-primary pt-1">
                              Above 200? Email sales@whatslandlord.com
                            </p>
                          )}
                          {cardExtra > 0 && (
                            <p className="text-[10px] font-bold text-amber-600 pt-1">
                              +${cardExtra}/mo ({cardExtra} extra props)
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-4 sm:px-6 border-t border-border bg-secondary/20 flex justify-between items-center flex-wrap gap-3 shrink-0">
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-semibold">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>256-Bit Authorize.Net Hosted Checkout</span>
              </div>
              <Button
                type="button"
                disabled={loading}
                onClick={handleStartCheckout}
                className="bg-primary hover:bg-primary/90 text-white px-6 font-extrabold text-xs shadow-md h-10 rounded-xl"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin mr-2" /> Opening Checkout...
                  </>
                ) : (
                  <>Proceed to Pay ${amount} & Unlock Access</>
                )}
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <AcceptHostedModal
        isOpen={isHostedOpen}
        onClose={() => setIsHostedOpen(false)}
        token={hostedToken}
        hostedUrl={hostedUrl}
        environment={hostedEnv}
        planName={`${selectedPlanName} (${billingCycle})`}
        amount={checkoutAmount || amount}
        onSuccess={handleHostedSuccess}
        onCancel={() => {
          setIsHostedOpen(false);
          api.plans.logUpgradeAttempt({
            paymentAttemptId: paymentAttemptId || undefined,
            status: 'CANCELLED',
            planName: selectedPlanName,
            billingCycle,
            amount: checkoutAmount || amount,
          }).catch(() => {});
        }}
        onFailure={(err, txId) => {
          setErrorMessage(err);
          api.plans.logUpgradeAttempt({
            paymentAttemptId: paymentAttemptId || undefined,
            status: 'FAILED',
            failureReason: err,
            transactionId: txId,
            planName: selectedPlanName,
            billingCycle,
            amount: checkoutAmount || amount,
          }).catch(() => {});
        }}
      />
    </>
  );
};
