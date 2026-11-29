import React, { useEffect, useState } from 'react';
import { IndianRupee, Printer, Calendar, BookOpen, MessageCircle, Share2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Customer, Payment, UdhaarSummary, WhatsAppLog } from '../types';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatDateTime } from '../utils/format';

export const UdhaarPage: React.FC = () => {
  const { t, showToast } = useApp();
  const { user } = useAuth();

  const [summary, setSummary] = useState<UdhaarSummary | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const [payTarget, setPayTarget] = useState<Customer | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [notes, setNotes] = useState('');

  const [statementCustomer, setStatementCustomer] = useState<Customer | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);

      const [udhaarRes, paymentsRes] = await Promise.all([
        apiRequest<UdhaarSummary>('/udhaar/summary'),
        apiRequest<Payment[]>(`/payments?${params.toString()}`),
      ]);
      setSummary(udhaarRes);
      setPayments(paymentsRes);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load udhaar ledger', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [dateFrom, dateTo]);

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: payTarget.id,
          amount: Number(amount),
          payment_method: method,
          notes,
        }),
      });
      showToast('Payment collected!', 'success');
      setPayTarget(null);
      setAmount('');
      setNotes('');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to record payment', 'error');
    }
  };

  const handlePrintStatement = (c: Customer) => {
    setStatementCustomer(c);
    setTimeout(() => window.print(), 150);
  };

  const handleWhatsAppAction = async (
    endpoint: '/whatsapp/send-reminder' | '/whatsapp/share-balance',
    c: Customer
  ) => {
    try {
      const res = await apiRequest<WhatsAppLog>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ customer_id: c.id }),
      });
      if (res.status === 'not_configured') {
        showToast(res.error_message || 'WhatsApp Business API not configured on backend', 'info');
      } else if (res.status === 'failed') {
        showToast(res.error_message || 'WhatsApp message failed', 'error');
      } else {
        showToast('WhatsApp message sent!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'WhatsApp action failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          {t.udhaar.title}
        </h1>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print">
        <div className="glass-surface rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {t.udhaar.totalOutstanding}
            </p>
            <p className="text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
              {formatCurrency(summary?.total_outstanding ?? 0)}
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl glass-subtle text-brand-600 dark:text-brand-400 flex items-center justify-center">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">{t.udhaar.customersWithDue}</p>
            <p className="text-3xl font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
              {summary?.customers_with_udhaar ?? 0}
            </p>
          </div>
        </div>
      </div>

      <div className="glass-surface rounded-2xl p-5 no-print">
        <h2 className="font-semibold text-slate-900 dark:text-white mb-4">
          {t.udhaar.customersWithDue}
        </h2>
        {loading ? (
          <p className="text-sm text-slate-500 py-6 text-center">{t.common.loading}</p>
        ) : (summary?.customers ?? []).length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">{t.common.noData}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {summary?.customers.map((c) => (
              <div
                key={c.id}
                className="p-4 rounded-xl glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
                  <p className="text-xs text-slate-500 tabular-nums">{c.phone || '—'}</p>
                  <p className="text-sm font-semibold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                    {formatCurrency(c.outstanding_balance)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleWhatsAppAction('/whatsapp/send-reminder', c)}
                    className="px-3 py-2 rounded-xl glass-surface text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1 transition-colors"
                    title="Send WhatsApp Reminder"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Reminder</span>
                  </button>
                  <button
                    onClick={() => handleWhatsAppAction('/whatsapp/share-balance', c)}
                    className="px-3 py-2 rounded-xl glass-surface text-brand-600 dark:text-brand-400 text-xs font-semibold flex items-center gap-1 transition-colors"
                    title="Share Balance"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                  <button
                    onClick={() => handlePrintStatement(c)}
                    className="px-3 py-2 rounded-xl glass-surface text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t.common.print}</span>
                  </button>
                  <button
                    onClick={() => {
                      setPayTarget(c);
                      setAmount(String(c.outstanding_balance));
                    }}
                    className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <IndianRupee className="w-3.5 h-3.5" />
                    <span>{t.udhaar.collectPayment}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="glass-surface rounded-2xl p-5 space-y-4 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900 dark:text-white">
            {t.udhaar.paymentHistory}
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-1.5 rounded-xl glass-subtle tabular-nums outline-none"
            />
            <span>—</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-1.5 rounded-xl glass-subtle tabular-nums outline-none"
            />
          </div>
        </div>

        {payments.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">{t.common.noData}</p>
        ) : (
          <div className="space-y-2.5">
            {payments.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl glass-subtle flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-sm text-slate-900 dark:text-white">
                    {p.customer_name || `Customer #${p.customer_id}`}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {p.payment_method.toUpperCase()} • {formatDateTime(p.created_at)}
                    {p.recorded_by_name ? ` • By ${p.recorded_by_name}` : ''}
                  </p>
                </div>
                <p className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +{formatCurrency(p.amount)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {statementCustomer && (
        <div className="hidden print-only p-8 border border-slate-300 rounded-xl">
          <h2 className="text-xl font-semibold">{user?.shop_name || 'DukaanVoice'}</h2>
          <p className="text-sm text-slate-600 mb-4">{t.udhaar.statementTitle}</p>
          <div className="border-t border-b py-3 my-3 space-y-1 text-sm tabular-nums">
            <p>
              <strong>{t.common.name}:</strong> {statementCustomer.name}
            </p>
            <p>
              <strong>{t.common.phone}:</strong> {statementCustomer.phone || '—'}
            </p>
            <p>
              <strong>{t.customers.totalPurchases}:</strong>{' '}
              {formatCurrency(statementCustomer.total_purchases)}
            </p>
            <p>
              <strong>{t.customers.totalPaid}:</strong>{' '}
              {formatCurrency(statementCustomer.total_paid)}
            </p>
            <p className="text-base font-semibold">
              <strong>{t.customers.outstanding}:</strong>{' '}
              {formatCurrency(statementCustomer.outstanding_balance)}
            </p>
          </div>
          <p className="text-xs text-slate-500 mt-4">
            Generated by DukaanVoice on {new Date().toLocaleDateString('en-IN')}
          </p>
        </div>
      )}

      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`${t.udhaar.collectPayment} — ${payTarget?.name || ''}`}
      >
        <form onSubmit={handleCollectPayment} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.udhaar.amount}
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle font-semibold tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.udhaar.paymentMethod}
            </label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            >
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank Transfer</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.notes}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="px-4 py-2 rounded-xl glass-subtle text-sm font-semibold"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
