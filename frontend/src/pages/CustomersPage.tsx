import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  ArrowLeft,
  Phone,
  MapPin,
  IndianRupee,
  Printer,
  MessageCircle,
  Award,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { Customer, WhatsAppLog } from '../types';
import { useApp } from '../context/AppContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatDateTime, getStatusBadgeClass } from '../utils/format';

export const CustomersPage: React.FC = () => {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { t, showToast } = useApp();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [profileTab, setProfileTab] = useState<'transactions' | 'payments'>('transactions');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payNotes, setPayNotes] = useState('');

  const fetchCustomers = async (q = search) => {
    setLoading(true);
    try {
      const list = await apiRequest<Customer[]>(`/customers?search=${encodeURIComponent(q)}`);
      setCustomers(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load customers', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomerDetail = async (customerId: string) => {
    setLoading(true);
    try {
      const detail = await apiRequest<Customer>(`/customers/${customerId}`);
      setSelectedCustomer(detail);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load customer', 'error');
      navigate('/customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (id) {
      fetchCustomerDetail(id);
    } else {
      setSelectedCustomer(null);
      fetchCustomers(search);
    }
  }, [id]);

  const openAdd = () => {
    setEditing(null);
    setFormName('');
    setFormPhone('');
    setFormAddress('');
    setFormOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setFormName(c.name);
    setFormPhone(c.phone || '');
    setFormAddress(c.address || '');
    setFormOpen(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiRequest(`/customers/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ name: formName, phone: formPhone, address: formAddress }),
        });
        showToast('Customer updated', 'success');
      } else {
        await apiRequest('/customers', {
          method: 'POST',
          body: JSON.stringify({ name: formName, phone: formPhone, address: formAddress }),
        });
        showToast('Customer added', 'success');
      }
      setFormOpen(false);
      if (id) fetchCustomerDetail(id);
      else fetchCustomers(search);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleDeleteCustomer = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/customers/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('Customer deleted', 'success');
      setDeleteTarget(null);
      if (id) navigate('/customers');
      else fetchCustomers(search);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: selectedCustomer.id,
          amount: Number(payAmount),
          payment_method: payMethod,
          notes: payNotes,
        }),
      });
      showToast('Payment recorded!', 'success');
      setPayOpen(false);
      setPayAmount('');
      setPayNotes('');
      fetchCustomerDetail(String(selectedCustomer.id));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Payment failed', 'error');
    }
  };

  const handleShareBalance = async (c: Customer) => {
    try {
      const res = await apiRequest<WhatsAppLog>('/whatsapp/share-balance', {
        method: 'POST',
        body: JSON.stringify({ customer_id: c.id }),
      });
      if (res.status === 'not_configured') {
        showToast(res.error_message || 'WhatsApp Business API not configured on backend', 'info');
      } else if (res.status === 'failed') {
        showToast(res.error_message || 'WhatsApp message failed', 'error');
      } else {
        showToast('Balance shared on WhatsApp!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'WhatsApp share failed', 'error');
    }
  };

  if (id && selectedCustomer) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <button
            onClick={() => navigate('/customers')}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.customers.title}</span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleShareBalance(selectedCustomer)}
              className="px-3.5 py-2 rounded-xl glass-surface text-emerald-600 dark:text-emerald-400 text-sm font-semibold flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Share Balance</span>
            </button>
            <button
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl glass-surface text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>{t.common.print}</span>
            </button>
            <button
              onClick={() => {
                setPayAmount(String(selectedCustomer.outstanding_balance || ''));
                setPayOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors"
            >
              <IndianRupee className="w-4 h-4" />
              <span>{t.customers.recordPayment}</span>
            </button>
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 text-xl font-semibold flex items-center justify-center">
                {selectedCustomer.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
                  {selectedCustomer.name}
                </h1>
                <div className="flex flex-wrap gap-3 text-xs text-slate-500 mt-1">
                  {selectedCustomer.phone && (
                    <span className="flex items-center gap-1 tabular-nums">
                      <Phone className="w-3.5 h-3.5" /> {selectedCustomer.phone}
                    </span>
                  )}
                  {selectedCustomer.address && (
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" /> {selectedCustomer.address}
                    </span>
                  )}
                  <span className="flex items-center gap-1 text-brand-600 dark:text-brand-400 font-medium tabular-nums">
                    <Award className="w-3.5 h-3.5" />
                    {selectedCustomer.loyalty_points ?? 0} pts • {selectedCustomer.purchase_count ?? 0} visits
                  </span>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 rounded-xl glass-subtle">
                <p className="text-[11px] text-slate-500">{t.customers.totalPurchases}</p>
                <p className="text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(selectedCustomer.total_purchases)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                  {t.customers.totalPaid}
                </p>
                <p className="text-base font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  {formatCurrency(selectedCustomer.total_paid)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/60 dark:border-rose-800/50">
                <p className="text-[11px] text-rose-700 dark:text-rose-300">
                  {t.customers.outstanding}
                </p>
                <p className="text-base font-semibold text-rose-700 dark:text-rose-300 tabular-nums">
                  {formatCurrency(selectedCustomer.outstanding_balance)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex gap-2 no-print">
          <button
            onClick={() => setProfileTab('transactions')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors tabular-nums ${
              profileTab === 'transactions'
                ? 'bg-brand-600 text-white'
                : 'glass-surface text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.customers.transactionsTab} ({selectedCustomer.transactions?.length ?? 0})
          </button>
          <button
            onClick={() => setProfileTab('payments')}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors tabular-nums ${
              profileTab === 'payments'
                ? 'bg-brand-600 text-white'
                : 'glass-surface text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.customers.paymentsTab} ({selectedCustomer.payments?.length ?? 0})
          </button>
        </div>

        <div className="glass-surface rounded-2xl p-5 space-y-3">
          {profileTab === 'transactions' ? (
            (selectedCustomer.transactions ?? []).length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-6">{t.common.noData}</p>
            ) : (
              selectedCustomer.transactions?.map((tx) => (
                <div
                  key={tx.id}
                  className="p-4 rounded-xl glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
                      {t.transactions.billNo}
                      {tx.id}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {formatDateTime(tx.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${getStatusBadgeClass(
                        tx.payment_status,
                        tx.status === 'reversed'
                      )}`}
                    >
                      {tx.status === 'reversed' ? t.common.reversed : tx.payment_status}
                    </span>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold text-sm">{formatCurrency(tx.total_amount)}</p>
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        Due: {formatCurrency(tx.amount_due)}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )
          ) : (selectedCustomer.payments ?? []).length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-6">{t.common.noData}</p>
          ) : (
            selectedCustomer.payments?.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl glass-subtle flex items-center justify-between"
              >
                <div>
                  <p className="font-semibold text-sm capitalize text-slate-900 dark:text-white">
                    {p.payment_method}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {formatDateTime(p.created_at)}
                  </p>
                  {p.notes && <p className="text-xs text-slate-400 mt-0.5">{p.notes}</p>}
                </div>
                <p className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  +{formatCurrency(p.amount)}
                </p>
              </div>
            ))
          )}
        </div>

        <Modal open={payOpen} onClose={() => setPayOpen(false)} title={t.customers.recordPayment}>
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.udhaar.amount}
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm font-semibold tabular-nums outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.udhaar.paymentMethod}
              </label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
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
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPayOpen(false)}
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
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          {t.customers.title}
        </h1>
        <button
          onClick={openAdd}
          className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{t.customers.addCustomer}</span>
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchCustomers(search);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              fetchCustomers(e.target.value);
            }}
            placeholder={t.common.search}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-surface text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </div>
      </form>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-2xl glass-surface opacity-60" />
          ))}
        </div>
      ) : customers.length === 0 ? (
        <div className="glass-surface rounded-2xl p-10 text-center text-slate-500">
          {t.common.noData}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {customers.map((c) => (
            <div
              key={c.id}
              className="glass-surface rounded-2xl p-5 transition-colors hover:bg-white/85 dark:hover:bg-slate-900/80 flex flex-col justify-between gap-4"
            >
              <div
                onClick={() => navigate(`/customers/${c.id}`)}
                className="cursor-pointer flex items-start justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 font-semibold flex items-center justify-center shrink-0">
                    {c.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                      {c.name}
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums">{c.phone || '—'}</p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-slate-500">{t.customers.outstanding}</p>
                  <p
                    className={`font-semibold text-base tabular-nums ${
                      Number(c.outstanding_balance) > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(c.outstanding_balance)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-black/5 dark:border-white/10 text-xs">
                <button
                  onClick={() => navigate(`/customers/${c.id}`)}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  {t.transactions.viewDetails} →
                </button>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEdit(c)}
                    className="p-2 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    aria-label="Edit"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(c)}
                    className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    aria-label="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t.customers.editCustomer : t.customers.addCustomer}
      >
        <form onSubmit={handleSaveCustomer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.name}
            </label>
            <input
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.phone}
            </label>
            <input
              type="tel"
              value={formPhone}
              onChange={(e) => setFormPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.address}
            </label>
            <input
              type="text"
              value={formAddress}
              onChange={(e) => setFormAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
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
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t.common.delete}
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          {t.customers.deleteConfirm}
        </p>
        <div className="flex justify-end gap-2">
          <button
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl glass-subtle text-sm font-semibold"
          >
            {t.common.cancel}
          </button>
          <button
            onClick={handleDeleteCustomer}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
          >
            {t.common.delete}
          </button>
        </div>
      </Modal>
    </div>
  );
};
