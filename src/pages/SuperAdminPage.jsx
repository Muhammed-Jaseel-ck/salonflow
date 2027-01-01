import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Building2,
  Users,
  CalendarCheck2,
  CreditCard,
  Check,
  X,
  LogOut,
  RefreshCw,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import { useShop } from '../context/ShopContext';
import { api } from '../services/apiClient';

export default function SuperAdminPage() {
  const { user, logout, formatMoney } = useShop();
  const navigate = useNavigate();

  const [overview, setOverview] = useState(null);
  const [salons, setSalons] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejectTargetId, setRejectTargetId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, sl, subs] = await Promise.all([
        api.getAdminOverview(),
        api.listAdminSalons(),
        api.listAdminSubscriptions(),
      ]);
      setOverview(ov);
      setSalons(Array.isArray(sl) ? sl : []);
      setSubscriptions(Array.isArray(subs) ? subs : []);
    } catch (err) {
      setError(err?.detail || 'Could not load Super Admin metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleApprove = async (salon) => {
    setBusyId(salon.id);
    setError('');
    setFeedback('');
    try {
      await api.approveSalon(salon.id);
      setFeedback(`Approved ${salon.name}. It is now live for public bookings.`);
      setRejectTargetId(null);
      setRejectReason('');
      await loadAll();
    } catch (err) {
      setError(err?.detail || 'Approval failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (salon) => {
    setBusyId(salon.id);
    setError('');
    setFeedback('');
    try {
      await api.rejectSalon(
        salon.id,
        rejectReason.trim() || 'Did not meet verification checklist'
      );
      setFeedback(`Rejected ${salon.name}.`);
      setRejectTargetId(null);
      setRejectReason('');
      await loadAll();
    } catch (err) {
      setError(err?.detail || 'Rejection failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubscriptionChange = async (sub, patch) => {
    setBusyId(`sub-${sub.id}`);
    setError('');
    setFeedback('');
    try {
      await api.updateAdminSubscription(sub.id, patch);
      setFeedback(`Updated subscription for ${sub.salon_name}.`);
      await loadAll();
    } catch (err) {
      setError(err?.detail || 'Subscription update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const visibleSalons =
    statusFilter === 'all'
      ? salons
      : salons.filter((s) => s.approval_status === statusFilter);

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      <header className="bg-forest text-ivory border-b border-gold/25 sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link to="/admin">
              <ShopLogo logo={{ primaryText: 'SalonFlow', accentText: 'Platform Admin' }} tone="light" size="sm" />
            </Link>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-gold/20 border border-gold/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-gold">
              <ShieldCheck className="h-3.5 w-3.5" />
              Super Admin
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-3 py-1.5 text-xs text-ivory hover:border-gold hover:text-gold"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Showcase Site
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/owner/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold/18 border border-gold/40 px-3 py-1.5 text-xs font-semibold text-gold hover:bg-gold hover:text-forest"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 py-8 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest/70">
              Platform Governance &middot; {user?.email}
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl font-medium text-forest mt-1">
              Super Admin Overview
            </h1>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-full border border-forest/20 bg-white px-4 py-2 text-xs font-semibold text-forest"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-gold ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {feedback && (
          <div className="flex items-center gap-2 rounded-2xl bg-forest text-ivory px-4 py-3 text-xs">
            <CheckCircle2 className="h-4 w-4 text-gold shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs text-amber-950">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-gold" />
          </div>
        ) : (
          <>
            {/* Platform KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Total Salons',
                  val: overview?.salons?.total ?? 0,
                  sub: `${overview?.salons?.approved ?? 0} approved · ${overview?.salons?.pending ?? 0} pending`,
                  Icon: Building2,
                },
                {
                  label: 'Total Users',
                  val: overview?.users?.total ?? 0,
                  sub: `${overview?.users?.owners ?? 0} owners · ${overview?.users?.staff ?? 0} staff`,
                  Icon: Users,
                },
                {
                  label: 'Platform Bookings',
                  val: overview?.appointments?.total ?? 0,
                  sub: `${formatMoney(overview?.appointments?.completed_revenue || 0)} realized`,
                  Icon: CalendarCheck2,
                },
                {
                  label: 'Active Plans',
                  val: overview?.active_subscriptions ?? 0,
                  sub: 'Active & trial subscriptions',
                  Icon: CreditCard,
                },
              ].map(({ label, val, sub, Icon }) => (
                <div key={label} className="rounded-[22px] bg-white border border-forest/10 p-5 space-y-2.5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-charcoal/60">
                      {label}
                    </span>
                    <Icon className="h-4 w-4 text-gold" />
                  </div>
                  <p className="font-editorial text-4xl font-semibold text-forest tabular-nums leading-none">
                    {val}
                  </p>
                  <p className="text-xs text-charcoal/60">{sub}</p>
                </div>
              ))}
            </div>

            {/* Salon Registration Approvals */}
            <section className="rounded-[26px] bg-white border border-forest/12 overflow-hidden shadow-sm">
              <div className="p-5 sm:p-6 border-b border-forest/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                    Tenant Directory
                  </p>
                  <h2 className="font-editorial text-3xl font-medium text-forest">
                    Salon Onboarding &amp; Approvals
                  </h2>
                </div>
                <div className="inline-flex flex-wrap gap-1.5">
                  {['all', 'pending', 'approved', 'rejected'].map((st) => {
                    const count =
                      st === 'all'
                        ? salons.length
                        : salons.filter((s) => s.approval_status === st).length;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold capitalize inline-flex items-center gap-1.5 ${
                          statusFilter === st ? 'bg-forest text-ivory' : 'bg-ivory text-charcoal/70'
                        }`}
                      >
                        <span>{st}</span>
                        <span className={`text-[10px] tabular-nums ${statusFilter === st ? 'text-gold' : 'text-charcoal/50'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="divide-y divide-forest/8">
                {visibleSalons.length === 0 ? (
                  <p className="p-8 text-center text-sm text-charcoal/60">No salons match this status filter.</p>
                ) : (
                  visibleSalons.map((s) => (
                    <div key={s.id} className="p-5 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-editorial text-2xl font-medium text-forest">{s.name}</h3>
                            <span className="font-mono text-xs text-charcoal/55">/s/{s.slug}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                                s.approval_status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : s.approval_status === 'pending'
                                  ? 'bg-gold/30 text-forest'
                                  : 'bg-charcoal/15 text-charcoal'
                              }`}
                            >
                              {s.approval_status}
                            </span>
                          </div>
                          <p className="text-xs text-charcoal/68">
                            Owner: <strong>{s.owner_name}</strong> &middot; {s.city || 'N/A'} &middot; {s.timezone}
                            {s.contact_email ? ` · ${s.contact_email}` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {s.approval_status === 'approved' && (
                            <>
                              <Button to={`/s/${s.slug}`} variant="outline" size="sm">
                                Storefront
                              </Button>
                              <Button to={`/s/${s.slug}/book`} variant="outline" size="sm">
                                Booking Page
                              </Button>
                            </>
                          )}
                          {s.approval_status !== 'approved' && (
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busyId === s.id}
                              onClick={() => handleApprove(s)}
                            >
                              <Check className="h-3.5 w-3.5 text-gold" />
                              Approve
                            </Button>
                          )}
                          {s.approval_status !== 'rejected' && (
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={busyId === s.id}
                              onClick={() => {
                                setRejectTargetId(rejectTargetId === s.id ? null : s.id);
                                setRejectReason('');
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          )}
                        </div>
                      </div>
                      {rejectTargetId === s.id && (
                        <div className="rounded-xl bg-ivory/65 border border-forest/15 p-3 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Optional rejection reason (e.g. incomplete business details)"
                            className="flex-1 rounded-lg border border-forest/20 bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-forest"
                          />
                          <div className="flex gap-2">
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={busyId === s.id}
                              onClick={() => handleReject(s)}
                            >
                              Confirm Reject
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setRejectTargetId(null);
                                setRejectReason('');
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Subscriptions Management */}
            <section className="rounded-[26px] bg-white border border-forest/12 overflow-hidden shadow-sm">
              <div className="p-5 sm:p-6 border-b border-forest/10">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                  SaaS Billing Metadata
                </p>
                <h2 className="font-editorial text-3xl font-medium text-forest">
                  Salon Subscriptions
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-ivory/50 border-b border-forest/10 text-[10px] font-semibold uppercase tracking-[0.18em] text-forest/75">
                      <th className="py-3.5 px-6">Salon</th>
                      <th className="py-3.5 px-4">Plan</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Reference</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-forest/8">
                    {subscriptions.map((sub) => (
                      <tr key={sub.id}>
                        <td className="py-3.5 px-6 font-semibold text-forest">{sub.salon_name}</td>
                        <td className="py-3.5 px-4">
                          <select
                            value={sub.plan}
                            disabled={busyId === `sub-${sub.id}`}
                            onChange={(e) => handleSubscriptionChange(sub, { plan: e.target.value })}
                            className="rounded-lg border border-forest/20 bg-ivory/40 px-2.5 py-1 text-xs font-semibold text-forest"
                          >
                            <option value="free">Free</option>
                            <option value="starter">Starter</option>
                            <option value="pro">Pro</option>
                            <option value="enterprise">Enterprise</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            value={sub.status}
                            disabled={busyId === `sub-${sub.id}`}
                            onChange={(e) => handleSubscriptionChange(sub, { status: e.target.value })}
                            className="rounded-lg border border-forest/20 bg-ivory/40 px-2.5 py-1 text-xs font-semibold text-forest"
                          >
                            <option value="trial">Trial</option>
                            <option value="active">Active</option>
                            <option value="past_due">Past Due</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-charcoal/65">
                          {sub.billing_reference || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
