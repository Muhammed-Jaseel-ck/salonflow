import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogOut,
  ExternalLink,
  LayoutDashboard,
  TrendingUp,
  TrendingDown,
  Plus,
  Trash2,
  X,
  Download,
  ReceiptText,
  IndianRupee,
  Percent,
  Wallet,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import {
  useShop,
  getTodayISO,
  formatReadableDate,
} from '../context/ShopContext';
import { api } from '../services/apiClient';
import { getISTDateISO, SHOP_TIMEZONE } from '../services/availabilityService';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'all', label: 'All Time' },
];

// Matches backend apps/analytics/models.py SalonExpense.Category choices
const EXPENSE_CATEGORIES = [
  { value: 'rent', label: 'Rent' },
  { value: 'utilities', label: 'Utilities' },
  { value: 'supplies', label: 'Supplies' },
  { value: 'salaries', label: 'Salaries' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'other', label: 'Other' },
];

const CATEGORY_LABELS = Object.fromEntries(
  EXPENSE_CATEGORIES.map((c) => [c.value, c.label])
);

function getPeriodRange(period, todayISO) {
  if (period === 'all') return {};
  if (period === 'today') return { start_date: todayISO, end_date: todayISO };
  if (period === 'month') {
    const [y, m] = todayISO.split('-').map(Number);
    const start = `${todayISO.slice(0, 7)}-01`;
    const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const end = `${todayISO.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`;
    return { start_date: start, end_date: end };
  }
  // week: last 7 days inclusive
  const [y, m, d] = todayISO.split('-').map(Number);
  const startDt = new Date(Date.UTC(y, m - 1, d - 6, 6, 0, 0));
  return { start_date: getISTDateISO(startDt), end_date: todayISO };
}

export default function OwnerProfitLossPage() {
  const {
    shop,
    user,
    ownerMembership,
    logout,
    formatMoney,
    nowMs,
  } = useShop();
  const navigate = useNavigate();

  const [ownedSalons, setOwnedSalons] = useState([]);
  const [selectedSalonId, setSelectedSalonId] = useState(
    ownerMembership?.salon_id || (Number.isInteger(Number(shop.id)) ? Number(shop.id) : null)
  );
  const todayISO = getTodayISO();

  useEffect(() => {
    let active = true;
    api
      .listSalons({ mine: 'true' })
      .then((list) => {
        if (!active || !Array.isArray(list)) return;
        setOwnedSalons(list);
        setSelectedSalonId((prev) => {
          if (prev && list.some((s) => s.id === prev)) return prev;
          return list[0]?.id || prev;
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const currentSalon = useMemo(
    () => ownedSalons.find((s) => s.id === selectedSalonId) || null,
    [ownedSalons, selectedSalonId]
  );

  const salonId = selectedSalonId || (Number.isInteger(Number(shop.id)) ? Number(shop.id) : null);
  const salonName = currentSalon?.name || ownerMembership?.salon_name || shop.name;
  const salonSlug = currentSalon?.slug || shop.slug;

  const [period, setPeriod] = useState('month');
  const [report, setReport] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('supplies');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayISO);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    if (!salonId) return;
    setLoading(true);
    setError('');
    try {
      const range = getPeriodRange(period, todayISO);
      const [pnl, expList] = await Promise.all([
        api.getProfitLoss(salonId, range),
        api.listExpenses(salonId, range),
      ]);
      setReport(pnl);
      setExpenses(Array.isArray(expList) ? expList : []);
    } catch (err) {
      setError(err?.detail || 'Could not load Profit & Loss report.');
    } finally {
      setLoading(false);
    }
  }, [salonId, period, todayISO]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalRevenue = Number(report?.total_revenue || 0);
  const totalCommissions = Number(report?.total_commissions || 0);
  const totalExpenses = Number(report?.total_expenses || 0);
  const netProfit = Number(report?.net_profit || 0);
  const pipelineValue = Number(report?.pipeline_value || 0);
  const completedCount = report?.completed_count || 0;
  const pipelineCount = report?.pipeline_count || 0;
  const profitMargin = report?.profit_margin ?? null;
  const serviceBreakdown = report?.service_breakdown || [];
  const expenseBreakdown = report?.expense_breakdown || [];
  const isLoss = netProfit < 0;

  const maxComparison = Math.max(
    totalRevenue,
    totalExpenses + totalCommissions,
    Math.abs(netProfit),
    1
  );

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Please enter an expense description.');
      return;
    }
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Please enter a valid amount greater than 0.');
      return;
    }
    setFormError('');
    setError('');
    setFeedback('');
    setBusy(true);
    try {
      await api.createExpense(salonId, {
        title: title.trim(),
        category,
        amount: parsedAmount.toFixed(2),
        expense_date: expenseDate,
        notes: notes.trim(),
      });
      setTitle('');
      setAmount('');
      setNotes('');
      setExpenseDate(todayISO);
      setExpenseModalOpen(false);
      setFeedback('Expense recorded.');
      await loadData();
    } catch (err) {
      setFormError(err?.detail || 'Could not save expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteExpense = async (expenseId) => {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      await api.deleteExpense(salonId, expenseId);
      setFeedback('Expense deleted.');
      await loadData();
    } catch (err) {
      setError(err?.detail || 'Could not delete expense.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    const periodLabel = PERIODS.find((p) => p.id === period)?.label || period;
    const rows = [
      ['SalonFlow Profit & Loss Statement', salonName],
      ['Period', periodLabel],
      ['Generated (IST)', `${getISTDateISO(new Date())} (${SHOP_TIMEZONE})`],
      [],
      ['Summary', 'Amount'],
      ['Realized Revenue (Completed)', totalRevenue],
      ['Staff Commissions', totalCommissions],
      ['Operating Expenses', totalExpenses],
      ['Net Profit / Loss', netProfit],
      ['Profit Margin (%)', profitMargin === null ? 'N/A' : profitMargin],
      ['Active Pipeline (Not Realized)', pipelineValue],
      [],
      ['Expense Title', 'Category', 'Date', 'Amount', 'Notes'],
      ...expenses.map((e) => [
        `"${String(e.title).replace(/"/g, '""')}"`,
        `"${CATEGORY_LABELS[e.category] || e.category}"`,
        e.expense_date,
        e.amount,
        `"${String(e.notes || '').replace(/"/g, '""')}"`,
      ]),
    ];

    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${salonSlug}-profit-loss-${period}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      {/* Header */}
      <header className="bg-forest text-ivory border-b border-gold/25 sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-4 sm:px-8 lg:px-10 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/owner/dashboard" className="shrink-0">
              <ShopLogo logo={shop.logo} tone="light" size="sm" />
            </Link>
            <span className="hidden sm:inline-block h-6 w-px bg-ivory/20" aria-hidden="true" />
            <div className="hidden sm:block min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Profit &amp; Loss
              </p>
              <p className="text-xs text-ivory/75 truncate">{user?.name || salonName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {ownedSalons.length > 1 && (
              <select
                value={selectedSalonId || ''}
                onChange={(e) => setSelectedSalonId(Number(e.target.value))}
                aria-label="Select salon"
                className="hidden md:block rounded-full bg-white/10 border border-gold/40 px-3 py-1.5 text-xs font-semibold text-ivory focus:outline-none"
              >
                {ownedSalons.map((s) => (
                  <option key={s.id} value={s.id} className="text-forest bg-white">
                    {s.name}
                  </option>
                ))}
              </select>
            )}
            <Link
              to="/owner/dashboard"
              className="inline-flex items-center gap-1.5 rounded-full border border-ivory/25 px-3 py-2 text-xs font-medium text-ivory hover:border-gold hover:text-gold transition-colors"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Dashboard</span>
            </Link>
            <Link
              to="/"
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-ivory/20 px-3.5 py-2 text-xs font-medium text-ivory hover:border-gold hover:text-gold transition-colors"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Site</span>
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/owner/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold/18 border border-gold/40 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold hover:text-forest transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10 py-6 sm:py-10 space-y-6 sm:space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest/70">
              {salonName} &middot; Server Financial Ledger
            </p>
            <h1 className="font-editorial text-3xl sm:text-5xl font-medium text-forest leading-tight mt-1">
              Profit &amp; Loss
            </h1>
            <p className="mt-1 text-xs text-charcoal/68">
              Realized revenue counts <strong>completed</strong> appointments minus staff commissions &amp; expenses. Pipeline:{' '}
              <strong className="text-forest tabular-nums">{formatMoney(pipelineValue)}</strong> ({pipelineCount})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-forest/20 bg-white px-4 py-2 text-xs font-semibold text-forest hover:bg-ivory"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-gold ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-forest/20 bg-white px-4 py-2 text-xs font-semibold text-forest hover:bg-ivory transition-colors"
            >
              <Download className="h-3.5 w-3.5 text-gold" />
              Export CSV
            </button>
            <Button
              variant="primary"
              size="md"
              className="min-h-[42px]"
              onClick={() => {
                setFormError('');
                setExpenseDate(todayISO);
                setExpenseModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4 text-gold" />
              Add Expense
            </Button>
          </div>
        </div>

        {/* Period Filter Strip */}
        <div className="grid grid-cols-2 sm:inline-flex gap-1.5 rounded-2xl bg-white border border-forest/12 p-1.5 shadow-sm" role="tablist">
          {PERIODS.map((item) => {
            const active = period === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPeriod(item.id)}
                className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  active ? 'bg-forest text-ivory shadow-sm' : 'text-charcoal/75 hover:text-forest hover:bg-ivory/70'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {feedback && (
          <div className="flex items-center gap-2 rounded-2xl bg-forest text-ivory px-4 py-3 text-xs">
            <span>{feedback}</span>
          </div>
        )}
        {ownedSalons.length > 1 && (
          <div className="md:hidden">
            <label htmlFor="mobile-pnl-salon-select" className="block text-[10px] font-semibold uppercase tracking-[0.16em] text-forest/70 mb-1">
              Active Salon
            </label>
            <select
              id="mobile-pnl-salon-select"
              value={selectedSalonId || ''}
              onChange={(e) => setSelectedSalonId(Number(e.target.value))}
              className="w-full rounded-xl border border-forest/20 bg-white px-3.5 py-2.5 text-xs font-semibold text-forest"
            >
              {ownedSalons.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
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
            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
              <div className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-4 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal/60">
                    Total Revenue
                  </span>
                  <IndianRupee className="h-4 w-4 text-gold shrink-0" />
                </div>
                <div>
                  <p className="font-editorial text-3xl sm:text-4xl font-semibold text-forest tabular-nums leading-none">
                    {formatMoney(totalRevenue)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-charcoal/58">
                    {completedCount} completed {completedCount === 1 ? 'visit' : 'visits'}
                  </p>
                </div>
              </div>

              <div className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-4 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal/60">
                    Expenses + Comm.
                  </span>
                  <ReceiptText className="h-4 w-4 text-gold shrink-0" />
                </div>
                <div>
                  <p className="font-editorial text-3xl sm:text-4xl font-semibold text-charcoal tabular-nums leading-none">
                    {formatMoney(totalExpenses + totalCommissions)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-charcoal/58">
                    {formatMoney(totalExpenses)} exp &middot; {formatMoney(totalCommissions)} comm.
                  </p>
                </div>
              </div>

              <div
                className={`rounded-[20px] sm:rounded-[22px] p-4 sm:p-5 shadow-[0_10px_28px_rgba(7,59,50,0.12)] flex flex-col justify-between gap-3 border ${
                  isLoss ? 'bg-charcoal text-ivory border-charcoal' : 'bg-forest text-ivory border-gold/35'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-gold">
                    {isLoss ? 'Net Loss' : 'Net Profit'}
                  </span>
                  {isLoss ? <TrendingDown className="h-4 w-4 text-gold" /> : <TrendingUp className="h-4 w-4 text-gold" />}
                </div>
                <div>
                  <p className="font-editorial text-3xl sm:text-4xl font-semibold text-white tabular-nums leading-none">
                    {isLoss ? `-${formatMoney(Math.abs(netProfit))}` : formatMoney(netProfit)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-ivory/72">After commissions &amp; expenses</p>
                </div>
              </div>

              <div className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-4 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal/60">
                    Profit Margin
                  </span>
                  <Percent className="h-4 w-4 text-gold shrink-0" />
                </div>
                <div>
                  <p className="font-editorial text-3xl sm:text-4xl font-semibold text-forest tabular-nums leading-none">
                    {profitMargin === null ? '—' : `${profitMargin}%`}
                  </p>
                  <p className="mt-1.5 text-[11px] text-charcoal/58">
                    {profitMargin === null ? 'No completed sales yet' : 'Net / Revenue ratio'}
                  </p>
                </div>
              </div>
            </div>

            {/* Revenue vs Cost Bars */}
            <section className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Snapshot</p>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest">Revenue vs. Costs</h2>
                </div>
                <Wallet className="h-5 w-5 text-gold" />
              </div>

              <div className="space-y-4">
                {[
                  { label: 'Realized Revenue', value: totalRevenue, barClass: 'bg-forest' },
                  { label: 'Staff Commissions', value: totalCommissions, barClass: 'bg-forest/55' },
                  { label: 'Operating Expenses', value: totalExpenses, barClass: 'bg-charcoal/75' },
                  {
                    label: isLoss ? 'Net Loss' : 'Net Profit',
                    value: Math.abs(netProfit),
                    display: isLoss ? `-${formatMoney(Math.abs(netProfit))}` : formatMoney(netProfit),
                    barClass: isLoss ? 'bg-charcoal' : 'bg-gold',
                  },
                ].map((row) => {
                  const pct = Math.max(row.value > 0 ? 4 : 0, Math.min(100, (row.value / maxComparison) * 100));
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-medium text-charcoal/80">{row.label}</span>
                        <span className="font-semibold text-forest tabular-nums">{row.display || formatMoney(row.value)}</span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-ivory overflow-hidden">
                        <div className={`h-full rounded-full transition-all duration-500 ${row.barClass}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Breakdowns Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-6 space-y-4">
                <h2 className="font-editorial text-2xl font-medium text-forest">Revenue by Service</h2>
                {serviceBreakdown.length === 0 ? (
                  <p className="py-8 text-center text-sm text-charcoal/60 bg-ivory/40 rounded-2xl">
                    No completed appointments in this period yet.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {serviceBreakdown.map((item) => {
                      const rev = Number(item.revenue || 0);
                      const share = totalRevenue > 0 ? Math.round((rev / totalRevenue) * 100) : 0;
                      return (
                        <div key={item.name} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="font-medium text-forest truncate">{item.name} ({item.count})</span>
                            <span className="font-semibold text-forest tabular-nums">{formatMoney(rev)} &middot; {share}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-ivory overflow-hidden">
                            <div className="h-full rounded-full bg-forest" style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-6 space-y-4">
                <h2 className="font-editorial text-2xl font-medium text-forest">Expenses by Category</h2>
                {expenseBreakdown.length === 0 ? (
                  <p className="py-8 text-center text-sm text-charcoal/60 bg-ivory/40 rounded-2xl">
                    No expenses recorded in this period yet.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {expenseBreakdown.map((item) => {
                      const amt = Number(item.amount || 0);
                      const share = totalExpenses > 0 ? Math.round((amt / totalExpenses) * 100) : 0;
                      return (
                        <div key={item.category} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="font-medium text-forest truncate">
                              {CATEGORY_LABELS[item.category] || item.category} ({item.count})
                            </span>
                            <span className="font-semibold text-charcoal tabular-nums">{formatMoney(amt)} &middot; {share}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-ivory overflow-hidden">
                            <div className="h-full rounded-full bg-gold" style={{ width: `${share}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Expenses Ledger */}
            <section className="rounded-[26px] bg-white border border-forest/12 overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-forest/10 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">Expense Ledger</p>
                  <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest">Recorded Expenses</h2>
                </div>
                <span className="rounded-full bg-ivory px-3.5 py-1.5 text-xs font-semibold text-forest tabular-nums">
                  {expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}
                </span>
              </div>

              {expenses.length === 0 ? (
                <div className="py-12 px-6 text-center space-y-3">
                  <p className="font-editorial text-2xl text-forest">No expenses recorded yet.</p>
                  <Button variant="outline" size="md" onClick={() => setExpenseModalOpen(true)}>
                    <Plus className="h-4 w-4" /> Add First Expense
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-ivory/50 border-b border-forest/10 text-[10px] font-semibold uppercase tracking-[0.18em] text-forest/75">
                        <th className="py-3.5 px-6">Description</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4">Date</th>
                        <th className="py-3.5 px-4">Notes</th>
                        <th className="py-3.5 px-4 text-right">Amount</th>
                        <th className="py-3.5 px-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-forest/8">
                      {expenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-ivory/30">
                          <td className="py-4 px-6 font-semibold text-forest">{exp.title}</td>
                          <td className="py-4 px-4 text-xs">
                            <span className="rounded-full bg-ivory px-2.5 py-1 border border-forest/10">
                              {CATEGORY_LABELS[exp.category] || exp.category}
                            </span>
                          </td>
                          <td className="py-4 px-4 text-xs text-charcoal/75 whitespace-nowrap">
                            {formatReadableDate(exp.expense_date, nowMs)}
                          </td>
                          <td className="py-4 px-4 text-xs text-charcoal/65 max-w-[240px] truncate">
                            {exp.notes || '—'}
                          </td>
                          <td className="py-4 px-4 text-right font-semibold text-charcoal tabular-nums">
                            -{formatMoney(exp.amount)}
                          </td>
                          <td className="py-4 px-6 text-right">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteExpense(exp.id)}
                              aria-label={`Delete ${exp.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/12 text-charcoal/50 hover:text-forest"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Add Expense Modal */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]" onClick={() => setExpenseModalOpen(false)} />
          <form onSubmit={handleAddExpense} className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 shadow-2xl border border-forest/15 space-y-4">
            <div className="flex items-start justify-between">
              <h3 className="font-editorial text-3xl font-medium text-forest">Add Expense</h3>
              <button type="button" onClick={() => setExpenseModalOpen(false)} className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-forest/15"><X className="h-4 w-4" /></button>
            </div>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Description (e.g. Monthly Rent)" className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm">
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>{cat.label}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input type="number" required min="1" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" className="rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm tabular-nums" />
              <input type="date" required value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} className="rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm tabular-nums" />
            </div>
            <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2 text-sm resize-none" />
            {formError && <p className="text-xs bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-amber-950">{formError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="md" onClick={() => setExpenseModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" size="md" disabled={busy}>Save Expense</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
