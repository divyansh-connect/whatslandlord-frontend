import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldAlert, Zap, X, CheckCircle2 } from 'lucide-react';
import { Button } from './ui/Button';
import { useAuthStore } from '../store/useStore';
import { UpgradePlanModal } from './UpgradePlanModal';

interface PlanLimitReachedModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpgrade?: () => void;
  onUpgraded?: () => void;
  title?: string;
  message?: string;
  limitType?: 'properties' | 'units';
  currentPlan?: string;
  maxLimit?: number;
}

export const PlanLimitReachedModal: React.FC<PlanLimitReachedModalProps> = ({
  isOpen,
  onClose,
  onUpgrade,
  onUpgraded,
  title = 'Subscription Plan Limit Reached',
  message,
  limitType = 'properties',
  currentPlan,
  maxLimit,
}) => {
  const { user } = useAuthStore();
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  if (!isOpen && !showUpgradeModal) return null;

  const resolvedPlan = currentPlan || user?.planName || 'Free Trial';
  const isTier4 = String(resolvedPlan).toLowerCase().includes('tier 4');
  const userMaxProp = (user as any)?.maxProperties;
  const userMaxUnits = (user as any)?.maxUnits;
  const rawLimit =
    maxLimit !== undefined
      ? maxLimit
      : limitType === 'properties'
      ? userMaxProp ?? (isTier4 ? 200 : 10)
      : userMaxUnits ?? (isTier4 ? 200 : 10);
  const resolvedLimit = isTier4 && (rawLimit >= 999999 || (limitType === 'units' && rawLimit === 100)) ? 200 : rawLimit;
  const limitDisplay = resolvedLimit >= 999999 ? 'Unlimited' : `${resolvedLimit} Max`;

  const defaultMessage = isTier4
    ? `Your current subscription plan (${resolvedPlan}) permits up to ${resolvedLimit} ${limitType}. Any portfolio above 200 properties/units — please email us at sales@whatslandlord.com.`
    : `Your current subscription plan (${resolvedPlan}) permits up to ${resolvedLimit} ${limitType}. To add or restore more ${limitType}, please upgrade your subscription plan.`;

  const handleUpgradeClick = () => {
    if (onUpgrade) {
      onUpgrade();
      return;
    }
    setShowUpgradeModal(true);
  };

  return (
    <>
      {isOpen && !showUpgradeModal && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[99999] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={onClose}
        >
          <div
            className="bg-card border border-amber-500/30 rounded-3xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto my-auto shadow-2xl space-y-5 text-left text-foreground animate-in fade-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start">
              <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/20 text-amber-500 rounded-2xl flex items-center justify-center shadow-sm">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg transition"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="px-2.5 py-0.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase rounded-full border border-amber-500/20">
                Action Restricted
              </span>
              <h3 className="text-lg font-black tracking-tight text-foreground">
                {title}
              </h3>
              <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
                {message || defaultMessage}
              </p>
            </div>

            <div className="bg-secondary/70 border rounded-2xl p-3.5 text-xs font-semibold space-y-2">
              <div className="flex justify-between items-center text-muted-foreground">
                <span>Current Active Plan:</span>
                <span className="font-bold text-foreground">{resolvedPlan}</span>
              </div>
              <div className="flex justify-between items-center text-muted-foreground">
                <span>Maximum Permitted {limitType === 'properties' ? 'Properties' : 'Units'}:</span>
                <span className="font-mono font-extrabold text-amber-600 dark:text-amber-400">{limitDisplay}</span>
              </div>
              <div className="flex items-center gap-1.5 pt-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Your entered form data stays safe — upgrade and save right away.</span>
              </div>
            </div>

            <div className="pt-2 border-t flex justify-end space-x-2">
              <Button type="button" variant="outline" onClick={onClose} className="h-10 text-xs font-bold">
                Close
              </Button>
              <Button
                type="button"
                onClick={handleUpgradeClick}
                className="bg-primary hover:bg-primary/95 text-white font-extrabold h-10 px-5 text-xs rounded-xl flex items-center gap-1.5 shadow-md shadow-primary/20"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Upgrade Plan</span>
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <UpgradePlanModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        onUpgraded={() => {
          setShowUpgradeModal(false);
          onClose();
          onUpgraded?.();
        }}
      />
    </>
  );
};
