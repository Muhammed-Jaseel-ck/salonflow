import React, { useMemo, useState } from 'react';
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
} from 'lucide-react';
import ShopLogo from '../components/common/ShopLogo';
import Button from '../components/common/Button';
import {
  useShop,
  getTodayISO,
  formatReadableDate,
} from '../context/ShopContext';
import { getISTDateISO, SHOP_TIMEZONE } from '../services/availabilityService';

const PERIODS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
  { id: 'all', label: 'All Time' },
];

const EXPENSE_CATEGORIES = [
  'Rent & Utilities',
  'Staff Salaries & Commission',
  'Products & Supplies',
  'Equipment & Maintenance',
  'Marketing & Offers',
  'Other',
];

function isDateInPeriod(dateISO, period, todayISO) {
  if (!dateISO || period === 'all') return true;
  if (period === 'today') return dateISO === todayISO;

  if (period === 'month') {
    return dateISO.slice(0, 7) === todayISO.slice(0, 7);
  }

  if (period === 'week') {
    const [ty, tm, td] = todayISO.split('-').map(Number);
    const todayUtc = Date.UTC(ty, tm - 1, td);
    const [dy, dm, dd] = dateISO.split('-').map(Number);
    const dateUtc = Date.UTC(dy, dm - 1, dd);
    const diffDays = (todayUtc - dateUtc) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays < 7;
  }

  return true;
}

export default function OwnerProfitLossPage() {
  const {
    shop,
    appointments,
    expenses,
    addExpense,
    deleteExpense,
    getServiceById,
    ownerSession,
    logoutOwner,
    formatMoney,
    nowMs,
  } = useShop();
  const navigate = useNavigate();

  const todayISO = getTodayISO();
  const [period, setPeriod] = useState('month');
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const handleLogout = () => {
    logoutOwner();
    navigate('/owner/login');
  };

  // Filter completed appointments for realized revenue & active appointments for pipeline
  const report = useMemo(() => {
    const periodAppointments = appointments.filter((a) =>
      isDateInPeriod(a.date, period, todayISO)
    );
    const completedAppointments = periodAppointments.filter(
      (a) => a.status === 'completed'
    );
    const pipelineAppointments = periodAppointments.filter(
      (a) => a.status === 'pending' || a.status === 'confirmed' || a.status === 'checked_in'
    );
    const periodExpenses = expenses
      .filter((e) => isDateInPeriod(e.date, period, todayISO))
      .sort((a, b) => b.date.localeCompare(a.date));

    const totalRevenue = completedAppointments.reduce(
      (sum, a) => sum + Number(a.totalPrice || 0),
      0
    );
    const pipelineValue = pipelineAppointments.reduce(
      (sum, a) => sum + Number(a.totalPrice || 0),
      0
    );
    const totalExpenses = periodExpenses.reduce(
      (sum, e) => sum + Number(e.amount || 0),
      0
    );
    const netProfit = totalRevenue - totalExpenses;
    const profitMargin =
      totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : null;

    // Revenue breakdown by service
    const serviceMap = {};
    completedAppointments.forEach((apt) => {
      apt.serviceIds.forEach((id) => {
        const srv = getServiceById(id);
        const name = srv?.name || id;
        const price = Number(srv?.price || 0);
        if (!serviceMap[name]) {
          serviceMap[name] = { name, count: 0, revenue: 0 };
        }
        serviceMap[name].count += 1;
        serviceMap[name].revenue += price;
      });
    });
    const serviceBreakdown = Object.values(serviceMap).sort(
      (a, b) => b.revenue - a.revenue
    );

    // Expense breakdown by category
    const categoryMap = {};
    periodExpenses.forEach((exp) => {
      if (!categoryMap[exp.category]) {
        categoryMap[exp.category] = { category: exp.category, count: 0, amount: 0 };
      }
      categoryMap[exp.category].count += 1;
      categoryMap[exp.category].amount += Number(exp.amount || 0);
    });
    const expenseBreakdown = Object.values(categoryMap).sort(
      (a, b) => b.amount - a.amount
    );

    return {
      completedCount: completedAppointments.length,
      pipelineCount: pipelineAppointments.length,
      totalRevenue,
      pipelineValue,
      totalExpenses,
      netProfit,
      profitMargin,
      periodExpenses,
      serviceBreakdown,
      expenseBreakdown,
    };
  }, [appointments, expenses, period, todayISO, getServiceById]);

  const maxComparison = Math.max(
    report.totalRevenue,
    report.totalExpenses,
    Math.abs(report.netProfit),
    1
  );

  const handleAddExpense = (e) => {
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
    if (!date) {
      setFormError('Please choose an expense date.');
      return;
    }

    setFormError('');
    addExpense({
      title,
      category,
      amount: parsedAmount,
      date,
      notes,
    });
    setTitle('');
    setAmount('');
    setNotes('');
    setDate(todayISO);
    setExpenseModalOpen(false);
  };

  const handleExportCsv = () => {
    const periodLabel = PERIODS.find((p) => p.id === period)?.label || period;
    const rows = [
      ['SalonFlow Profit & Loss Statement', shop.name],
      ['Period', periodLabel],
      ['Generated (IST)', `${getISTDateISO(new Date())} (${SHOP_TIMEZONE})`],
      [],
      ['Summary', 'Amount (INR)'],
      ['Realized Revenue (Completed Appointments)', report.totalRevenue],
      ['Total Expenses', report.totalExpenses],
      ['Net Profit / Loss', report.netProfit],
      ['Profit Margin (%)', report.profitMargin === null ? 'N/A' : report.profitMargin],
      ['Upcoming / Active Pipeline (Not Included in Revenue)', report.pipelineValue],
      [],
      ['Expenses', 'Category', 'Date', 'Amount (INR)', 'Notes'],
      ...report.periodExpenses.map((e) => [
        `"${e.title.replace(/"/g, '""')}"`,
        `"${e.category}"`,
        e.date,
        e.amount,
        `"${(e.notes || '').replace(/"/g, '""')}"`,
      ]),
    ];

    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${shop.slug}-profit-loss-${period}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const isLoss = report.netProfit < 0;

  return (
    <div className="min-h-screen bg-ivory flex flex-col">
      {/* Executive Owner Header */}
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
              <p className="text-xs text-ivory/75 truncate">
                {ownerSession?.name || shop.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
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
              <span>View Shop Site</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-full bg-gold/18 border border-gold/40 px-3 py-2 text-xs font-semibold text-gold hover:bg-gold hover:text-forest transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Heading & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-forest/70">
              {shop.name} &middot; Financial Overview
            </p>
            <h1 className="font-editorial text-3xl sm:text-5xl font-medium text-forest leading-tight mt-1">
              Profit &amp; Loss
            </h1>
            <p className="mt-1 text-xs text-charcoal/68">
              Revenue is counted from <strong>completed</strong> appointments. Pending/confirmed pipeline:{' '}
              <strong className="text-forest tabular-nums">
                {formatMoney(report.pipelineValue)}
              </strong>{' '}
              ({report.pipelineCount})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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
                setDate(todayISO);
                setExpenseModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4 text-gold" />
              Add Expense
            </Button>
          </div>
        </div>

        {/* Period Filter Strip */}
        <div
          className="grid grid-cols-2 sm:inline-flex gap-1.5 rounded-2xl bg-white border border-forest/12 p-1.5 shadow-sm"
          role="tablist"
          aria-label="Select financial period"
        >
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
                  active
                    ? 'bg-forest text-ivory shadow-sm'
                    : 'text-charcoal/75 hover:text-forest hover:bg-ivory/70'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5">
          <div className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-4 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal/60">
                Total Revenue
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-ivory text-forest">
                <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-gold" />
              </span>
            </div>
            <div>
              <p className="font-editorial text-3xl sm:text-4xl font-semibold text-forest tabular-nums leading-none">
                {formatMoney(report.totalRevenue)}
              </p>
              <p className="mt-1.5 text-[11px] sm:text-xs text-charcoal/58">
                {report.completedCount} completed {report.completedCount === 1 ? 'visit' : 'visits'}
              </p>
            </div>
          </div>

          <div className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-4 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal/60">
                Total Expenses
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-ivory text-forest">
                <ReceiptText className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-gold" />
              </span>
            </div>
            <div>
              <p className="font-editorial text-3xl sm:text-4xl font-semibold text-charcoal tabular-nums leading-none">
                {formatMoney(report.totalExpenses)}
              </p>
              <p className="mt-1.5 text-[11px] sm:text-xs text-charcoal/58">
                {report.periodExpenses.length} recorded {report.periodExpenses.length === 1 ? 'entry' : 'entries'}
              </p>
            </div>
          </div>

          <div
            className={`rounded-[20px] sm:rounded-[22px] p-4 sm:p-5 shadow-[0_10px_28px_rgba(7,59,50,0.12)] flex flex-col justify-between gap-3 border ${
              isLoss
                ? 'bg-charcoal text-ivory border-charcoal'
                : 'bg-forest text-ivory border-gold/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-gold">
                {isLoss ? 'Net Loss' : 'Net Profit'}
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-gold">
                {isLoss ? (
                  <TrendingDown className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                ) : (
                  <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                )}
              </span>
            </div>
            <div>
              <p className="font-editorial text-3xl sm:text-4xl font-semibold text-white tabular-nums leading-none">
                {isLoss ? `-${formatMoney(Math.abs(report.netProfit))}` : formatMoney(report.netProfit)}
              </p>
              <p className="mt-1.5 text-[11px] sm:text-xs text-ivory/72">
                Revenue minus expenses
              </p>
            </div>
          </div>

          <div className="rounded-[20px] sm:rounded-[22px] bg-white border border-forest/10 p-4 sm:p-5 shadow-[0_6px_20px_rgba(7,59,50,0.04)] flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] text-charcoal/60">
                Profit Margin
              </span>
              <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full bg-ivory text-forest">
                <Percent className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-gold" />
              </span>
            </div>
            <div>
              <p className="font-editorial text-3xl sm:text-4xl font-semibold text-forest tabular-nums leading-none">
                {report.profitMargin === null ? '—' : `${report.profitMargin}%`}
              </p>
              <p className="mt-1.5 text-[11px] sm:text-xs text-charcoal/58">
                {report.profitMargin === null ? 'No completed sales yet' : 'Net / Revenue ratio'}
              </p>
            </div>
          </div>
        </div>

        {/* Visual Comparison Bar Card */}
        <section className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-7 shadow-[0_8px_28px_rgba(7,59,50,0.04)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Snapshot
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest leading-tight">
                Revenue vs. Expenses
              </h2>
            </div>
            <Wallet className="h-5 w-5 text-gold shrink-0" />
          </div>

          <div className="space-y-4">
            {[
              {
                label: 'Realized Revenue',
                value: report.totalRevenue,
                barClass: 'bg-forest',
              },
              {
                label: 'Operating Expenses',
                value: report.totalExpenses,
                barClass: 'bg-charcoal/75',
              },
              {
                label: isLoss ? 'Net Loss' : 'Net Profit',
                value: Math.abs(report.netProfit),
                display: isLoss
                  ? `-${formatMoney(Math.abs(report.netProfit))}`
                  : formatMoney(report.netProfit),
                barClass: isLoss ? 'bg-charcoal' : 'bg-gold',
              },
            ].map((row) => {
              const pct = Math.max(
                row.value > 0 ? 4 : 0,
                Math.min(100, (row.value / maxComparison) * 100)
              );
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="font-medium text-charcoal/80">{row.label}</span>
                    <span className="font-semibold text-forest tabular-nums">
                      {row.display || formatMoney(row.value)}
                    </span>
                  </div>
                  <div className="h-3 w-full rounded-full bg-ivory overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${row.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Breakdowns Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Service Revenue Breakdown */}
          <section className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-6 shadow-[0_8px_28px_rgba(7,59,50,0.04)] space-y-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Income Sources
              </p>
              <h2 className="font-editorial text-2xl font-medium text-forest">
                Revenue by Service
              </h2>
            </div>

            {report.serviceBreakdown.length === 0 ? (
              <p className="py-8 text-center text-sm text-charcoal/60 bg-ivory/40 rounded-2xl border border-dashed border-forest/15">
                No completed appointments in this period yet.
              </p>
            ) : (
              <div className="space-y-3.5">
                {report.serviceBreakdown.map((item) => {
                  const share =
                    report.totalRevenue > 0
                      ? Math.round((item.revenue / report.totalRevenue) * 100)
                      : 0;
                  return (
                    <div key={item.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-medium text-forest truncate">
                          {item.name}{' '}
                          <span className="text-charcoal/55 text-xs">
                            ({item.count})
                          </span>
                        </span>
                        <span className="font-semibold text-forest tabular-nums shrink-0">
                          {formatMoney(item.revenue)} &middot; {share}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-ivory overflow-hidden">
                        <div
                          className="h-full rounded-full bg-forest"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Expense Breakdown by Category */}
          <section className="rounded-[24px] bg-white border border-forest/12 p-5 sm:p-6 shadow-[0_8px_28px_rgba(7,59,50,0.04)] space-y-4">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Cost Structure
              </p>
              <h2 className="font-editorial text-2xl font-medium text-forest">
                Expenses by Category
              </h2>
            </div>

            {report.expenseBreakdown.length === 0 ? (
              <p className="py-8 text-center text-sm text-charcoal/60 bg-ivory/40 rounded-2xl border border-dashed border-forest/15">
                No expenses recorded in this period yet.
              </p>
            ) : (
              <div className="space-y-3.5">
                {report.expenseBreakdown.map((item) => {
                  const share =
                    report.totalExpenses > 0
                      ? Math.round((item.amount / report.totalExpenses) * 100)
                      : 0;
                  return (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-medium text-forest truncate">
                          {item.category}{' '}
                          <span className="text-charcoal/55 text-xs">
                            ({item.count})
                          </span>
                        </span>
                        <span className="font-semibold text-charcoal tabular-nums shrink-0">
                          {formatMoney(item.amount)} &middot; {share}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-ivory overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gold"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Recorded Expenses Ledger */}
        <section className="rounded-[26px] bg-white border border-forest/12 shadow-[0_10px_30px_rgba(7,59,50,0.05)] overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-forest/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold">
                Expense Ledger
              </p>
              <h2 className="font-editorial text-2xl sm:text-3xl font-medium text-forest leading-tight">
                Recorded Expenses
              </h2>
            </div>
            <span className="rounded-full bg-ivory px-3.5 py-1.5 text-xs font-semibold text-forest tabular-nums">
              {report.periodExpenses.length}{' '}
              {report.periodExpenses.length === 1 ? 'expense' : 'expenses'}
            </span>
          </div>

          {report.periodExpenses.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-3">
              <p className="font-editorial text-2xl text-forest">
                No expenses recorded yet.
              </p>
              <p className="text-sm text-charcoal/62 max-w-md mx-auto">
                Add rent, salaries, grooming supplies, or utility costs to track accurate net profit for {shop.name}.
              </p>
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  setFormError('');
                  setDate(todayISO);
                  setExpenseModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add First Expense
              </Button>
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="lg:hidden divide-y divide-forest/10">
                {report.periodExpenses.map((exp) => (
                  <div key={exp.id} className="p-4 flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-forest text-sm">{exp.title}</p>
                      <p className="text-xs text-charcoal/65">
                        {exp.category} &middot; {formatReadableDate(exp.date, nowMs)}
                      </p>
                      {exp.notes && (
                        <p className="text-xs text-charcoal/58">{exp.notes}</p>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span className="font-semibold text-charcoal tabular-nums text-sm">
                        -{formatMoney(exp.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteExpense(exp.id)}
                        aria-label={`Delete ${exp.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/15 text-charcoal/55 hover:text-forest"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden lg:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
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
                  <tbody className="divide-y divide-forest/8 text-sm">
                    {report.periodExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-ivory/30">
                        <td className="py-4 px-6 font-semibold text-forest">
                          {exp.title}
                        </td>
                        <td className="py-4 px-4 text-xs text-charcoal/78">
                          <span className="rounded-full bg-ivory px-2.5 py-1 border border-forest/10">
                            {exp.category}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-xs text-charcoal/75 whitespace-nowrap">
                          {formatReadableDate(exp.date, nowMs)}
                        </td>
                        <td className="py-4 px-4 text-xs text-charcoal/65 max-w-[260px] truncate">
                          {exp.notes || '—'}
                        </td>
                        <td className="py-4 px-4 text-right font-semibold text-charcoal tabular-nums">
                          -{formatMoney(exp.amount)}
                        </td>
                        <td className="py-4 px-6 text-right">
                          <button
                            type="button"
                            onClick={() => deleteExpense(exp.id)}
                            aria-label={`Delete ${exp.title}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-forest/12 text-charcoal/50 hover:text-forest hover:border-forest/40 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </main>

      {/* Add Expense Modal */}
      {expenseModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add expense"
        >
          <div
            className="absolute inset-0 bg-charcoal/55 backdrop-blur-[2px]"
            onClick={() => setExpenseModalOpen(false)}
          />
          <form
            onSubmit={handleAddExpense}
            className="relative z-10 w-full max-w-md rounded-[26px] bg-white p-6 sm:p-7 shadow-2xl border border-forest/15 space-y-4 animate-fade-up max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">
                  Expense Entry
                </p>
                <h3 className="font-editorial text-3xl font-medium text-forest leading-tight">
                  Add Expense
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                aria-label="Close modal"
                className="h-9 w-9 inline-flex items-center justify-center rounded-full border border-forest/15 text-forest"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="exp-title"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1"
                >
                  Description *
                </label>
                <input
                  id="exp-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Monthly shop rent or Hair wax stock"
                  className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-category"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1"
                >
                  Category
                </label>
                <select
                  id="exp-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm focus:border-forest focus:bg-white focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="exp-amount"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1"
                  >
                    Amount ({shop.currencySymbol}) *
                  </label>
                  <input
                    id="exp-amount"
                    type="number"
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm tabular-nums focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-gold/30"
                  />
                </div>

                <div>
                  <label
                    htmlFor="exp-date"
                    className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1"
                  >
                    Date *
                  </label>
                  <input
                    id="exp-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-3 py-2.5 text-sm tabular-nums focus:border-forest focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="exp-notes"
                  className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-forest/80 mb-1"
                >
                  Notes (Optional)
                </label>
                <textarea
                  id="exp-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Supplier name, receipt reference..."
                  className="w-full rounded-xl border border-forest/20 bg-ivory/35 px-4 py-2.5 text-sm resize-none focus:border-forest focus:bg-white focus:outline-none"
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-forest bg-gold/25 border border-gold/45 rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <Button variant="outline" size="md" onClick={() => setExpenseModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md">
                Save Expense
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
