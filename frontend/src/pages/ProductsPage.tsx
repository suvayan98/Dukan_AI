import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Package,
  AlertTriangle,
  ArrowUpDown,
  History,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { Product, ProductUnit, StockMovement } from '../types';
import { useApp } from '../context/AppContext';
import { Modal } from '../components/Modal';
import { formatCurrency, formatDateTime } from '../utils/format';

const UNITS: ProductUnit[] = ['kg', 'gram', 'litre', 'ml', 'piece', 'packet', 'dozen'];

export const ProductsPage: React.FC = () => {
  const { t, showToast } = useApp();

  const [products, setProducts] = useState<Product[]>([]);
  const [lowStockProducts, setLowStockProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [movementsOpen, setMovementsOpen] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Grains');
  const [unit, setUnit] = useState<ProductUnit>('kg');
  const [price, setPrice] = useState('');
  const [costPrice, setCostPrice] = useState('');
  const [stock, setStock] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');

  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [adjustType, setAdjustType] = useState<'in' | 'out' | 'adjustment'>('in');
  const [adjustQty, setAdjustQty] = useState('');
  const [adjustNotes, setAdjustNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const fetchProducts = async (q = search) => {
    setLoading(true);
    try {
      const [list, lowList] = await Promise.all([
        apiRequest<Product[]>(`/products?search=${encodeURIComponent(q)}`),
        apiRequest<Product[]>('/products/low-stock').catch(() => []),
      ]);
      setProducts(list);
      setLowStockProducts(lowList);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load products', 'error');
    } finally {
      setLoading(false);
    }
  };

  const openMovements = async () => {
    setMovementsOpen(true);
    try {
      const list = await apiRequest<StockMovement[]>('/products/stock-movements');
      setMovements(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load stock movements', 'error');
    }
  };

  useEffect(() => {
    fetchProducts('');
  }, []);

  const categories = ['all', ...Array.from(new Set(products.map((p) => p.category || 'General')))];

  const filtered = products.filter((p) => {
    if (categoryFilter !== 'all' && (p.category || 'General') !== categoryFilter) return false;
    return true;
  });

  const openAdd = () => {
    setEditing(null);
    setName('');
    setCategory('Grains');
    setUnit('kg');
    setPrice('');
    setCostPrice('');
    setStock('');
    setLowStockThreshold('5');
    setFormOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setName(p.name);
    setCategory(p.category || 'General');
    setUnit(p.unit);
    setPrice(String(p.price));
    setCostPrice(p.cost_price != null ? String(p.cost_price) : '');
    setStock(p.stock_quantity != null ? String(p.stock_quantity) : '');
    setLowStockThreshold(p.low_stock_threshold != null ? String(p.low_stock_threshold) : '5');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name,
        category,
        unit,
        price: Number(price),
        cost_price: costPrice ? Number(costPrice) : null,
        stock_quantity: stock ? Number(stock) : null,
        low_stock_threshold: lowStockThreshold ? Number(lowStockThreshold) : 5,
      };
      if (editing) {
        await apiRequest(`/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Product updated', 'success');
      } else {
        await apiRequest('/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Product added', 'success');
      }
      setFormOpen(false);
      fetchProducts(search);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save product', 'error');
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    try {
      await apiRequest(`/products/${adjustTarget.id}/stock`, {
        method: 'POST',
        body: JSON.stringify({
          movement_type: adjustType,
          quantity: Number(adjustQty),
          notes: adjustNotes,
        }),
      });
      showToast('Stock updated!', 'success');
      setAdjustTarget(null);
      setAdjustQty('');
      setAdjustNotes('');
      fetchProducts(search);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to adjust stock', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/products/${deleteTarget.id}`, { method: 'DELETE' });
      showToast('Product deleted', 'success');
      setDeleteTarget(null);
      fetchProducts(search);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
          {t.products.title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openMovements}
            className="px-4 py-2.5 rounded-xl glass-surface text-slate-700 dark:text-slate-200 font-semibold text-sm flex items-center gap-2 transition-colors"
          >
            <History className="w-4 h-4" />
            <span>Stock Movements</span>
          </button>
          <button
            onClick={openAdd}
            className="px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t.products.addProduct}</span>
          </button>
        </div>
      </div>

      {/* Low Stock Alert Banner */}
      {lowStockProducts.length > 0 && (
        <div className="glass-surface p-4 rounded-2xl border border-amber-300/70 dark:border-amber-800/70 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
              Low-stock alert: {lowStockProducts.length} item{lowStockProducts.length > 1 ? 's' : ''} need restocking
            </p>
            <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5 tabular-nums">
              {lowStockProducts
                .map((p) => `${p.name} (${p.stock_quantity ?? 0} ${p.unit})`)
                .join(' • ')}
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              fetchProducts(e.target.value);
            }}
            placeholder={t.common.search}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-surface text-sm outline-none focus:ring-2 focus:ring-brand-500/40"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-4 py-2.5 rounded-xl glass-surface text-sm font-medium outline-none"
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === 'all' ? t.common.all : cat}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl glass-surface opacity-60" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-surface rounded-2xl p-10 text-center text-slate-500">
          {t.common.noData}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => {
            const threshold = Number(p.low_stock_threshold ?? 5);
            const isLowStock =
              p.stock_quantity != null && Number(p.stock_quantity) <= threshold;
            return (
              <div
                key={p.id}
                className="glass-surface rounded-2xl p-5 flex flex-col justify-between gap-3 transition-colors hover:bg-white/85 dark:hover:bg-slate-900/80"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl glass-subtle text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 dark:text-white truncate">
                        {p.name}
                      </h3>
                      <p className="text-xs text-slate-500">{p.category || 'General'}</p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold text-base text-brand-600 dark:text-brand-400 tabular-nums">
                      {formatCurrency(p.price)}
                    </p>
                    <p className="text-[11px] text-slate-500">per {p.unit}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-black/5 dark:border-white/10 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 tabular-nums">
                      {t.products.stock}: {p.stock_quantity ?? '—'}
                    </span>
                    {isLowStock && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100/80 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Low Stock
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setAdjustTarget(p);
                        setAdjustType('in');
                        setAdjustQty('');
                        setAdjustNotes('');
                      }}
                      className="px-2 py-1.5 rounded-lg glass-subtle text-brand-600 dark:text-brand-400 font-medium flex items-center gap-1 transition-colors"
                      title="Adjust Stock"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      <span>Stock</span>
                    </button>
                    <button
                      onClick={() => openEdit(p)}
                      className="p-2 rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(p)}
                      className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Product Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t.products.editProduct : t.products.addProduct}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.name}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.products.category}
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.products.unit}
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProductUnit)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.products.price}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm font-semibold tabular-nums outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Cost Price (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm tabular-nums outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {t.products.stock}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm tabular-nums outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Low Stock Threshold
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm tabular-nums outline-none"
              />
            </div>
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

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Adjust Stock — ${adjustTarget?.name ?? ''}`}
      >
        <form onSubmit={handleAdjustStock} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Movement Type
            </label>
            <select
              value={adjustType}
              onChange={(e) => setAdjustType(e.target.value as 'in' | 'out' | 'adjustment')}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            >
              <option value="in">Stock In (+)</option>
              <option value="out">Stock Out (-)</option>
              <option value="adjustment">Set Exact Stock</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Quantity ({adjustTarget?.unit})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm font-semibold tabular-nums outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.notes}
            </label>
            <input
              type="text"
              value={adjustNotes}
              onChange={(e) => setAdjustNotes(e.target.value)}
              placeholder="New supplier batch / wastage"
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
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

      {/* Stock Movements Modal */}
      <Modal
        open={movementsOpen}
        onClose={() => setMovementsOpen(false)}
        title="Recent Stock Movements"
        maxWidthClass="max-w-2xl"
      >
        {movements.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">{t.common.noData}</p>
        ) : (
          <div className="space-y-2.5 max-h-[60vh] overflow-y-auto">
            {movements.map((m) => (
              <div
                key={m.id}
                className="p-3 rounded-xl glass-subtle flex items-center justify-between gap-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {m.product_name || `Product #${m.product_id}`}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {m.movement_type} • {formatDateTime(m.created_at)}
                    {m.notes ? ` • ${m.notes}` : ''}
                  </p>
                </div>
                <span className="font-semibold tabular-nums text-brand-600 dark:text-brand-400">
                  {m.movement_type === 'out' || m.movement_type === 'sale' ? '-' : '+'}
                  {m.quantity}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title={t.common.delete}
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
          {t.products.deleteConfirm}
        </p>
        <div className="flex justify-end gap-2">
          <button
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl glass-subtle text-sm font-semibold"
          >
            {t.common.cancel}
          </button>
          <button
            onClick={handleDelete}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors"
          >
            {t.common.delete}
          </button>
        </div>
      </Modal>
    </div>
  );
};
