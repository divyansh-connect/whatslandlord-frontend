import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { X, CheckCircle2, Sparkles, Loader2, ShieldCheck, AlertCircle, Zap } from 'lucide-react';
import api from '../api';
import { useAuthStore } from '../store/useStore';
import { Button } from './ui/Button';
import { AcceptHostedModal } from './AcceptHostedModal';

interface UpgradePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpgraded?: (summary?: any) => void;
  initialPlanName?: string;
  initialCycle?: 'MONTHLY' | 'YEARLY';
  pendingInvoice?: { id: string; amount: number; transactionId?: string; planType?: string } | null;
}

export const UpgradePlanModal: React.FC<UpgradePlanModalProps> = ({
  isOpen,
  onClose,
  onUpgraded,
  initialPlanName,
  initialCycle = 'YEARLY',
  pendingInvoice = null,
}) => {
  const queryClient = useQueryClient();
  const { user, updateUser } = useAuthStore();

  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>(initialCycle);
  const [selectedPlanName, setSelectedPlanName] = useState<string>(initialPlanName || 'Tier 2');
  const [loadingToken, setLoadingToken] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Authorize.Net Accept Hosted state
  const [isHostedOpen, setIsHostedOpen] = useState(false);
  const [hostedToken, setHostedToken] = useState('');
  const [hostedUrl, setHostedUrl] = useState('');
  const [hostedEnv, setHostedEnv] = useState('');
  const [paymentAttemptId, setPaymentAttemptId] = useState('');
  const [checkoutAmount, setCheckoutAmount] = useState(0);
  const [checkoutPlanLabel, setCheckoutPlanLabel] = useState('');

  const { data: plansData = [] } = useQuery({
    queryKey: ['upgrade-modal-plans'],
    queryFn: () => api.plans.getPublic(),
    enabled: isOpen,
  });

  const paidPlans = (Array.isArray(plansData) ? plansData : []).filter(
    (p: any) => Number(p.price) > 0 && !String(p.name || '').toLowerCase().includes('trial') && !String(p.name || '').toLowerCase().includes('free')
  );

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setSuccessMsg('');
      setBillingCycle(initialCycle);
      if (initialPlanName) {
        setSelectedPlanName(initialPlanName);
      } else if (paidPlans.length > 0) {
        const curLower = String(user?.planName || '').toLowerCase();
        const nextIdx = paidPlans.findIndex((p: any) => p.name.toLowerCase() === curLower);
        const suggested = nextIdx >= 0 && nextIdx + 1 < paidPlans.length ? paidPlans[nextIdx + 1] : paidPlans[0];
        if (suggested?.name) setSelectedPlanName(suggested.name);
      }
    }
  }, [isOpen, initialPlanName, initialCycle]);

  // If paying a specific pending invoice directly, trigger Accept Hosted on open
  useEffect(() => {
    if (isOpen && pendingInvoice && !isHostedOpen && !loadingToken && !successMsg && !confirming) {
      startCheckout(undefined, pendingInvoice.id);
    }
  }, [isOpen, pendingInvoice]);

  const startCheckout = async (planOverride?: string, invoiceId?: string) => {
    setErrorMsg('');
    setLoadingToken(true);
    try {
      const targetPlan = planOverride || selectedPlanName;
      const res = await api.plans.initiateUpgrade({
        ...(invoiceId ? { invoiceId } : { planName: targetPlan, billingCycle }),
      });

      if (res && res.token) {
        setHostedToken(res.token);
        if (res.hostedUrl) setHostedUrl(res.hostedUrl);
        setHostedEnv(res.environment || '');
        setPaymentAttemptId(res.paymentAttemptId || '');
        setCheckoutAmount(Number(res.amount || 0));
        setCheckoutPlanLabel(
          invoiceId
            ? `${res.planName || 'Tier 4'} Invoice`
            : `${res.planName || targetPlan} (${billingCycle === 'YEARLY' ? 'Yearly' : 'Monthly'})`
        );
        setIsHostedOpen(true);
      } else {
        throw new Error('Failed to start Authorize.Net checkout session.');
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Unable to initiate payment.');
    } finally {
      setLoadingToken(false);
    }
  };

  const handleHostedSuccess = async (txData: { transactionId: string; authCode?: string }) => {
    setIsHostedOpen(false);
    setConfirming(true);
    setErrorMsg('');
    try {
      const result = await api.plans.confirmUpgrade({
        ...(pendingInvoice ? { invoiceId: pendingInvoice.id } : { planName: selectedPlanName, billingCycle }),
        transactionId: txData.transactionId,
        authCode: txData.authCode,
        paymentAttemptId: paymentAttemptId || undefined,
      });

      if (result?.company) {
        updateUser({
          planName: result.company.planName,
          planType: result.company.planType,
          planEndsAt: result.company.planEndsAt,
          graceEndsAt: result.company.graceEndsAt,
          isTrialExpired: false,
          isInGracePeriod: false,
          isAccessBlocked: false,
          ...(result.company.maxProperties ? { maxProperties: result.company.maxProperties } : {}),
          ...(result.company.maxUnits ? { maxUnits: result.company.maxUnits } : {}),
        } as any);
      }

      queryClient.invalidateQueries({ queryKey: ['admin-billing-sub'] });
      queryClient.invalidateQueries({ queryKey: ['available-plans'] });
      queryClient.invalidateQueries({ queryKey: ['properties'] });
      queryClient.invalidateQueries({ queryKey: ['units'] });

      setSuccessMsg(result?.message || 'Subscription upgraded successfully!');
      setTimeout(() => {
        onUpgraded?.(result);
        onClose();
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to verify payment.');
    } finally {
      setConfirming(false);
    }
  };

  const handleHostedCancel = () => {
    setIsHostedOpen(false);
    api.plans
      .logUpgradeAttempt({
        paymentAttemptId: paymentAttemptId || undefined,
        status: 'CANCELLED',
        failureReason: 'User cancelled Authorize.Net upgrade checkout.',
        planName: selectedPlanName,
        billingCycle,
        amount: checkoutAmount,
      })
      .catch(() => {});
    if (pendingInvoice) {
      onClose();
    }
  };

  const handleHostedFailure = (err: string, transactionId?: string) => {
    setErrorMsg(err);
    api.plans
      .logUpgradeAttempt({
        paymentAttemptId: paymentAttemptId || undefined,
        status: 'FAILED',
        failureReason: err,
        transactionId,
        planName: selectedPlanName,
        billingCycle,
        amount: checkoutAmount,
      })
      .catch(() => {});
  };

  if (!isOpen) return null;

  const activeSelectedPlan = paidPlans.find((p: any) => p.name === selectedPlanName) || paidPlans[0];
  const selectedPrice = activeSelectedPlan
    ? billingCycle === 'YEARLY'
      ? Number(activeSelectedPlan.yearlyPrice ?? activeSelectedPlan.price * 12)
      : Number(activeSelectedPlan.price)
    : 0;

  return (
    <>
      {!isHostedOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[100000] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={onClose}
        >
          <div
            className="bg-card border border-border rounded-3xl w-full max-w-4xl max-h-[90vh] shadow-2xl text-foreground my-auto flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-border px-5 py-4 sm:px-6 sm:py-5 shrink-0">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-wider mb-1">
                  <Sparkles className="w-3 h-3" /> Upgrade Subscription Plan
                </div>
                <h3 className="text-lg font-black tracking-tight">
                  {pendingInvoice ? 'Pay Pending Tier 4 Invoice' : 'Choose Your New Tier'}
                </h3>
                <p className="text-xs text-muted-foreground font-medium mt-0.5">
                  {pendingInvoice
                    ? 'Complete Authorize.Net checkout to settle your pending subscription balance.'
                    : 'Pay securely via Authorize.Net Accept Hosted — limits update immediately after payment.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
            {errorMsg && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-500 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {(loadingToken || confirming) && (
              <div className="py-10 flex flex-col items-center justify-center space-y-2 text-xs font-bold text-muted-foreground">
                <Loader2 className="w-7 h-7 animate-spin text-primary" />
                <span>{confirming ? 'Verifying Authorize.Net payment & upgrading limits...' : 'Preparing secure Authorize.Net checkout...'}</span>
              </div>
            )}

            {!pendingInvoice && !loadingToken && !confirming && !successMsg && (
              <>
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <div className="text-xs font-semibold text-muted-foreground">
                    Current Plan: <span className="font-extrabold text-foreground">{user?.planName || 'Free Trial'}</span>
                  </div>
                  <div className="inline-flex items-center bg-secondary p-1 rounded-xl border border-border">
                    <button
                      type="button"
                      onClick={() => setBillingCycle('MONTHLY')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${
                        billingCycle === 'MONTHLY' ? 'bg-primary text-white shadow' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Billed Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle('YEARLY')}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition flex items-center gap-1.5 ${
                        billingCycle === 'YEARLY' ? 'bg-primary text-white shadow' : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      <span>Billed Yearly</span>
                      <span className="text-[9px] bg-emerald-500 text-white px-1.5 py-0.5 rounded-full">Save up to 40%</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {paidPlans.map((p: any) => {
                    const isSelected = selectedPlanName === p.name;
                    const isYearly = billingCycle === 'YEARLY';
                    const monthlyDisplay = isYearly
                      ? Math.round((Number(p.yearlyPrice ?? p.price * 12) / 12) * 100) / 100
                      : Number(p.price);
                    const totalDue = isYearly ? Number(p.yearlyPrice ?? p.price * 12) : Number(p.price);
                    const isTier4 = String(p.name || '').toLowerCase().includes('tier 4') || Number(p.overagePricePerUnit || 0) > 0;
                    const propText = (p.maxProperties ?? 999999) >= 999999 ? 'Unlimited Properties' : `Up to ${p.maxProperties} Properties`;
                    const unitText = isTier4 ? `${p.maxUnits || 100} Units (+$${Number(p.overagePricePerUnit || 0.5).toFixed(2)}/unit >100)` : `Up to ${p.maxUnits} Units`;

                    return (
                      <div
                        key={p.id || p.name}
                        onClick={() => setSelectedPlanName(p.name)}
                        className={`cursor-pointer rounded-2xl p-4 border-2 flex flex-col justify-between transition ${
                          isSelected
                            ? 'border-primary bg-primary/5 ring-2 ring-primary/20 shadow-md'
                            : 'border-border bg-secondary/20 hover:border-primary/40'
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <h4 className="font-black text-sm">{p.name}</h4>
                            {user?.planName === p.name && (
                              <span className="text-[9px] font-black uppercase bg-emerald-500/15 text-emerald-600 px-1.5 py-0.5 rounded">
                                Current
                              </span>
                            )}
                          </div>
                          <div>
                            <span className="text-2xl font-black">${monthlyDisplay}</span>
                            <span className="text-[11px] text-muted-foreground font-semibold"> / mo</span>
                            {isYearly && (
                              <p className="text-[10px] font-bold text-primary mt-0.5">Billed ${totalDue} / year</p>
                            )}
                          </div>
                          <div className="pt-2 border-t border-border/60 space-y-1 text-[11px] font-bold">
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span>{propText}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span>{unitText}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            </div>

            {!pendingInvoice && !loadingToken && !confirming && !successMsg && (
              <div className="px-5 py-4 sm:px-6 border-t border-border bg-secondary/20 flex items-center justify-between flex-wrap gap-3 shrink-0">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-semibold">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>256-Bit Encrypted Authorize.Net Accept Hosted Checkout</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={onClose} className="h-10 text-xs font-bold">
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    disabled={!activeSelectedPlan || loadingToken}
                    onClick={() => startCheckout(activeSelectedPlan?.name)}
                    className="h-10 px-5 text-xs font-extrabold rounded-xl bg-primary text-white hover:bg-primary/90 flex items-center gap-1.5"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Proceed to Pay ${selectedPrice}</span>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      <AcceptHostedModal
        isOpen={isHostedOpen}
        onClose={handleHostedCancel}
        token={hostedToken}
        hostedUrl={hostedUrl}
        environment={hostedEnv}
        planName={checkoutPlanLabel}
        amount={checkoutAmount}
        onSuccess={handleHostedSuccess}
        onCancel={handleHostedCancel}
        onFailure={handleHostedFailure}
      />
    </>
  );
};

