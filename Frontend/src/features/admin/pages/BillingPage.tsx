import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '../../../api';
import { useAuthStore } from '../../../store/useStore';
import { PageHeader } from '../../../components/PageHeader';
import { BillingCard } from '../components/BillingCard';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { UpgradePlanModal } from '../../../components/UpgradePlanModal';
import { Check, Sparkles, Zap, Building2, AlertCircle } from 'lucide-react';

export const BillingPage: React.FC = () => {
  const { user } = useAuthStore();
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('YEARLY');
  const [modalCycle, setModalCycle] = useState<'MONTHLY' | 'YEARLY'>('YEARLY');
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalMode, setUpgradeModalMode] = useState<'renew' | 'switch'>('switch');
  const [upgradeTargetPlan, setUpgradeTargetPlan] = useState<string | undefined>(undefined);
  const [pendingInvoiceToPay, setPendingInvoiceToPay] = useState<any>(null);

  const { data: apiSubscription, isLoading, refetch: refetchBilling } = useQuery({
    queryKey: ['admin-billing-sub'],
    queryFn: () => api.billing.getSubscription(),
  });

  const { data: plansData } = useQuery({
    queryKey: ['available-plans'],
    queryFn: () => api.plans.getPublic(),
  });

  const rawPlans = Array.isArray(plansData) ? plansData : [];
  const availablePlans = rawPlans.filter(
    (p: any) => Number(p.price) > 0 && !String(p.name || '').toLowerCase().includes('free') && !String(p.name || '').toLowerCase().includes('trial')
  );

  const defaultPrice = user?.planType === 'FREE_TRIAL' ? 0 : user?.planType === 'YEARLY' ? 120 : 15;
  const activePlan = {
    planName: apiSubscription?.planName || user?.planName || 'Tier 1',
    price: apiSubscription?.price !== undefined ? apiSubscription.price : defaultPrice,
    billingCycle: apiSubscription?.billingCycle || (user?.planType === 'YEARLY' ? 'Annual' : user?.planType === 'FREE_TRIAL' ? '14-Day Free Trial' : 'Monthly'),
    nextInvoice: apiSubscription?.nextInvoice ? String(apiSubscription.nextInvoice).split('T')[0] : '—',
    usageLimit: apiSubscription?.usageLimit || 'Up to 10 Properties • 10 Units',
    paymentMethod: apiSubscription?.paymentMethod || 'Authorize.Net Hosted Gateway',
    currentProperties: apiSubscription?.currentProperties,
    maxProperties: apiSubscription?.maxProperties,
    currentUnits: apiSubscription?.currentUnits,
    maxUnits: apiSubscription?.maxUnits,
    isTier4: apiSubscription?.isTier4,
    extraProperties: apiSubscription?.extraProperties ?? 0,
    extraUnits: apiSubscription?.extraUnits,
    monthlyOverageAmount: apiSubscription?.monthlyOverageAmount ?? 0,
  };

  const pendingInvoices: any[] = Array.isArray(apiSubscription?.pendingInvoices) ? apiSubscription.pendingInvoices : [];
  const isCurrentTrial =
    Number(activePlan.price) === 0 ||
    String(activePlan.billingCycle || '').toLowerCase().includes('trial') ||
    String(activePlan.planName || '').toLowerCase().includes('free') ||
    String(activePlan.planName || '').toLowerCase().includes('trial') ||
    String(activePlan.planName || '').toLowerCase().includes('starter');
  const isCurrentYearly =
    String(activePlan.billingCycle || '').toLowerCase().includes('annual') ||
    String(activePlan.billingCycle || '').toLowerCase().includes('year');
  const activeTierMonthlyBase = Number(apiSubscription?.monthlyBasePrice ?? activePlan.price ?? 15);
  const topCardActionLabel =
    pendingInvoices.length > 0
      ? `Pay Due Invoice ($${Number(pendingInvoices[0].amount || 0).toFixed(2)})`
      : isCurrentTrial
      ? 'Upgrade Plan'
      : !isCurrentYearly && Number(activePlan.monthlyOverageAmount || 0) > 0
      ? `Renew ${activePlan.planName} ($${(activeTierMonthlyBase + Number(activePlan.monthlyOverageAmount || 0)).toFixed(2)})`
      : `Renew ${activePlan.planName} ($${activePlan.price}${isCurrentYearly ? '/yr' : '/mo'})`;
  const topCardHint =
    pendingInvoices.length > 0
      ? 'Settle your pending subscription / extra-property invoice to keep billing current.'
      : isCurrentTrial
      ? 'Choose a paid tier to continue uninterrupted access.'
      : 'Renewing early adds 1 full cycle after your current expiry date — no days lost.';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription Billing"
        description="View your active tier limits, real-time usage, extra-property charges, and upgrade anytime via Authorize.Net."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Admin' }, { label: 'Billing' }]}
      />

      {isLoading ? (
        <div className="h-40 flex items-center justify-center text-muted-foreground">Loading billing details...</div>
      ) : (
        <div className="space-y-8">
          {/* Pending Cycle / Extra-Property Invoices Banner */}
          {pendingInvoices.length > 0 && (
            <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-start gap-2.5 text-xs">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-foreground">
                    Pending Subscription / Extra-Property Invoice (${Number(pendingInvoices[0].amount || 0).toFixed(2)})
                  </p>
                  <p className="text-muted-foreground font-medium mt-0.5">
                    Due: {String(pendingInvoices[0].dueDate || '').split('T')[0]} • Live active properties synchronized automatically.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => {
                  setUpgradeTargetPlan(undefined);
                  setPendingInvoiceToPay(pendingInvoices[0]);
                  setUpgradeModalOpen(true);
                }}
                className="bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs h-9 px-4 rounded-xl"
              >
                Pay ${Number(pendingInvoices[0].amount || 0).toFixed(2)} Now
              </Button>
            </div>
          )}

          {/* Top: Active Plan Detail */}
          <div className="max-w-4xl">
            <h3 className="font-bold text-sm text-foreground mb-3">Current Company Active Subscription</h3>
            <BillingCard
              subscription={activePlan}
              primaryActionLabel={topCardActionLabel}
              primaryActionHint={topCardHint}
              onPrimaryAction={() => {
                if (pendingInvoices.length > 0) {
                  setUpgradeTargetPlan(undefined);
                  setPendingInvoiceToPay(pendingInvoices[0]);
                  setUpgradeModalOpen(true);
                  return;
                }
                setPendingInvoiceToPay(null);
                if (isCurrentTrial) {
                  setUpgradeModalMode('switch');
                  setModalCycle('YEARLY');
                  setUpgradeTargetPlan(availablePlans[0]?.name || 'Tier 1');
                } else {
                  setUpgradeModalMode('renew');
                  setModalCycle(isCurrentYearly ? 'YEARLY' : 'MONTHLY');
                  setUpgradeTargetPlan(activePlan.planName);
                }
                setUpgradeModalOpen(true);
              }}
            />
          </div>

          {/* Bottom: Dynamic Subscription Tiers */}
          <div className="space-y-4 pt-4 border-t border-border">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-primary" /> Available Subscription Tiers
              </h3>

              <div className="inline-flex items-center bg-secondary p-1 rounded-xl border border-border">
                <button
                  type="button"
                  onClick={() => setBillingCycle('MONTHLY')}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition ${
                    billingCycle === 'MONTHLY' ? 'bg-primary text-white shadow' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle('YEARLY')}
                  className={`px-3 py-1 rounded-lg text-xs font-extrabold transition ${
                    billingCycle === 'YEARLY' ? 'bg-primary text-white shadow' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Yearly (Save up to 40%)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {availablePlans.map((p: any) => {
                const isActive = activePlan.planName.toLowerCase() === String(p.name || '').toLowerCase();
                const isYearly = billingCycle === 'YEARLY';
                const displayMonthly = isYearly
                  ? Math.round((Number(p.yearlyPrice ?? p.price * 12) / 12) * 100) / 100
                  : Number(p.price);
                const annualTotal = Number(p.yearlyPrice ?? p.price * 12);
                const isTier4 = String(p.name || '').toLowerCase().includes('tier 4');
                const propCap = isTier4 && (p.maxProperties ?? 999999) >= 999999 ? 200 : p.maxProperties ?? 10;
                const unitCap = isTier4 && ((p.maxUnits ?? 200) === 100 || (p.maxUnits ?? 200) >= 999999) ? 200 : p.maxUnits ?? 10;
                const propText = propCap >= 999999 ? 'Unlimited Properties' : `Up to ${propCap} Properties`;
                const unitText = `Up to ${unitCap} Units`;
                const downgradeExtra =
                  !isActive && propCap < 999999 && Number(activePlan.currentProperties || 0) > propCap
                    ? Number(activePlan.currentProperties || 0) - propCap
                    : 0;
                const featuresList =
                  typeof p.features === 'string'
                    ? p.features.split(',').map((f: string) => f.trim()).filter(Boolean).slice(0, 6)
                    : Array.isArray(p.features)
                    ? p.features.slice(0, 6)
                    : [];

                return (
                  <Card
                    key={p.id || p.name}
                    className={`p-5 border bg-card flex flex-col justify-between space-y-4 transition ${
                      isActive ? 'border-primary ring-2 ring-primary/20 bg-primary/5 shadow-md' : 'border-border hover:border-primary/40'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex justify-between items-start border-b border-border pb-3">
                        <div>
                          <span className="text-foreground font-extrabold text-sm">{p.name}</span>
                          {isActive && (
                            <span className="block text-[9px] bg-primary text-primary-foreground font-black px-1.5 py-0.5 rounded mt-1 uppercase w-max">
                              Active Plan
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="text-lg font-black text-foreground">${displayMonthly}</span>
                          <span className="text-[10px] text-muted-foreground block font-semibold">
                            {isYearly ? `/mo ($${annualTotal}/yr)` : '/month'}
                          </span>
                        </div>
                      </div>

                      <div className="rounded-xl bg-secondary/40 border border-border p-2.5 text-[11px] font-bold space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>{propText}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>{unitText}</span>
                        </div>
                        {isTier4 && (
                          <p className="text-[10px] font-bold text-primary pt-1 border-t border-border/60">
                            Above 200? Email sales@whatslandlord.com
                          </p>
                        )}
                        {downgradeExtra > 0 && (
                          <p className="text-[10px] font-bold text-amber-600 pt-1 border-t border-border/60">
                            Downgrade: +${downgradeExtra}/mo ({downgradeExtra} extra props)
                          </p>
                        )}
                      </div>

                      <ul className="text-xs text-muted-foreground font-semibold list-none space-y-1.5">
                        {featuresList.map((f: string, idx: number) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Button
                      type="button"
                      variant={isActive ? 'outline' : 'default'}
                      disabled={isActive}
                      onClick={() => {
                        setPendingInvoiceToPay(null);
                        setUpgradeModalMode('switch');
                        setModalCycle(billingCycle);
                        setUpgradeTargetPlan(p.name);
                        setUpgradeModalOpen(true);
                      }}
                      className={`w-full h-9 text-xs font-extrabold rounded-xl ${
                        isActive ? 'bg-muted text-muted-foreground border-border opacity-60 cursor-not-allowed' : ''
                      }`}
                    >
                      {isActive ? 'Current Active Plan' : `Select ${p.name}`}
                    </Button>
                  </Card>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <UpgradePlanModal
        isOpen={upgradeModalOpen}
        onClose={() => {
          setUpgradeModalOpen(false);
          setPendingInvoiceToPay(null);
        }}
        mode={upgradeModalMode}
        initialPlanName={upgradeTargetPlan}
        initialCycle={modalCycle}
        pendingInvoice={pendingInvoiceToPay}
        onUpgraded={() => {
          refetchBilling();
        }}
      />
    </div>
  );
};
export default BillingPage;
