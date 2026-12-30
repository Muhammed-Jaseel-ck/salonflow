import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft, AlertCircle, UserCheck, Sparkles, Loader2 } from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';

export default function AuthPage({ defaultMode = 'login' }) {
  const { shop, user, login, register } = useShop();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const [mode, setMode] = useState(defaultMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const nextParam = searchParams.get('next') || location.state?.from || '';

  const resolveDestination = (loggedUser) => {
    if (nextParam) return nextParam;
    if (loggedUser?.role === 'super_admin') return '/admin';
    if (loggedUser?.role === 'salon_owner') return '/owner/dashboard';
    if (loggedUser?.role === 'staff') return '/staff';
    return '/my-bookings';
  };

  if (user) {
    return <Navigate to={resolveDestination(user)} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await login(email, password)
          : await register({ name, email, phone, password, role });

      if (res.ok) {
        navigate(resolveDestination(res.user), { replace: true });
      } else {
        setError(res.error || 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-ivory grid grid-cols-1 lg:grid-cols-12">
      <div className="hidden lg:flex lg:col-span-6 relative bg-forest text-ivory flex-col justify-between p-12 xl:p-16 overflow-hidden">
        <img
          src={shop.images.loungeWide}
          alt={shop.images.loungeWideAlt}
          className="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest via-forest/82 to-forest/70" />

        <div className="relative z-10 flex items-center justify-between">
          <Link to="/">
            <ShopLogo logo={shop.logo} tone="light" size="md" />
          </Link>
          <span className="rounded-full border border-gold/40 bg-white/8 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
            Member Access
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
            <span className="h-px w-8 bg-gold" />
            SalonFlow Account
          </div>
          <h1 className="font-editorial text-5xl font-medium leading-[1.06] text-ivory">
            Track bookings, live queues &amp; instant QR passes.
          </h1>
          <p className="text-sm leading-relaxed text-ivory/75">
            Sign in once to book duration-verified chairs, reschedule effortlessly, or check in at your salon portal.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-ivory/60">
          <span>{shop.name}</span>
          <span>
            Powered by <strong className="text-gold">{shop.platformName}</strong>
          </span>
        </div>
      </div>

      <div className="lg:col-span-6 flex flex-col justify-center items-center px-4 py-8 sm:px-10 sm:py-12">
        <div className="w-full max-w-md space-y-6">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest/80 hover:text-forest"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Shop
            </Link>
            <div className="lg:hidden">
              <ShopLogo logo={shop.logo} tone="dark" size="sm" />
            </div>
          </div>

          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-forest text-gold mb-3">
              {mode === 'login' ? <UserCheck className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            </div>
            <h2 className="font-editorial text-4xl font-medium text-forest leading-tight">
              {mode === 'login' ? 'Sign In' : 'Create Account'}
            </h2>
            <p className="mt-1.5 text-sm text-charcoal/70">
              {mode === 'login'
                ? 'Access your bookings, staff portal, or salon console.'
                : 'Create your SalonFlow account in seconds.'}
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-white border border-forest/12 p-1.5">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`rounded-xl py-2.5 text-xs font-semibold transition-all ${
                mode === 'login' ? 'bg-forest text-ivory shadow-sm' : 'text-charcoal/70 hover:text-forest'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError('');
              }}
              className={`rounded-xl py-2.5 text-xs font-semibold transition-all ${
                mode === 'register' ? 'bg-forest text-ivory shadow-sm' : 'text-charcoal/70 hover:text-forest'
              }`}
            >
              Register
            </button>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_14px_38px_rgba(7,59,50,0.06)] space-y-4"
          >
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Arjun Patel"
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-98111-11001"
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5">
                    Account Type
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none"
                  >
                    <option value="customer">Customer (Book Appointments)</option>
                    <option value="salon_owner">Salon Owner (Register &amp; Manage Salon)</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5">
                Email Address *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5">
                Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  className="w-full rounded-xl border border-forest/20 bg-ivory/35 pl-4 pr-11 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-charcoal/55 hover:text-forest"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-gold/22 border border-gold/50 px-3.5 py-2.5 text-xs text-forest">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" disabled={submitting} className="w-full min-h-[48px]">
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin text-gold" />
              ) : mode === 'login' ? (
                'Sign In'
              ) : (
                'Create Account'
              )}
            </Button>
          </form>

          {/* Quick Demo Fill Helpers */}
          {mode === 'login' && (
            <div className="rounded-2xl bg-white/80 border border-forest/10 p-4 space-y-2.5 text-xs">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-forest/70">
                Demo Quick Sign-In
              </p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Customer', e: 'arjun@customer.demo', p: 'Customer#2026' },
                  { label: 'Owner', e: 'owner@urbancuts.demo', p: 'UrbanOwner#2026' },
                  { label: 'Staff', e: 'julian@urbancuts.demo', p: 'StaffPass#2026' },
                  { label: 'Super Admin', e: 'admin@salonflow.app', p: 'AdminPass#2026' },
                ].map((acc) => (
                  <button
                    key={acc.label}
                    type="button"
                    onClick={() => {
                      setEmail(acc.e);
                      setPassword(acc.p);
                      setError('');
                    }}
                    className="rounded-full border border-forest/18 bg-ivory px-3 py-1 text-[11px] font-semibold text-forest hover:bg-forest hover:text-ivory transition-colors"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
