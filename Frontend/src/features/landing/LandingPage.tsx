import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '../../components/ui/Button';
import { 
  Sparkles, Building2, Check, ArrowRight, Shield, Zap, 
  Sun, Moon, Loader2, CreditCard, Lock, CheckCircle2,
  User, LayoutDashboard, LogOut
} from 'lucide-react';
import { useAuthStore, useThemeStore } from '../../store/useStore';
import api from '../../api';
import { AcceptHostedModal } from '../../components/AcceptHostedModal';
import { PlanUpgradeBadge } from '../../components/PlanUpgradeBadge';

interface LandingPageProps {
  navigate: (path: string) => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({ navigate }) => {
  const { theme, toggleTheme } = useThemeStore();
  const { user, isAuthenticated, login, logout } = useAuthStore();

  const getDashboardPath = (role?: string) => {
    if (role === 'Owner') return '/owner';
    if (role === 'Tenant') return '/tenant';
    if (role === 'Maintenance Staff' || role === 'Staff') return '/staff/dashboard';
    return '/';
  };

  const { data: dbPlans = [] } = useQuery({
    queryKey: ['public-plans-landing'],
    queryFn: () => api.plans.getPublic(),
  });

  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('YEARLY');

  const standardCardFeatures = [
    'PROPERTY MANAGEMENT',
    'TENANT MANAGEMENT',
    'RENT & PAYMENTS',
    'MAINTENANCE MANAGEMENT',
    'VENDOR MANAGEMENT',
    'COMMUNICATION',
    'PAYMENTS MADE EASY',
  ];

  const defaultPlans = [
    {
      name: 'Free Trial',
      price: 0,
      yearlyPrice: 0,
      overagePricePerUnit: 0,
      maxProperties: 10,
      maxUnits: 10,
      billingCycle: '14 Days Free',
      badge: 'Free Trial',
      popular: false,
      features: standardCardFeatures,
    },
    {
      name: 'Tier 1',
      price: 15,
      yearlyPrice: 120,
      overagePricePerUnit: 0,
      maxProperties: 10,
      maxUnits: 10,
      billingCycle: 'Monthly / Annual',
      badge: 'Most Popular',
      popular: true,
      features: standardCardFeatures,
    },
    {
      name: 'Tier 2',
      price: 25,
      yearlyPrice: 180,
      overagePricePerUnit: 0,
      maxProperties: 50,
      maxUnits: 50,
      billingCycle: 'Monthly / Annual',
      badge: 'Growing Portfolios',
      popular: false,
      features: standardCardFeatures,
    },
    {
      name: 'Tier 3',
      price: 50,
      yearlyPrice: 360,
      overagePricePerUnit: 0,
      maxProperties: 100,
      maxUnits: 100,
      billingCycle: 'Monthly / Annual',
      badge: 'Large Portfolios',
      popular: false,
      features: standardCardFeatures,
    },
    {
      name: 'Tier 4',
      price: 100,
      yearlyPrice: 900,
      overagePricePerUnit: 0,
      maxProperties: 200,
      maxUnits: 200,
      billingCycle: 'Monthly / Annual',
      badge: 'Enterprise Scale',
      popular: false,
      features: standardCardFeatures,
    },
  ];

  const displayPlans = (dbPlans.length > 0 ? dbPlans : defaultPlans).map((p: any, idx: number) => {
    const isTrial = Number(p.price) === 0 || String(p.name || '').toLowerCase().includes('trial') || String(p.name || '').toLowerCase().includes('free');
    const isTier1 = String(p.name || '').toLowerCase().includes('tier 1');
    const isTier2 = String(p.name || '').toLowerCase().includes('tier 2');
    const isTier3 = String(p.name || '').toLowerCase().includes('tier 3');
    const isTier4 = String(p.name || '').toLowerCase().includes('tier 4');
    const monthlyPrice = Number(p.price || 0);
    const yearlyTotal = Number(p.yearlyPrice ?? (monthlyPrice > 0 ? monthlyPrice * 12 : 0));
    const parsedFeatures =
      typeof p.features === 'string' && p.features.trim().length > 0
        ? p.features.split(',').map((f: string) => f.trim()).filter(Boolean)
        : standardCardFeatures;

    return {
      name: p.name,
      isTrial,
      isTier4,
      price: monthlyPrice,
      yearlyPrice: yearlyTotal,
      overagePricePerUnit: 0,
      maxProperties: isTier4 && (p.maxProperties ?? 999999) >= 999999 ? 200 : p.maxProperties ?? 10,
      maxUnits: isTier4 && ((p.maxUnits ?? 200) === 100 || (p.maxUnits ?? 200) >= 999999) ? 200 : p.maxUnits ?? 10,
      badge: isTrial ? 'Free Trial' : isTier1 ? 'Most Popular' : isTier2 ? 'Growing Portfolios' : isTier3 ? 'Large Portfolios' : isTier4 ? 'Enterprise Scale' : idx === 1 ? 'Most Popular' : 'Plan',
      popular: isTier1,
      features: parsedFeatures.slice(0, 7),
    };
  });

  const [activeCardIndex, setActiveCardIndex] = useState<number>(1);
  const [selectedCheckoutPlan, setSelectedCheckoutPlan] = useState<{ name: string; price: number; billingCycle: 'FREE_TRIAL' | 'MONTHLY' | 'YEARLY' } | null>(null);

  const [checkoutStep, setCheckoutStep] = useState<'form' | 'loading' | 'success'>('form');
  const [redirectTarget, setRedirectTarget] = useState<'/' | '/login'>('/login');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [formError, setFormError] = useState('');

  const handleCloseModal = () => {
    setSelectedCheckoutPlan(null);
    setCompanyName('');
    setFullName('');
    setEmail('');
    setPassword('');
    setPhone('');
    setAddress('');
    setFormError('');
    setCheckoutStep('form');
  };

  // Authorize.Net Accept Hosted Modal States
  const [isHostedModalOpen, setIsHostedModalOpen] = useState(false);
  const [hostedToken, setHostedToken] = useState('');
  const [hostedUrl, setHostedUrl] = useState('');
  const [hostedEnvironment, setHostedEnvironment] = useState('');
  const [paymentAttemptId, setPaymentAttemptId] = useState('');

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!companyName.trim() || !fullName.trim() || !email.trim() || !phone.trim() || !address.trim() || !password) {
      setFormError('Please fill in all required fields including phone number and address.');
      return;
    }
    setCheckoutStep('loading');
    try {
      if (selectedCheckoutPlan?.price === 0 || selectedCheckoutPlan?.name?.toLowerCase().includes('trial') || selectedCheckoutPlan?.name?.toLowerCase().includes('free')) {
        // Direct registration for Free Trial ($0)
        await api.auth.register({
          name: companyName.trim(),
          contactName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          password,
          planName: selectedCheckoutPlan?.name || 'Free Trial',
          billingCycle: 'FREE_TRIAL',
          price: 0,
        });
        let loggedIn = false;
        try {
          await login(email.trim(), password);
          loggedIn = true;
        } catch {
          loggedIn = false;
        }
        setRedirectTarget(loggedIn ? '/' : '/login');
        setCheckoutStep('success');
        setTimeout(() => {
          setSelectedCheckoutPlan(null);
          setCheckoutStep('form');
          setFullName('');
          setCompanyName('');
          setEmail('');
          setPassword('');
          setPhone('');
          setAddress('');
          navigate(loggedIn ? '/' : '/login');
        }, 1200);
        return;
      }

      // 1. Request Hosted Token from Backend for Paid Plans
      const selectedPlanLabel = selectedCheckoutPlan?.name || 'Tier 1';
      const selectedCycle = selectedCheckoutPlan?.billingCycle || billingCycle;
      const hostedData = await api.auth.createHostedPayment({
        amount: selectedCheckoutPlan?.price || 15,
        planName: selectedPlanLabel,
        billingCycle: selectedCycle,
        description: `SaaS Plan Subscription (${selectedPlanLabel} - ${selectedCycle}) for ${companyName.trim()}`,
        email: email.trim(),
        companyName: companyName.trim(),
        contactName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
      });

      if (hostedData && hostedData.token) {
        setHostedToken(hostedData.token);
        if (hostedData.hostedUrl) setHostedUrl(hostedData.hostedUrl);
        setHostedEnvironment(hostedData.environment || '');
        setPaymentAttemptId(hostedData.paymentAttemptId || '');
        setCheckoutStep('form');
        setIsHostedModalOpen(true);
      } else {
        throw new Error('Failed to obtain Authorize.Net hosted payment token.');
      }
    } catch (err: any) {
      setCheckoutStep('form');
      setFormError(err?.response?.data?.message || err.message || 'Payment initiation failed. Please try again.');
    }
  };

  const handleHostedSuccess = async (txData: { transactionId: string; authCode?: string }) => {
    setIsHostedModalOpen(false);
    setCheckoutStep('loading');
    try {
      // 2. Complete Account Registration & Activation ONLY after verified payment
      await api.auth.register({
        name: companyName.trim(),
        contactName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        address: address.trim(),
        password,
        planName: selectedCheckoutPlan?.name || 'Tier 1',
        billingCycle: selectedCheckoutPlan?.billingCycle || billingCycle,
        price: selectedCheckoutPlan?.price || 15,
        transactionId: txData.transactionId,
        authCode: txData.authCode,
        paymentAttemptId: paymentAttemptId || undefined,
      });
      let loggedIn = false;
      try {
        await login(email.trim(), password);
        loggedIn = true;
      } catch {
        loggedIn = false;
      }
      setRedirectTarget(loggedIn ? '/' : '/login');
      setCheckoutStep('success');
      setTimeout(() => {
        setSelectedCheckoutPlan(null);
        setCheckoutStep('form');
        setFullName('');
        setCompanyName('');
        setEmail('');
        setPassword('');
        setPhone('');
        setAddress('');
        setPaymentAttemptId('');
        navigate(loggedIn ? '/' : '/login');
      }, 1200);
    } catch (err: any) {
      setCheckoutStep('form');
      setFormError(err?.response?.data?.message || err?.message || 'Payment verification or account registration failed.');
    }
  };

  const handleHostedCancel = () => {
    setIsHostedModalOpen(false);
    api.auth
      .logPaymentAttempt({
        paymentAttemptId: paymentAttemptId || undefined,
        status: 'CANCELLED',
        failureReason: 'User cancelled Authorize.Net checkout.',
        email: email.trim(),
        companyName: companyName.trim(),
        contactName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        planName: selectedCheckoutPlan?.name || 'Tier 1',
        billingCycle: selectedCheckoutPlan?.billingCycle || billingCycle,
      })
      .catch(() => {});
  };

  const handleHostedFailure = (err: string, transactionId?: string) => {
    setFormError(err);
    api.auth
      .logPaymentAttempt({
        paymentAttemptId: paymentAttemptId || undefined,
        status: 'FAILED',
        failureReason: err,
        transactionId,
        email: email.trim(),
        companyName: companyName.trim(),
        contactName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        planName: selectedCheckoutPlan?.name || 'Tier 1',
        billingCycle: selectedCheckoutPlan?.billingCycle || billingCycle,
      })
      .catch(() => {});
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#eef7ff] via-[#e5f2fe] to-[#dcf0ff] text-[#0f172a] flex flex-col justify-between font-sans selection:bg-[#0066ff]/20 selection:text-[#0066ff]">
      
      {/* --- HEADER NAVBAR WITH DARK FOOTER COLOR & EXACT LOGO --- */}
      <header className="sticky top-0 z-40 bg-[#090814] border-b border-white/10 transition-colors shadow-xl">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          
          {/* WhatsLandlord Logo from Screenshot */}
          <div className="flex items-center space-x-3 cursor-pointer" onClick={() => navigate('/')}>
            <svg viewBox="0 0 540 180" className="h-10 md:h-12 w-auto fill-white">
              {/* Left emblem: House roof + buildings + W base */}
              <path d="M 60 90 L 100 55 L 140 90 L 140 108 L 100 73 L 60 108 Z" />
              <rect x="75" y="36" width="22" height="38" rx="1" />
              <rect x="80" y="43" width="4" height="4" fill="#090814" />
              <rect x="88" y="43" width="4" height="4" fill="#090814" />
              <rect x="80" y="51" width="4" height="4" fill="#090814" />
              <rect x="88" y="51" width="4" height="4" fill="#090814" />
              <rect x="92" y="85" width="6" height="6" fill="#090814" />
              <rect x="102" y="85" width="6" height="6" fill="#090814" />
              <rect x="92" y="95" width="6" height="6" fill="#090814" />
              <rect x="102" y="95" width="6" height="6" fill="#090814" />
              <rect x="110" y="46" width="16" height="35" rx="1" />
              <rect x="130" y="68" width="14" height="40" rx="1" />
              <path d="M 45 56 L 58 56 L 58 100 L 80 135 L 100 115 L 120 135 L 142 100 L 142 70 L 155 70 L 155 105 L 120 158 L 100 138 L 80 158 L 45 105 Z" />
              {/* Text "WhatsLandlord" */}
              <text x="175" y="110" fontFamily="sans-serif" fontWeight="900" fontSize="56" fill="#ffffff" letterSpacing="-1">
                Whats<tspan fontWeight="900" fill="#ffffff">Landlord</tspan>
              </text>
              {/* Subtext underline line & PROPERTY MANAGEMENT PLATFORM */}
              <line x1="175" y1="135" x2="215" y2="135" stroke="#ffffff" strokeWidth="2.5" />
              <text x="225" y="139" fontFamily="sans-serif" fontWeight="700" fontSize="15" fill="#ffffff" letterSpacing="3.5">
                PROPERTY MANAGEMENT PLATFORM
              </text>
              <line x1="480" y1="135" x2="520" y2="135" stroke="#ffffff" strokeWidth="2.5" />
            </svg>
          </div>

          {/* Right Side Action */}
          <div className="flex items-center space-x-3">
            {isAuthenticated && user ? (
              <>
                <PlanUpgradeBadge
                  variant="landing"
                  onNavigateToPlans={() => navigate('/admin/billing')}
                />
                <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-bold">
                  <div className="w-6 h-6 rounded-full bg-[#0066ff]/30 border border-[#0066ff]/50 flex items-center justify-center text-[#60a5fa]">
                    <User className="w-3.5 h-3.5" />
                  </div>
                  <span className="max-w-[160px] truncate">{user.name}</span>
                </div>
                <Button
                  onClick={() => navigate(getDashboardPath(user.role))}
                  className="font-extrabold text-xs px-4 sm:px-5 py-2.5 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white shadow-lg shadow-[#0066ff]/25 border-none uppercase tracking-wider flex items-center gap-1.5"
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </Button>
                <Button
                  onClick={logout}
                  variant="ghost"
                  className="font-bold text-xs px-3 py-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 border border-white/10 flex items-center gap-1.5"
                  title="Sign Out"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Sign Out</span>
                </Button>
              </>
            ) : (
              <Button 
                onClick={() => navigate('/login')}
                className="font-extrabold text-xs px-6 py-2.5 rounded-xl bg-[#0066ff] hover:bg-[#0052cc] text-white shadow-lg shadow-[#0066ff]/25 border-none uppercase tracking-wider"
              >
                Sign In
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* --- MAIN HERO & PRICING CARDS SECTION --- */}
      <main className="flex-1 max-w-7xl mx-auto px-6 py-16 space-y-12 w-full flex flex-col justify-center items-center">
        
        {/* Header Text */}
        <div className="text-center max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0066ff]/10 border border-[#0066ff]/20 text-[#0066ff] text-xs font-bold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" /> Simple Transparent Pricing
          </div>
          <h1 className="text-4xl md:text-5xl font-black tracking-tight text-[#0f172a]">
            Subscription Pricing Plans
          </h1>
          <p className="text-sm md:text-base text-slate-600 font-medium leading-relaxed">
            Choose the portfolio tier that matches your properties and units — start with a 14-day Free Trial or upgrade anytime.
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="pt-2 flex justify-center">
            <div className="inline-flex items-center bg-white p-1.5 rounded-2xl border border-[#d2e4f7] shadow-sm">
              <button
                type="button"
                onClick={() => setBillingCycle('MONTHLY')}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                  billingCycle === 'MONTHLY'
                    ? 'bg-[#0066ff] text-white shadow'
                    : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                Billed Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('YEARLY')}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-2 ${
                  billingCycle === 'YEARLY'
                    ? 'bg-[#0066ff] text-white shadow'
                    : 'text-slate-600 hover:text-[#0f172a]'
                }`}
              >
                <span>Billed Yearly</span>
                <span className="text-[10px] bg-emerald-500 text-white px-2 py-0.5 rounded-full font-black">
                  Save up to 40%
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* 5 Pricing Cards (Free Trial + Tier 1–4) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5 w-full pt-4">
          {displayPlans.map((plan, idx) => {
            const isSelected = activeCardIndex === idx;
            const isYearlyView = billingCycle === 'YEARLY' && !plan.isTrial;
            const chargeAmount = plan.isTrial ? 0 : isYearlyView ? plan.yearlyPrice : plan.price;
            const perMonthEquivalent = plan.isTrial
              ? 0
              : isYearlyView
              ? Math.round((plan.yearlyPrice / 12) * 100) / 100
              : plan.price;
            const annualSavingsPct =
              !plan.isTrial && plan.price > 0 && plan.yearlyPrice < plan.price * 12
                ? Math.round(((plan.price * 12 - plan.yearlyPrice) / (plan.price * 12)) * 100)
                : 0;
            const propLimitLabel =
              plan.maxProperties >= 999999 ? 'Unlimited Properties' : `Up to ${plan.maxProperties} Properties`;
            const unitLimitLabel = `Up to ${plan.maxUnits} Units`;

            return (
              <div
                key={plan.name || idx}
                onClick={() => setActiveCardIndex(idx)}
                className={`relative rounded-3xl p-6 border flex flex-col justify-between transition-all duration-300 cursor-pointer ${
                  isSelected
                    ? 'bg-white border-[#0066ff] ring-4 ring-[#0066ff]/20 shadow-2xl shadow-[#0066ff]/15 xl:scale-[1.03] z-10'
                    : 'bg-white/95 border-[#d2e4f7] hover:border-[#0066ff]/40 hover:shadow-xl shadow-md'
                }`}
              >
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 transition-all whitespace-nowrap">
                  <span className={`text-[10px] font-black uppercase tracking-wider px-3.5 py-1 rounded-full shadow-md transition-colors ${
                    isSelected
                      ? 'bg-[#0066ff] text-white shadow-[#0066ff]/30'
                      : 'bg-slate-100 text-slate-600 border border-slate-200'
                  }`}>
                    {plan.badge}
                  </span>
                </div>

                <div className="space-y-4 pt-2">
                  <div className="space-y-1.5 border-b border-[#e2e8f0] pb-4">
                    <h3 className="text-lg font-black text-[#0f172a] pt-1">{plan.name}</h3>
                    <div className="flex items-baseline gap-1 text-[#0f172a] pt-1">
                      <span className="text-3xl font-black tracking-tight">
                        ${perMonthEquivalent}
                      </span>
                      <span className="text-xs text-slate-500 font-bold">
                        {plan.isTrial ? '/ 14 days' : '/ month'}
                      </span>
                    </div>
                    {plan.isTrial ? (
                      <p className="text-[11px] font-bold text-emerald-600">No Credit Card Needed</p>
                    ) : isYearlyView ? (
                      <div className="space-y-0.5">
                        <p className="text-[11px] font-bold text-[#0066ff]">
                          Billed Annually: ${plan.yearlyPrice} / Year
                        </p>
                        {annualSavingsPct > 0 && (
                          <p className="text-[11px] font-black text-rose-600">
                            Save {annualSavingsPct}% (or ${plan.price}/mo monthly)
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] font-bold text-slate-500">
                        Billed Monthly (or ${Math.round((plan.yearlyPrice / 12) * 100) / 100}/mo yearly)
                      </p>
                    )}
                  </div>

                  {/* Portfolio Limits Box */}
                  <div className="rounded-2xl bg-[#f0f7ff] border border-[#cde3fd] p-3 space-y-1.5 text-[11px] font-extrabold text-[#0f172a]">
                    <div className="flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 text-[#0066ff] shrink-0" />
                      <span>{propLimitLabel}</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-[#0066ff] shrink-0 mt-0.5" />
                      <span>{unitLimitLabel}</span>
                    </div>
                    {plan.isTier4 && (
                      <p className="text-[10px] font-bold text-[#0066ff] pt-1 border-t border-[#cde3fd]">
                        Above 200? Email sales@whatslandlord.com
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      INCLUDED FEATURES:
                    </span>
                    <ul className="space-y-2 text-[11px] font-semibold text-slate-700">
                      {plan.features.map((feat, fIdx) => (
                        <li key={fIdx} className="flex items-start gap-2">
                          <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 transition-colors ${isSelected ? 'text-[#0066ff]' : 'text-slate-400'}`} />
                          <span className="leading-snug">{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-6">
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveCardIndex(idx);
                      setSelectedCheckoutPlan({
                        name: plan.name,
                        price: chargeAmount,
                        billingCycle: plan.isTrial ? 'FREE_TRIAL' : billingCycle,
                      });
                    }}
                    className={`w-full py-3 rounded-xl font-extrabold text-xs uppercase tracking-wider transition border-none ${
                      isSelected
                        ? 'bg-[#0066ff] text-white hover:bg-[#0052cc] shadow-lg shadow-[#0066ff]/25'
                        : 'bg-slate-900 text-white hover:bg-[#0066ff]'
                    }`}
                  >
                    {plan.isTrial ? 'Start Free Trial' : `Get ${plan.name}`}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

      </main>

      {/* --- CHECKOUT / REGISTRATION MODAL --- */}
      {selectedCheckoutPlan && (
        <div 
          onClick={handleCloseModal}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#d2e4f7] rounded-3xl p-8 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-6 shadow-2xl relative text-[#0f172a]"
          >
            <button 
              onClick={handleCloseModal}
              className="absolute top-6 right-6 text-slate-400 hover:text-slate-700 text-sm font-bold w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center transition hover:bg-slate-200"
            >
              ✕
            </button>

            <div className="space-y-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#0066ff] bg-[#0066ff]/10 px-2.5 py-1 rounded border border-[#0066ff]/20">
                Selected: {selectedCheckoutPlan.name} (${selectedCheckoutPlan.price})
              </span>
              <h3 className="text-xl font-extrabold text-[#0f172a] pt-2">Create Your Account</h3>
              <p className="text-xs text-slate-500 font-medium">Register your property management company to get started.</p>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-600 text-xs font-semibold">
                {formError}
              </div>
            )}

            {checkoutStep === 'success' ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 bg-emerald-500/10 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>
                <h4 className="font-extrabold text-lg text-[#0f172a]">Registration Successful!</h4>
                <p className="text-xs text-slate-500 font-medium">
                  {redirectTarget === '/' ? 'Signing you in and opening your dashboard...' : 'Redirecting to login portal...'}
                </p>
              </div>
            ) : checkoutStep === 'loading' ? (
              <div className="py-12 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin text-[#0066ff] mx-auto" />
                <p className="text-xs font-bold text-slate-500">Processing registration & payment token...</p>
              </div>
            ) : (
              <form onSubmit={handleCheckoutSubmit} className="space-y-4 text-xs font-semibold">
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">Company Name</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="E.g. Apex Property Management" 
                    value={companyName} 
                    onChange={e => setCompanyName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#d2e4f7] bg-[#f8fafc] text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">Full Contact Name</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="E.g. Divine User" 
                    value={fullName} 
                    onChange={e => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#d2e4f7] bg-[#f8fafc] text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">Email Address</label>
                  <input 
                    type="email" 
                    required 
                    placeholder="manager@company.com" 
                    value={email} 
                    onChange={e => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#d2e4f7] bg-[#f8fafc] text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">Phone Number</label>
                  <input 
                    type="tel" 
                    required 
                    placeholder="E.g. (555) 123-4567" 
                    value={phone} 
                    onChange={e => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#d2e4f7] bg-[#f8fafc] text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">Address</label>
                  <input 
                    type="text" 
                    required 
                    placeholder="E.g. 123 Main St, Suite 200, New York, NY" 
                    value={address} 
                    onChange={e => setAddress(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#d2e4f7] bg-[#f8fafc] text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1 font-bold">Password</label>
                  <input 
                    type="password" 
                    required 
                    placeholder="••••••••" 
                    value={password} 
                    onChange={e => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#d2e4f7] bg-[#f8fafc] text-[#0f172a] focus:outline-none focus:border-[#0066ff]"
                  />
                </div>

                <div className="pt-2">
                  <Button type="submit" className="w-full py-3 rounded-xl font-bold text-xs uppercase tracking-wider bg-[#0066ff] hover:bg-[#0052cc] text-white border-none shadow-md shadow-[#0066ff]/20">
                    {selectedCheckoutPlan.price === 0 ? 'Complete Registration' : `Proceed to Pay $${selectedCheckoutPlan.price}`}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Authorize.Net Accept Hosted Iframe Modal */}
      <AcceptHostedModal
        isOpen={isHostedModalOpen}
        onClose={handleHostedCancel}
        token={hostedToken}
        hostedUrl={hostedUrl}
        environment={hostedEnvironment}
        planName={selectedCheckoutPlan?.name || 'SaaS Subscription'}
        amount={selectedCheckoutPlan?.price || 15}
        onSuccess={handleHostedSuccess}
        onCancel={handleHostedCancel}
        onFailure={handleHostedFailure}
      />

      {/* --- EXACT MATCH FOOTER FROM USER SCREENSHOT (ZERO CLICKABLE LINKS) --- */}
      <footer className="bg-[#090814] text-slate-300 pt-16 pb-12 border-t border-white/5 font-sans">
        <div className="max-w-7xl mx-auto px-8 space-y-12">
          
          {/* Top 4-Column Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10 text-sm">
            
            {/* Column 1: Platform Description */}
            <div className="space-y-4 md:pr-4">
              <p className="text-slate-400 text-xs leading-relaxed font-normal">
                A smarter property management platform that helps owners, property managers, tenants, and property teams manage operations from one centralized system.
              </p>
            </div>

            {/* Column 2: Our Company */}
            <div className="space-y-4">
              <h4 className="font-extrabold text-white text-base tracking-tight">Our Company</h4>
              <ul className="space-y-2.5 text-xs text-slate-400 font-medium">
                <li><span className="cursor-default">About Us</span></li>
                <li><span className="cursor-default">Features</span></li>
                <li><span className="cursor-default">Testimonials</span></li>
                <li><span className="cursor-default">Contact</span></li>
              </ul>
            </div>

            {/* Column 3: Get In Touch */}
            <div className="space-y-4">
              <h4 className="font-extrabold text-white text-base tracking-tight">Get In Touch</h4>
              <ul className="space-y-2.5 text-xs text-slate-400 font-medium">
                <li><span className="cursor-default">Linkedin</span></li>
                <li><span className="cursor-default">Facebook</span></li>
                <li><span className="cursor-default">Yelp</span></li>
                <li><span className="cursor-default">Houzz</span></li>
              </ul>
            </div>

            {/* Column 4: Contact Info */}
            <div className="space-y-4">
              <h4 className="font-extrabold text-white text-base tracking-tight">Contact Info</h4>
              <div className="space-y-2.5 text-xs text-slate-400 font-medium leading-relaxed">
                <p>123 Fifth Avenue, Lane no 17, New York NY 688101.</p>
                <p>123-456-7890/91</p>
                <p><span className="cursor-default">contact@example.com</span></p>
              </div>
            </div>

          </div>

          {/* Bottom Divider Bar & Copyright */}
          <div className="pt-8 border-t border-white/10 flex flex-col md:flex-row items-center justify-between text-xs text-slate-400 font-normal gap-4">
            <div>
              Copyright © 2026 whatslandlord
            </div>
            <div>
              Powered by whatslandlord
            </div>
          </div>

        </div>
      </footer>

    </div>
  );
};
