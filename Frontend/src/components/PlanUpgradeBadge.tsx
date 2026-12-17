import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, ArrowRight, Crown } from 'lucide-react';
import { useAuthStore } from '../store/useStore';

interface PlanUpgradeBadgeProps {
  onNavigateToPlans: () => void;
  currentPath?: string;
  variant?: 'dashboard' | 'landing';
  isExternalMenuOpen?: boolean;
  onToggleOpen?: (open: boolean) => void;
}

export function getPlanUpgradeMeta(planName?: string | null, maxUnits?: number) {
  const raw = String(planName || 'Free Trial').trim();
  const lower = raw.toLowerCase();

  if (lower.includes('tier 4') || lower.includes('enterprise')) {
    return {
      pillText: 'Tier 4 Plan',
      planLabel: 'Tier 4 (100+ Units)',
      message: "You're currently on the Tier 4 Plan. Manage your billing or unit overage anytime.",
      ctaLabel: 'Manage Billing',
      isTopTier: true,
    };
  }

  if (lower.includes('tier 3')) {
    return {
      pillText: 'Tier 3 · Upgrade',
      planLabel: 'Tier 3 (100-Unit Plan)',
      message: "You're currently on the 100-Unit Plan (Tier 3). Would you like to upgrade to Tier 4?",
      ctaLabel: 'Upgrade to Tier 4',
      isTopTier: false,
    };
  }

  if (lower.includes('tier 2')) {
    return {
      pillText: 'Tier 2 · Upgrade',
      planLabel: 'Tier 2 (50-Unit Plan)',
      message: "You're currently on the 50-Unit Plan (Tier 2). Would you like to upgrade to Tier 3?",
      ctaLabel: 'Upgrade to Tier 3',
      isTopTier: false,
    };
  }

  if (lower.includes('tier 1') || (!lower.includes('trial') && !lower.includes('free') && (maxUnits ?? 10) <= 10)) {
    return {
      pillText: '10-Unit Plan · Upgrade',
      planLabel: 'Tier 1 (10-Unit Plan)',
      message: "You're currently on the 10-Unit Plan (Tier 1). Would you like to upgrade to Tier 2?",
      ctaLabel: 'Upgrade to Tier 2',
      isTopTier: false,
    };
  }

  return {
    pillText: 'Free Trial · Upgrade',
    planLabel: 'Free Trial (14 Days)',
    message: "You're currently on a Free Trial. Would you like to upgrade?",
    ctaLabel: 'Upgrade Plan',
    isTopTier: false,
  };
}

export const PlanUpgradeBadge: React.FC<PlanUpgradeBadgeProps> = ({
  onNavigateToPlans,
  currentPath = '',
  variant = 'dashboard',
  isExternalMenuOpen = false,
  onToggleOpen,
}) => {
  const { user } = useAuthStore();
  const containerRef = useRef<HTMLDivElement>(null);

  const isPrimary = (user as any)?.isPrimary;
  const isEligible = Boolean(
    user &&
      user.role !== 'Super Admin' &&
      user.role !== 'Owner' &&
      user.role !== 'Tenant' &&
      user.role !== 'Maintenance Staff' &&
      user.role !== 'Staff' &&
      user.role !== 'Co-Manager' &&
      isPrimary !== false
  );

  const dismissKey = user?.id ? `wl_plan_popup_dismissed_${user.id}` : 'wl_plan_popup_dismissed';
  const [isOpen, setIsOpen] = useState<boolean>(() => {
    if (!isEligible || currentPath === '/admin/billing') return false;
    try {
      return sessionStorage.getItem(dismissKey) !== '1';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    if (currentPath === '/admin/billing' || isExternalMenuOpen) {
      setIsOpen(false);
    }
  }, [currentPath, isExternalMenuOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  if (!isEligible) return null;

  const meta = getPlanUpgradeMeta(user?.planName, (user as any)?.maxUnits);

  const handleDismiss = () => {
    setIsOpen(false);
    onToggleOpen?.(false);
    try {
      sessionStorage.setItem(dismissKey, '1');
    } catch {}
  };

  const handleToggle = () => {
    const next = !isOpen;
    setIsOpen(next);
    onToggleOpen?.(next);
  };

  const handleAction = () => {
    handleDismiss();
    onNavigateToPlans();
  };

  const isLanding = variant === 'landing';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        title={`Current Plan: ${meta.planLabel}`}
        className={
          isLanding
            ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-xs font-bold transition'
            : 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/15 border border-primary/25 text-primary text-[11px] sm:text-xs font-bold transition'
        }
      >
        <Sparkles className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline max-w-[165px] truncate">{meta.pillText}</span>
        <span className="sm:hidden">Plan</span>
      </button>

      {isOpen && (
        <div
          className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-12 z-50 w-[calc(100vw-1.5rem)] sm:w-80 rounded-2xl border border-border bg-card text-foreground shadow-2xl p-4 space-y-3 animate-fade-in"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <span className="block text-[10px] font-extrabold uppercase tracking-wider text-muted-foreground">
                  Current Plan
                </span>
                <span className="text-xs font-black text-foreground">{meta.planLabel}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition"
              aria-label="Close plan reminder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-muted-foreground font-semibold leading-relaxed">
            {meta.message}
          </p>

          <button
            type="button"
            onClick={handleAction}
            className="w-full py-2.5 px-3.5 rounded-xl bg-primary hover:bg-primary/90 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-sm transition"
          >
            <span>{meta.ctaLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

