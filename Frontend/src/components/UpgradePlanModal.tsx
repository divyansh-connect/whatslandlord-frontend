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
  mode?: 'renew' | 'switch';
  initialPlanName?: string;
  initialCycle?: 'MONTHLY' | 'YEARLY';
  pendingInvoice?: { id: string; amount: number; transactionId?: string; planType?: string } | null;
}

export const UpgradePlanModal: React.FC<UpgradePlanModalProps> = ({
  isOpen,
  onClose,
  onUpgraded,
  mode = 'switch',
  initialPlanName,
  initialCycle = 'YEARLY',
  pendingInvoice = null,
}) => {
  const queryClient = useQueryClient();
  const { user, updateUser } = useAuthStore();

  const [viewMode, setViewMode] = useState<'renew' | 'switch'>(mode);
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

  const { data: usageData } = useQuery({
    queryKey: ['upgrade-modal-usage'],
    queryFn: () => api.billing.getSubscription(),
    enabled: isOpen && !pendingInvoice,
  });
  const currentActiveProperties = Number(usageData?.currentProperties || 0);

  const paidPlans = (Array.isArray(plansData) ? plansData : []).filter(
    (p: any) => Number(p.price) > 0 && !String(p.name || '').toLowerCase().includes('trial') && !String(p.name || '').toLowerCase().includes('free')
  );

  const curPlanLower = String(user?.planName || '').trim().toLowerCase();
  const isTrialUser =
    !curPlanLower || curPlanLower.includes('trial') || curPlanLower.includes('free') || curPlanLower.includes('starter');

  const pickNonCurrentPlan = (list: any[]) => {
    const idx = list.findIndex((p: any) => String(p.name || '').trim().toLowerCase() === curPlanLower);
    if (idx >= 0 && list.length > 1) {
      return list[idx + 1 < list.length ? idx + 1 : 0];
    }
    return list[0];
  };

  useEffect(() => {
    if (isOpen) {
      setErrorMsg('');
      setSuccessMsg('');
      setBillingCycle(initialCycle);
      const effectiveMode: 'renew' | 'switch' = mode === 'renew' && !isTrialUser ? 'renew' : 'switch';
      setViewMode(effectiveMode);

      if (effectiveMode === 'renew') {
        setSelectedPlanName(initialPlanName || user?.planName || 'Tier 1');
      } else if (initialPlanName && (isTrialUser || initialPlanName.trim().toLowerCase() !== curPlanLower)) {
        setSelectedPlanName(initialPlanName);
      } else if (paidPlans.length > 0) {
        const suggested = isTrialUser ? paidPlans[0] : pickNonCurrentPlan(paidPlans);
        if (suggested?.name) setSelectedPlanName(suggested.name);
      }
    }
  }, [isOpen, initialPlanName, initialCycle, mode]);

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
      const targetPlan = planOverride || activeSelectedPlan?.name || selectedPlanName;
      if (planOverride) setSelectedPlanName(planOverride);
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
        ...(pendingInvoice ? { invoiceId: pendingInvoice.id } : { planName: activeSelectedPlan?.name || selectedPlanName, billingCycle }),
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

  const activeSelectedPlan =
    viewMode === 'renew'
      ? paidPlans.find((p: any) => String(p.name || '').trim().toLowerCase() === curPlanLower) ||
        paidPlans.find((p: any) => p.name === selectedPlanName) ||
        paidPlans[0]
      : paidPlans.find((p: any) => p.name === selectedPlanName) || (!isTrialUser ? pickNonCurrentPlan(paidPlans) : paidPlans[0]);
  const isSwitchDisabledCurrent =
    viewMode === 'switch' &&
    !isTrialUser &&
    String(activeSelectedPlan?.name || '').trim().toLowerCase() === curPlanLower;
  const isSelectedTier4 = String(activeSelectedPlan?.name || '').toLowerCase().includes('tier 4');
  const selectedMaxProps = activeSelectedPlan
    ? isSelectedTier4 && (activeSelectedPlan.maxProperties ?? 999999) >= 999999
      ? 200
      : Number(activeSelectedPlan.maxProperties ?? 999999)
    : 999999;
  const selectedExtraProps =
    selectedMaxProps < 999999 && currentActiveProperties > selectedMaxProps
      ? currentActiveProperties - selectedMaxProps
      : 0;
  const baseSelectedPrice = activeSelectedPlan
    ? billingCycle === 'YEARLY'
      ? Number(activeSelectedPlan.yearlyPrice ?? activeSelectedPlan.price * 12)
      : Number(activeSelectedPlan.price)
    : 0;
  const selectedPrice =
    billingCycle === 'MONTHLY' ? baseSelectedPrice + selectedExtraProps : baseSelectedPrice;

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
                  <Sparkles className="w-3 h-3" /> {pendingInvoice ? 'Pending Invoice' : viewMode === 'renew' ? 'Renew Active Plan' : 'Switch Subscription Plan'}
                </div>
                <h3 className="text-lg font-black tracking-tight">
                  {pendingInvoice
                    ? 'Pay Pending Subscription Invoice'
                    : viewMode === 'renew'
                    ? `Renew ${activeSelectedPlan?.name || user?.planName || 'Current Plan'}`
                    : 'Choose Your New Tier'}
                </h3>
                <p className="text-xs text-muted-foreground font-medium mt-0.5">
                  {pendingInvoice
                    ? 'Complete Authorize.Net checkout to settle your pending subscription balance.'
                    : viewMode === 'renew'
                    ? 'Renewing early extends your plan by 1 full cycle after your current expiry date — no days lost.'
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

                {viewMode === 'renew' && activeSelectedPlan ? (
                  (() => {
                    const p = activeSelectedPlan;
                    const isYearly = billingCycle === 'YEARLY';
                    const monthlyDisplay = isYearly
                      ? Math.round((Number(p.yearlyPrice ?? p.price * 12) / 12) * 100) / 100
                      : Number(p.price);
                    const totalDue = isYearly ? Number(p.yearlyPrice ?? p.price * 12) : Number(p.price);
                    const isTier4 = String(p.name || '').toLowerCase().includes('tier 4');
                    const propCap = isTier4 && (p.maxProperties ?? 999999) >= 999999 ? 200 : p.maxProperties ?? 10;
                    const unitCap = isTier4 && ((p.maxUnits ?? 200) === 100 || (p.maxUnits ?? 200) >= 999999) ? 200 : p.maxUnits ?? 10;
                    const propText = propCap >= 999999 ? 'Unlimited Properties' : `Up to ${propCap} Properties`;
                    const unitText = `Up to ${unitCap} Units`;

                    return (
                      <div className="space-y-4">
                        <div className="rounded-2xl p-5 border-2 border-primary bg-primary/5 ring-2 ring-primary/15 space-y-4">
                          <div className="flex items-start justify-between flex-wrap gap-3 border-b border-border/60 pb-3">
                            <div>
                              <span className="text-[10px] font-black uppercase bg-emerald-500/15 text-emerald-600 px-2 py-0.5 rounded">
                                Active Plan
                              </span>
                              <h4 className="font-black text-lg mt-1">{p.name}</h4>
                            </div>
                            <div className="text-right">
                              <span className="text-2xl font-black">${monthlyDisplay}</span>
                              <span className="text-xs text-muted-foreground font-semibold"> / mo</span>
                              {isYearly && (
                                <p className="text-[11px] font-bold text-primary">Billed ${totalDue} / year</p>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-bold">
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              <span>{propText}</span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                              <span>{unitText}</span>
                            </div>
                          </div>

                          {isTier4 && (
                            <p className="text-[11px] font-bold text-primary">
                              Above 200 properties/units? Email sales@whatslandlord.com
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between flex-wrap gap-3 rounded-2xl border border-border bg-secondary/30 px-4 py-3">
                          <span className="text-xs font-semibold text-muted-foreground">
                            Want to upgrade or downgrade to a different tier?
                          </span>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              const nextPlan = pickNonCurrentPlan(paidPlans);
                              if (nextPlan?.name) setSelectedPlanName(nextPlan.name);
                              setViewMode('switch');
                            }}
                            className="h-8 px-3.5 text-xs font-extrabold rounded-xl"
                          >
                            Switch Plan
                          </Button>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {paidPlans.map((p: any) => {
                      const isCurrentCard = !isTrialUser && String(p.name || '').trim().toLowerCase() === curPlanLower;
                      const isSelected = !isCurrentCard && selectedPlanName === p.name;
                      const isYearly = billingCycle === 'YEARLY';
                      const monthlyDisplay = isYearly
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
                        <div
                          key={p.id || p.name}
                          onClick={() => {
                            if (!isCurrentCard) setSelectedPlanName(p.name);
                          }}
                          aria-disabled={isCurrentCard}
                          className={`rounded-2xl p-4 border-2 flex flex-col justify-between transition ${
                            isCurrentCard
                              ? 'border-border bg-muted/40 opacity-55 cursor-not-allowed'
                              : isSelected
                              ? 'cursor-pointer border-primary bg-primary/5 ring-2 ring-primary/20 shadow-md'
                              : 'cursor-pointer border-border bg-secondary/20 hover:border-primary/40'
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <h4 className="font-black text-sm">{p.name}</h4>
                              {isCurrentCard && (
                                <span className="text-[9px] font-black uppercase bg-muted text-muted-foreground border border-border px-1.5 py-0.5 rounded">
                                  Current Plan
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
                              {isTier4 && (
                                <p className="text-[10px] font-bold text-primary pt-1">
                                  Above 200? Email sales@whatslandlord.com
                                </p>
                              )}
                              {!isCurrentCard && planExtraProps > 0 && (
                                <p className="text-[10px] font-bold text-amber-600 pt-1">
                                  +${planExtraProps}/mo ({planExtraProps} extra props)
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="pt-3 mt-3 border-t border-border/50">
                            <Button
                              type="button"
                              size="sm"
                              disabled={isCurrentCard}
                              variant={isCurrentCard ? 'outline' : isSelected ? 'default' : 'outline'}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isCurrentCard) setSelectedPlanName(p.name);
                              }}
                              className={`w-full h-8 text-[11px] font-extrabold rounded-xl ${
                                isCurrentCard ? 'opacity-60 cursor-not-allowed bg-muted text-muted-foreground' : ''
                              }`}
                            >
                              {isCurrentCard ? 'Current Plan' : isSelected ? 'Selected' : `Select ${p.name}`}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {selectedExtraProps > 0 && (
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Downgrade Note: You currently have <strong>{currentActiveProperties}</strong> active properties (tier limit: {selectedMaxProps}). Keeping {selectedExtraProps} extra {selectedExtraProps === 1 ? 'property' : 'properties'} adds <strong>${selectedExtraProps}/mo ($1/property)</strong>
                      {billingCycle === 'YEARLY'
                        ? ' — billed separately each month while the annual base is paid today.'
                        : ' — included in today’s monthly total.'}
                    </span>
                  </div>
                )}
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
                    disabled={!activeSelectedPlan || loadingToken || isSwitchDisabledCurrent}
                    onClick={() => startCheckout(activeSelectedPlan?.name)}
                    className="h-10 px-5 text-xs font-extrabold rounded-xl bg-primary text-white hover:bg-primary/90 flex items-center gap-1.5"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>{viewMode === 'renew' ? `Renew & Pay $${selectedPrice}` : `Proceed to Pay $${selectedPrice}`}</span>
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

