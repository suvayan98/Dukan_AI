import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mic, ArrowRight } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiRequest } from '../api/client';
import { DashboardSummary } from '../types';
import { useApp } from '../context/AppContext';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../utils/format';

export const DashboardPage: React.FC = () => {
  const { t, showToast } = useApp();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiRequest<DashboardSummary>('/dashboard/summary')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Failed to load dashboard', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl glass-surface opacity-60" />
          ))}
        </div>
        <div className="h-72 rounded-2xl glass-surface opacity-60" />
      </div>
    );
  }

  const kpis = [
    {
      label: t.dashboard.todaySales,
      value: formatCurrency(data?.today_sales ?? 0),
      accent: false,
      onClick: () => navigate('/reports'),
    },
    {
      label: t.dashboard.todayBills,
      value: String(data?.today_transactions ?? 0),
      accent: false,
      onClick: () => navigate('/transactions'),
    },
    {
      label: t.dashboard.outstandingUdhaar,
      value: formatCurrency(data?.total_outstanding_udhaar ?? 0),
      accent: true,
      onClick: () => navigate('/udhaar'),
    },
    {
      label: t.dashboard.totalCustomers,
      value: String(data?.total_customers ?? 0),
      accent: false,
      onClick: () => navigate('/customers'),
    },
  ];

  const credit = data?.credit_overview ?? {};

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="space-y-6"
    >
      {/* Calm Translucent Voice Entry Bar */}
      <div className="glass-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-neutral-500 dark:text-neutral-400">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-600" />
            <span>Hindi, English, Hinglish</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
            {t.dashboard.quickVoiceTitle}
          </h1>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-xl">
            {t.dashboard.quickVoiceDesc}
          </p>
        </div>
        <button
          onClick={() => navigate('/voice')}
          className="w-full sm:w-auto px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors active:scale-[0.98] shrink-0"
        >
          <Mic className="w-4 h-4" strokeWidth={1.75} />
          <span>{t.dashboard.startVoiceBtn}</span>
          <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
        </button>
      </div>

      {/* 4 Numeric KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            onClick={kpi.onClick}
            className="text-left glass-surface rounded-2xl p-5 hover:border-black/15 dark:hover:border-white/20 transition-colors"
          >
            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 block">
              {kpi.label}
            </span>
            <p
              className={`text-2xl sm:text-[28px] font-semibold tracking-tight tabular-nums mt-2 ${
                kpi.accent
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-neutral-900 dark:text-neutral-100'
              }`}
            >
              {kpi.value}
            </p>
          </button>
        ))}
      </div>

      {/* Charts + Credit Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Moment: Sales Overview Chart */}
        <div className="lg:col-span-2 glass-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {t.dashboard.salesOverview}
            </h2>
            <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              Last 7 days
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.sales_chart ?? []}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  formatter={(value: number) => [formatCurrency(value), 'Sales']}
                  contentStyle={{
                    borderRadius: 'var(--radius)',
                    border: '1px solid var(--border)',
                    backgroundColor: 'var(--popover)',
                    color: 'var(--popover-foreground)',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  fill="url(#salesFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Outstanding Credit Overview */}
        <div className="glass-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 mb-4">
              {t.dashboard.creditOverview}
            </h2>
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl glass-subtle flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
                  {t.dashboard.outstandingUdhaar}
                </span>
                <span className="text-base font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatCurrency(credit.total_outstanding ?? data?.total_outstanding_udhaar ?? 0)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl glass-subtle flex items-center justify-between">
                <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
                  {t.reports.totalCollected}
                </span>
                <span className="text-base font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(credit.total_collected ?? 0)}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="p-2.5 rounded-xl glass-subtle">
                  <p className="text-xs text-neutral-500">{t.common.paid}</p>
                  <p className="text-base font-semibold tabular-nums text-neutral-900 dark:text-neutral-100 mt-0.5">
                    {credit.paid_count ?? 0}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl glass-subtle">
                  <p className="text-xs text-neutral-500">{t.common.partial}</p>
                  <p className="text-base font-semibold tabular-nums text-neutral-900 dark:text-neutral-100 mt-0.5">
                    {credit.partial_count ?? 0}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl glass-subtle">
                  <p className="text-xs text-neutral-500">{t.common.unpaid}</p>
                  <p className="text-base font-semibold tabular-nums text-neutral-900 dark:text-neutral-100 mt-0.5">
                    {credit.unpaid_count ?? 0}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={() => navigate('/udhaar')}
            className="mt-5 w-full py-2.5 rounded-xl glass-subtle hover:bg-black/[0.04] dark:hover:bg-white/[0.08] text-brand-600 dark:text-brand-500 font-medium text-sm transition-colors"
          >
            {t.udhaar.collectPayment} →
          </button>
        </div>
      </div>

      {/* Recent Transactions & Recent Customers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Transactions */}
        <div className="glass-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {t.dashboard.recentTransactions}
            </h2>
            <button
              onClick={() => navigate('/transactions')}
              className="text-xs font-medium text-brand-600 dark:text-brand-500 hover:underline"
            >
              {t.dashboard.viewAll}
            </button>
          </div>
          <div className="space-y-2">
            {(data?.recent_transactions ?? []).length === 0 ? (
              <p className="text-sm text-neutral-500 py-6 text-center">{t.common.noData}</p>
            ) : (
              data?.recent_transactions.map((tx) => (
                <div
                  key={tx.id}
                  onClick={() => navigate('/transactions')}
                  className="p-3.5 rounded-xl glass-subtle hover:bg-black/[0.03] dark:hover:bg-white/[0.06] cursor-pointer flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-neutral-900 dark:text-neutral-100 truncate">
                      {tx.customer_name}
                    </p>
                    <p className="text-xs text-neutral-500 tabular-nums mt-0.5">
                      {formatDateTime(tx.created_at)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold text-sm tabular-nums text-neutral-900 dark:text-neutral-100">
                      {formatCurrency(tx.total_amount)}
                    </p>
                    <span
                      className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${getStatusBadgeClass(
                        tx.payment_status,
                        tx.status === 'reversed'
                      )}`}
                    >
                      {tx.status === 'reversed' ? t.common.reversed : tx.payment_status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Customers */}
        <div className="glass-surface rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              {t.dashboard.recentCustomers}
            </h2>
            <button
              onClick={() => navigate('/customers')}
              className="text-xs font-medium text-brand-600 dark:text-brand-500 hover:underline"
            >
              {t.dashboard.viewAll}
            </button>
          </div>
          <div className="space-y-2">
            {(data?.recent_customers ?? []).length === 0 ? (
              <p className="text-sm text-neutral-500 py-6 text-center">{t.common.noData}</p>
            ) : (
              data?.recent_customers.map((c) => (
                <div
                  key={c.id}
                  onClick={() => navigate(`/customers/${c.id}`)}
                  className="p-3.5 rounded-xl glass-subtle hover:bg-black/[0.03] dark:hover:bg-white/[0.06] cursor-pointer flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-black/[0.06] dark:bg-white/[0.1] text-neutral-700 dark:text-neutral-200 font-medium text-xs flex items-center justify-center shrink-0">
                      {c.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-sm text-neutral-900 dark:text-neutral-100 truncate">
                        {c.name}
                      </p>
                      <p className="text-xs text-neutral-500 tabular-nums">{c.phone || '—'}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-neutral-500">{t.customers.outstanding}</p>
                    <p
                      className={`font-semibold text-sm tabular-nums ${
                        Number(c.outstanding_balance) > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {formatCurrency(c.outstanding_balance)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};
