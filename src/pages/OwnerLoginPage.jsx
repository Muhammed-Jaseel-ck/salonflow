import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, ArrowLeft, Sparkles, AlertCircle } from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';

export default function OwnerLoginPage() {
  const { shop, ownerSession, loginOwner } = useShop();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  if (ownerSession) {
    return <Navigate to="/owner/dashboard" replace />;
  }

  const destination = location.state?.from || '/owner/dashboard';

  const handleSubmit = (e) => {
    e.preventDefault();
    const res = loginOwner(email, password);
    if (res.ok) {
      navigate(destination, { replace: true });
    } else {
      setError(res.error);
    }
  };

  const fillDemo = () => {
    setEmail(shop.ownerDemo.email);
    setPassword(shop.ownerDemo.password);
    setError('');
  };

  return (
    <div className="min-h-screen bg-ivory grid grid-cols-1 lg:grid-cols-12">
      {/* Left Architectural Brand Column */}
      <div className="hidden lg:flex lg:col-span-6 relative bg-forest text-ivory flex-col justify-between p-12 xl:p-16 overflow-hidden">
        <img
          src={shop.images.apothecaryLounge}
          alt={shop.images.apothecaryLoungeAlt}
          className="absolute inset-0 h-full w-full object-cover opacity-32"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-forest via-forest/82 to-forest/70"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between">
          <Link to="/">
            <ShopLogo logo={shop.logo} tone="light" size="md" />
          </Link>
          <span className="rounded-full border border-gold/40 bg-white/8 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
            Owner Portal
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-gold">
            <span className="h-px w-8 bg-gold" aria-hidden="true" />
            Manage Your Chairs
          </div>
          <h1 className="font-editorial text-5xl font-medium leading-[1.05] text-ivory">
            Every booking, barber &amp; walk-in in one calm view.
          </h1>
          <p className="text-sm leading-relaxed text-ivory/75">
            Review incoming online appointments, confirm pending requests, reschedule slots, and add walk-in guests seamlessly.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-ivory/60">
          <span>{shop.name}</span>
          <span>
            Powered by <strong className="text-gold">{shop.platformName}</strong>
          </span>
        </div>
      </div>

      {/* Right Login Card Column */}
      <div className="lg:col-span-6 flex flex-col justify-center items-center px-4 py-8 sm:px-10 sm:py-12">
        <div className="w-full max-w-md space-y-7">
          <div className="flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-forest/80 hover:text-forest transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Shop
            </Link>
            <div className="lg:hidden">
              <ShopLogo logo={shop.logo} tone="dark" size="sm" />
            </div>
          </div>

          <div>
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-forest text-gold mb-4">
              <LockKeyhole className="h-5 w-5" />
            </div>
            <h2 className="font-editorial text-4xl font-medium text-forest leading-tight">
              Owner Sign In
            </h2>
            <p className="mt-2 text-sm text-charcoal/70">
              Sign in to manage appointments for <strong className="text-forest">{shop.name}</strong>.
            </p>
          </div>

          {/* Demo Credentials Helper Card */}
          <div className="rounded-2xl bg-white border border-gold/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="text-xs space-y-1">
              <p className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.14em] text-forest">
                <Sparkles className="h-3.5 w-3.5 text-gold" />
                Demo Credentials
              </p>
              <p className="text-charcoal/75 font-mono text-[11px]">
                {shop.ownerDemo.email} / {shop.ownerDemo.password}
              </p>
            </div>
            <button
              type="button"
              onClick={fillDemo}
              className="shrink-0 rounded-full bg-ivory border border-forest/20 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest hover:bg-forest hover:text-ivory transition-colors"
            >
              Auto-Fill
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_14px_38px_rgba(7,59,50,0.06)] space-y-5">
            <div>
              <label
                htmlFor="owner-email"
                className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
              >
                Email Address
              </label>
              <input
                id="owner-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="owner@urbancuts.demo"
                className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-3 text-sm text-charcoal focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
              />
            </div>

            <div>
              <label
                htmlFor="owner-password"
                className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="owner-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter demo password"
                  className="w-full rounded-xl border border-forest/20 bg-ivory/35 pl-4 pr-11 py-3 text-sm text-charcoal focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-charcoal/55 hover:text-forest"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl bg-gold/22 border border-gold/50 px-3.5 py-2.5 text-xs text-forest">
                <AlertCircle className="h-4 w-4 text-forest shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" className="w-full min-h-[48px]">
              Enter Owner Dashboard
            </Button>
          </form>

          <p className="text-center text-xs text-charcoal/55">
            Client-side demo authentication &middot; Powered by{' '}
            <strong className="text-forest">{shop.platformName}</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
