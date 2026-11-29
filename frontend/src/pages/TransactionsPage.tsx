import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Eye, Edit2, RotateCcw, Printer, Calendar, MessageCircle } from 'lucide-react';
import { apiRequest } from '../api/client';
import { PaymentStatus, Transaction, WhatsAppLog } from '../types';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../utils/format';

export const TransactionsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { t, showToast } = useApp();
  const { user } = useAuth();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const [viewTx, setViewTx] = useState<Transaction | null>(null);
  const [editTx, setEditTx] = useState<Transaction | null>(null);
  const [editPaid, setEditPaid] = useState('');
  const [editStatus, setEditStatus] = useState<PaymentStatus>('paid');
  const [editNotes, setEditNotes] = useState('');

  const [reverseTarget, setReverseTarget] = useState<Transaction | null>(null);

  const fetchTransactions = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      if (dateFrom) params.set('date_from', dateFrom);
      if (dateTo) params.set('date_to', dateTo);

      const list = await apiRequest<Transaction[]>(`/transactions?${params.toString()}`);
      setTransactions(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load transactions', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
  }, [search, statusFilter, dateFrom, dateTo]);

  const openEdit = (tx: Transaction) => {
    setEditTx(tx);
    setEditPaid(String(tx.amount_paid));
    setEditStatus(tx.payment_status as PaymentStatus);
    setEditNotes(tx.notes || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTx) return;
    try {
      await apiRequest(`/transactions/${editTx.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          amount_paid: Number(editPaid),
          payment_status: editStatus,
          notes: editNotes,
        }),
      });
      showToast('Transaction updated (audit logged)', 'success');
      setEditTx(null);
      fetchTransactions();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleReverse = async () => {
    if (!reverseTarget) return;
    try {
      await apiRequest(`/transactions/${reverseTarget.id}/reverse`, { method: 'POST' });
      showToast('Transaction reversed safely', 'success');
      setReverseTarget(null);
      fetchTransactions();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Reversal failed', 'error');
    }
  };

  const handlePrintReceipt = (tx: Transaction) => {
    setViewTx(tx);
    setTimeout(() => window.print(), 150);
  };

  const handleSendWhatsAppReceipt = async (tx: Transaction) => {
    try {
      const res = await apiRequest<WhatsAppLog>('/whatsapp/send-receipt', {
        method: 'POST',
        body: JSON.stringify({ transaction_id: tx.id }),
      });
      if (res.status === 'not_configured') {
        showToast(res.error_message || 'WhatsApp Business API not configured on backend', 'info');
      } else if (res.status === 'failed') {
        showToast(res.error_message || 'Failed to send WhatsApp receipt', 'error');
      } else {
        showToast('WhatsApp receipt sent!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'WhatsApp send failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          {t.transactions.title}
        </h1>
      </div>

      <div className="glass-surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.common.search}
            className="w-full pl-10 pr-3.5 py-2 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl glass-subtle text-sm outline-none"
        >
          <option value="">
            {t.common.status}: {t.common.all}
          </option>
          <option value="paid">{t.common.paid}</option>
          <option value="partial">{t.common.partial}</option>
          <option value="unpaid">{t.common.unpaid}</option>
        </select>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full px-3 py-2 rounded-xl glass-subtle text-sm tabular-nums outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full px-3 py-2 rounded-xl glass-subtle text-sm tabular-nums outline-none"
          />
        </div>
      </div>

      <div className="space-y-3 no-print">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-2xl glass-surface opacity-60" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="glass-surface rounded-2xl p-10 text-center text-slate-500">
            {t.common.noData}
          </div>
        ) : (
          transactions.map((tx) => {
            const isReversed = tx.status === 'reversed';
            return (
              <div
                key={tx.id}
                className="glass-surface rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors hover:bg-white/85 dark:hover:bg-slate-900/80"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums">
                      {t.transactions.billNo}
                      {tx.id}
                    </span>
                    <h3 className="font-semibold text-slate-900 dark:text-white">
                      {tx.customer_name}
                    </h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${getStatusBadgeClass(
                        tx.payment_status,
                        isReversed
                      )}`}
                    >
                      {isReversed ? t.common.reversed : tx.payment_status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatDateTime(tx.created_at)}
                    {tx.recorded_by_name ? ` • By ${tx.recorded_by_name}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {tx.items?.map((i) => `${i.product_name} (${i.quantity} ${i.unit})`).join(', ')}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4">
                  <div className="text-left sm:text-right tabular-nums">
                    <p className="font-semibold text-lg text-slate-900 dark:text-white">
                      {formatCurrency(tx.total_amount)}
                    </p>
                    {Number(tx.amount_due) > 0 && !isReversed && (
                      <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {t.transactions.due}: {formatCurrency(tx.amount_due)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setViewTx(tx)}
                      className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                      title={t.transactions.viewDetails}
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleSendWhatsAppReceipt(tx)}
                      className="p-2 rounded-xl text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
                      title="Send WhatsApp Receipt"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handlePrintReceipt(tx)}
                      className="p-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                      title={t.transactions.printReceipt}
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    {!isReversed && (
                      <>
                        <button
                          onClick={() => openEdit(tx)}
                          className="p-2 rounded-xl text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors"
                          title={t.transactions.editTx}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setReverseTarget(tx)}
                          className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          title={t.transactions.reverseTx}
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <Modal
        open={Boolean(viewTx)}
        onClose={() => setViewTx(null)}
        title={`${t.transactions.billNo}${viewTx?.id ?? ''} — ${viewTx?.customer_name ?? ''}`}
      >
        {viewTx && (
          <div className="space-y-4">
            <div className="text-xs text-slate-500 flex justify-between tabular-nums">
              <span>{user?.shop_name}</span>
              <span>{formatDateTime(viewTx.created_at)}</span>
            </div>
            <div className="divide-y divide-black/5 dark:divide-white/10 glass-subtle rounded-xl p-3">
              {viewTx.items?.map((item, idx) => (
                <div key={idx} className="py-2 flex justify-between text-sm tabular-nums">
                  <span>
                    {item.product_name} ({item.quantity} {item.unit} × {formatCurrency(item.unit_price)})
                  </span>
                  <span className="font-semibold">{formatCurrency(item.subtotal)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-sm pt-2 tabular-nums">
              <div className="flex justify-between font-semibold text-base">
                <span>{t.transactions.total}</span>
                <span>{formatCurrency(viewTx.total_amount)}</span>
              </div>
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>{t.transactions.paid}</span>
                <span>{formatCurrency(viewTx.amount_paid)}</span>
              </div>
              <div className="flex justify-between text-rose-600 dark:text-rose-400 font-semibold">
                <span>{t.transactions.due}</span>
                <span>{formatCurrency(viewTx.amount_due)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 no-print">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>{t.transactions.printReceipt}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {viewTx && (
        <div className="hidden print-only p-6 border border-slate-300 rounded-xl max-w-md mx-auto">
          <h2 className="text-lg font-semibold text-center">{user?.shop_name || 'DukaanVoice'}</h2>
          <p className="text-xs text-center text-slate-500 mb-4 tabular-nums">
            {t.transactions.billNo}
            {viewTx.id} • {formatDateTime(viewTx.created_at)}
          </p>
          <p className="text-sm font-semibold mb-2">
            {t.transactions.customer}: {viewTx.customer_name}
          </p>
          <div className="border-t border-b py-2 space-y-1 text-sm tabular-nums">
            {viewTx.items?.map((item, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {item.product_name} ({item.quantity} {item.unit})
                </span>
                <span>{formatCurrency(item.subtotal)}</span>
              </div>
            ))}
          </div>
          <div className="pt-2 space-y-1 text-sm tabular-nums">
            <div className="flex justify-between font-semibold">
              <span>{t.transactions.total}</span>
              <span>{formatCurrency(viewTx.total_amount)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t.transactions.paid}</span>
              <span>{formatCurrency(viewTx.amount_paid)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>{t.transactions.due}</span>
              <span>{formatCurrency(viewTx.amount_due)}</span>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editTx)}
        onClose={() => setEditTx(null)}
        title={`${t.transactions.editTx} #${editTx?.id ?? ''}`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.voice.paymentStatus}
            </label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as PaymentStatus)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            >
              <option value="paid">{t.common.paid}</option>
              <option value="partial">{t.common.partial}</option>
              <option value="unpaid">{t.common.unpaid}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.voice.amountPaid}
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={editPaid}
              onChange={(e) => setEditPaid(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm font-semibold tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.notes}
            </label>
            <input
              type="text"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTx(null)}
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

      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title={t.transactions.reverseTx}
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          {t.transactions.reverseConfirm}
        </p>
        <div className="flex justify-end gap-2">
          <button
            onClick={() => setReverseTarget(null)}
            className="px-4 py-2 rounded-xl glass-subtle text-sm font-semibold"
          >
            {t.common.cancel}
          </button>
          <button
            onClick={handleReverse}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
          >
            {t.common.confirm}
          </button>
        </div>
      </Modal>
    </div>
  );
};
