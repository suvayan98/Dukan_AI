import React, { useEffect, useState } from 'react';
import { Download, BarChart3, Users, Package, Sparkles, AlertTriangle, TrendingUp } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { apiDownload, apiRequest } from '../api/client';
import { BusinessInsights, ReportsAnalytics } from '../types';
import { useApp } from '../context/AppContext';
import { formatCurrency } from '../utils/format';

export const ReportsPage: React.FC = () => {
  const { t, showToast } = useApp();
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [data, setData] = useState<ReportsAnalytics | null>(null);
  const [insights, setInsights] = useState<BusinessInsights | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      apiRequest<ReportsAnalytics>(`/reports/analytics?period=${period}`),
      apiRequest<BusinessInsights>('/reports/insights').catch(() => null),
    ])
      .then(([analyticsRes, insightsRes]) => {
        setData(analyticsRes);
        setInsights(insightsRes);
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : 'Failed to load reports', 'error');
      })
      .finally(() => setLoading(false));
  }, [period]);

  const handleExportCsv = async () => {
    try {
      await apiDownload('/reports/export', `dukaanvoice-report-${period}.csv`);
      showToast('CSV exported!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          {t.reports.title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl glass-surface p-1">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  period === p
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {t.reports[p]}
              </button>
            ))}
          </div>
          <button
            onClick={handleExportCsv}
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{t.common.exportCsv}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">{t.reports.totalSales}</p>
          <p className="text-2xl font-semibold text-slate-900 dark:text-white mt-2 tabular-nums">
            {formatCurrency(data?.total_sales ?? 0)}
          </p>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            {t.reports.totalCollected}
          </p>
          <p className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-2 tabular-nums">
            {formatCurrency(data?.total_collected ?? 0)}
          </p>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {t.reports.totalCredit}
          </p>
          <p className="text-2xl font-semibold text-rose-600 dark:text-rose-400 mt-2 tabular-nums">
            {formatCurrency(data?.total_credit ?? 0)}
          </p>
        </div>
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-brand-600 dark:text-brand-400 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Estimated Profit</span>
          </p>
          <p className="text-2xl font-semibold text-brand-600 dark:text-brand-400 mt-2 tabular-nums">
            {formatCurrency(
              typeof insights?.estimated_profit === 'object' && insights.estimated_profit !== null
                ? insights.estimated_profit.estimated_profit
                : (insights?.estimated_profit ?? 0)
            )}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-72 rounded-2xl glass-surface opacity-60" />
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-surface rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <BarChart3 className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <h2 className="font-semibold text-slate-900 dark:text-white">
                  {t.reports.salesTrend}
                </h2>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.sales_trends ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: number) => formatCurrency(v)} />
                    <Bar dataKey="sales" fill="#0071e3" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-5">
              <h2 className="font-semibold text-slate-900 dark:text-white mb-4">
                {t.reports.paymentTrend}
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.payment_trends ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip formatter={(v: number) => formatCurrency(v)} />
                    <Area
                      type="monotone"
                      dataKey="collected"
                      stroke="#10b981"
                      fill="#10b981"
                      fillOpacity={0.2}
                    />
                    <Area
                      type="monotone"
                      dataKey="credit"
                      stroke="#f43f5e"
                      fill="#f43f5e"
                      fillOpacity={0.15}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-surface rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <h2 className="font-semibold text-slate-900 dark:text-white">
                  {t.reports.topCustomers}
                </h2>
              </div>
              <div className="space-y-2.5">
                {(data?.top_customers ?? []).length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-4">{t.common.noData}</p>
                ) : (
                  data?.top_customers.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl glass-subtle flex items-center justify-between"
                    >
                      <span className="font-semibold text-sm">{c.name}</span>
                      <span className="font-semibold text-sm text-brand-600 dark:text-brand-400 tabular-nums">
                        {formatCurrency(c.total_purchases)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-5">
              <div className="flex items-center gap-2 mb-4">
                <Package className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                <h2 className="font-semibold text-slate-900 dark:text-white">
                  {t.reports.topProducts}
                </h2>
              </div>
              <div className="space-y-2.5">
                {(data?.top_products ?? []).length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-4">{t.common.noData}</p>
                ) : (
                  data?.top_products.map((p, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl glass-subtle flex items-center justify-between"
                    >
                      <div>
                        <p className="font-semibold text-sm">{p.product_name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Qty: {p.total_quantity} {p.unit || ''}
                        </p>
                      </div>
                      <span className="font-semibold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {formatCurrency(p.total_revenue)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* AI Business Insights: Restocking & Highest Outstanding */}
          {insights && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="glass-surface rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Sparkles className="w-5 h-5 text-brand-600 dark:text-brand-400" />
                  <h2 className="font-semibold text-slate-900 dark:text-white">
                    Smart Restocking Suggestions
                  </h2>
                </div>
                {insights.restocking_suggestions.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">
                    All tracked stock levels look healthy.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {insights.restocking_suggestions.map((s) => (
                      <div
                        key={s.product_id}
                        className="p-3 rounded-xl glass-subtle flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                          <div>
                            <p className="font-semibold text-sm">{s.product_name}</p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              Stock: {s.current_stock} {s.unit} (Threshold: {s.low_stock_threshold})
                            </p>
                          </div>
                        </div>
                        {(s.suggested_restock_qty ?? s.suggested_restock) != null && (
                          <span className="text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums">
                            +{s.suggested_restock_qty ?? s.suggested_restock} {s.unit}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="glass-surface rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Users className="w-5 h-5 text-rose-500" />
                  <h2 className="font-semibold text-slate-900 dark:text-white">
                    Highest Outstanding Customers
                  </h2>
                </div>
                {insights.highest_outstanding_customers.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">{t.common.noData}</p>
                ) : (
                  <div className="space-y-2.5">
                    {insights.highest_outstanding_customers.map((c) => (
                      <div
                        key={c.id}
                        className="p-3 rounded-xl glass-subtle flex items-center justify-between"
                      >
                        <div>
                          <p className="font-semibold text-sm">{c.name}</p>
                          <p className="text-xs text-slate-500 tabular-nums">{c.phone || '—'}</p>
                        </div>
                        <span className="font-semibold text-sm text-rose-600 dark:text-rose-400 tabular-nums">
                          {formatCurrency(c.outstanding_balance)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
