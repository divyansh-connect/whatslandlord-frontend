import React from 'react';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Sparkles, RefreshCw, Zap } from 'lucide-react';

interface BillingCardProps {
  subscription: {
    planName: string;
    price: number;
    billingCycle: string;
    nextInvoice: string;
    usageLimit: string;
    paymentMethod: string;
    currentProperties?: number;
    maxProperties?: number;
    currentUnits?: number;
    maxUnits?: number;
    isTier4?: boolean;
    extraProperties?: number;
    extraUnits?: number;
    monthlyOverageAmount?: number;
  };
  onPrimaryAction?: () => void;
  primaryActionLabel?: string;
  primaryActionHint?: string;
}

export const BillingCard: React.FC<BillingCardProps> = ({
  subscription,
  onPrimaryAction,
  primaryActionLabel,
  primaryActionHint,
}) => {
  const isYearly = String(subscription.billingCycle || '').toLowerCase().includes('annual') || String(subscription.billingCycle || '').toLowerCase().includes('year');
  const isTrial = Number(subscription.price) === 0;
  const priceSuffix = isTrial ? '14-Day Free Trial' : isYearly ? 'per year' : 'per month';
  const propMaxText =
    subscription.maxProperties !== undefined
      ? subscription.maxProperties >= 999999
        ? 'Unlimited'
        : subscription.maxProperties
      : null;
  const unitMaxText =
    subscription.maxUnits !== undefined
      ? subscription.maxUnits >= 999999
        ? 'Unlimited'
        : subscription.maxUnits
      : null;
  const hasExtraPropCharge = Number(subscription.extraProperties || 0) > 0;

  return (
    <Card className="p-6 border border-border bg-card space-y-6 shadow-sm">
      <div className="flex justify-between items-start border-b border-border pb-4">
        <div>
          <span className="text-[10px] font-extrabold uppercase bg-emerald-500/10 text-emerald-600 px-1.5 py-0.5 rounded mr-2">
            Active Plan
          </span>
          <h3 className="font-extrabold text-base text-foreground mt-1 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-primary" /> {subscription.planName}
          </h3>
        </div>
        <div className="text-right">
          <p className="text-2xl font-black text-foreground">${subscription.price}</p>
          <span className="text-[10px] text-muted-foreground font-semibold">{priceSuffix}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-semibold text-muted-foreground">
        <div className="p-3 bg-secondary/15 rounded-xl border border-border space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">Billing Cycle</span>
          <p className="text-foreground font-bold">{subscription.billingCycle}</p>
        </div>
        <div className="p-3 bg-secondary/15 rounded-xl border border-border space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">Next Renewal / Expiry</span>
          <p className="text-foreground font-bold">{subscription.nextInvoice || '—'}</p>
        </div>
        <div className="p-3 bg-secondary/15 rounded-xl border border-border space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">Portfolio Limits & Usage</span>
          <p className="text-foreground font-bold">{subscription.usageLimit}</p>
          {propMaxText !== null && unitMaxText !== null && (
            <p className="text-[11px] text-primary font-bold">
              Used: {subscription.currentProperties ?? 0} / {propMaxText} Properties • {subscription.currentUnits ?? 0} / {unitMaxText} Units
            </p>
          )}
        </div>
        <div className="p-3 bg-secondary/15 rounded-xl border border-border space-y-1">
          <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
            {hasExtraPropCharge ? 'Extra Property Charge ($1/mo)' : 'Payment Method'}
          </span>
          {hasExtraPropCharge ? (
            <p className="text-foreground font-bold">
              {subscription.extraProperties} extra properties × $1 ={' '}
              <span className="text-primary">${(subscription.monthlyOverageAmount || 0).toFixed(2)}/mo</span>
            </p>
          ) : (
            <p className="text-foreground font-bold">{subscription.paymentMethod}</p>
          )}
        </div>
      </div>

      {onPrimaryAction && primaryActionLabel && (
        <div className="pt-4 border-t border-border flex items-center justify-between flex-wrap gap-3">
          <p className="text-xs text-muted-foreground font-semibold">
            {primaryActionHint || (isTrial ? 'Upgrade anytime to unlock higher limits.' : 'Early renewal extends your plan after the current period ends.')}
          </p>
          <Button
            type="button"
            onClick={onPrimaryAction}
            className="bg-primary hover:bg-primary/90 text-white font-extrabold text-xs h-9 px-4 rounded-xl flex items-center gap-1.5"
          >
            {isTrial ? <Zap className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>{primaryActionLabel}</span>
          </Button>
        </div>
      )}
    </Card>
  );
};
export default BillingCard;
