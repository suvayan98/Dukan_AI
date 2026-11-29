import React, { useEffect, useRef, useState } from 'react';
import {
  Store,
  Globe,
  Moon,
  Sun,
  Download,
  Upload,
  ShieldCheck,
  Wifi,
  FileText,
  Users,
  Plus,
} from 'lucide-react';
import { apiDownload, apiRequest } from '../api/client';
import { AuditLog, Employee, EmployeeRole, ShopSettings } from '../types';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';
import { formatDateTime } from '../utils/format';

export const SettingsPage: React.FC = () => {
  const { t, language, setLanguage, darkMode, setDarkMode, showToast } = useApp();
  const { user, refreshUser } = useAuth();

  const [shop, setShop] = useState<ShopSettings>({
    name: '',
    owner_name: '',
    phone: '',
    address: '',
  });
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empRole, setEmpRole] = useState<EmployeeRole>('cashier');

  const [saving, setSaving] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const canManageTeam = user?.role === 'owner' || user?.role === 'manager';

  const loadSettings = async () => {
    try {
      const [shopData, auditData, empData] = await Promise.all([
        apiRequest<ShopSettings>('/settings/shop'),
        apiRequest<AuditLog[]>('/audit-logs'),
        canManageTeam ? apiRequest<Employee[]>('/employees').catch(() => []) : Promise.resolve([]),
      ]);
      setShop(shopData);
      setLogs(auditData);
      setEmployees(empData);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load settings', 'error');
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/settings/shop', {
        method: 'PUT',
        body: JSON.stringify(shop),
      });
      await refreshUser();
      showToast('Shop settings saved', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBackup = async () => {
    try {
      await apiDownload('/settings/backup', `dukaanvoice-backup-${Date.now()}.json`);
      showToast('Backup downloaded!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed', 'error');
    }
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await apiRequest('/settings/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      });
      showToast('Backup restored!', 'success');
      loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid backup file', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/employees', {
        method: 'POST',
        body: JSON.stringify({
          name: empName,
          email: empEmail,
          password: empPassword,
          role: empRole,
        }),
      });
      showToast('Team member added!', 'success');
      setEmpModalOpen(false);
      setEmpName('');
      setEmpEmail('');
      setEmpPassword('');
      loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add employee', 'error');
    }
  };

  const handleToggleEmployee = async (emp: Employee, updates: Partial<Employee>) => {
    try {
      await apiRequest(`/employees/${emp.id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      showToast('Employee updated', 'success');
      loadSettings();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update employee', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
        {t.settings.title}
      </h1>

      <div className="glass-surface p-4 rounded-2xl flex items-start gap-3">
        <Wifi className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
        <div>
          <h2 className="font-semibold text-sm text-slate-900 dark:text-white">
            {t.settings.connectivityTitle}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            {t.settings.connectivityDesc}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveShop} className="glass-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Store className="w-5 h-5 text-brand-600 dark:text-brand-400" />
            <h2 className="font-semibold text-slate-900 dark:text-white">
              {t.settings.shopProfile}
            </h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.auth.shopName}
            </label>
            <input
              type="text"
              required
              value={shop.name || ''}
              onChange={(e) => setShop({ ...shop, name: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.phone}
            </label>
            <input
              type="tel"
              value={shop.phone || ''}
              onChange={(e) => setShop({ ...shop, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm tabular-nums outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.address}
            </label>
            <input
              type="text"
              value={shop.address || ''}
              onChange={(e) => setShop({ ...shop, address: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm transition-colors disabled:opacity-60"
          >
            {saving ? t.common.loading : t.common.save}
          </button>
        </form>

        <div className="space-y-6">
          <div className="glass-surface rounded-2xl p-5 space-y-4">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              {t.settings.appearance}
            </h2>

            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                <span className="text-sm font-medium">{t.settings.languagePref}</span>
              </div>
              <div className="inline-flex rounded-xl glass-subtle p-1">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    language === 'en'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('hi')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    language === 'hi'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  हिं
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between py-2 border-t border-black/5 dark:border-white/10">
              <div className="flex items-center gap-2.5">
                {darkMode ? (
                  <Moon className="w-4 h-4 text-brand-400" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
                <span className="text-sm font-medium">{t.settings.darkMode}</span>
              </div>
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                className={`w-12 h-6 rounded-full transition-colors relative ${
                  darkMode ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition-[transform] ${
                    darkMode ? 'translate-x-6 left-0.5' : 'translate-x-0 left-0.5'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="glass-surface rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              <h2 className="font-semibold text-slate-900 dark:text-white">
                {t.settings.backupRestore}
              </h2>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={handleBackup}
                className="px-4 py-2.5 rounded-xl glass-subtle text-brand-600 dark:text-brand-400 text-sm font-semibold flex items-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t.settings.downloadBackup}</span>
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="px-4 py-2.5 rounded-xl glass-subtle text-slate-700 dark:text-slate-200 text-sm font-semibold flex items-center gap-2 transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>{t.settings.restoreBackup}</span>
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept="application/json"
                onChange={handleRestore}
                className="hidden"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Employee Management & RBAC */}
      {canManageTeam && (
        <div className="glass-surface rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-brand-600 dark:text-brand-400" />
              <h2 className="font-semibold text-slate-900 dark:text-white">
                Employee Management & Roles
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setEmpModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors self-start"
            >
              <Plus className="w-4 h-4" />
              <span>Add Staff Member</span>
            </button>
          </div>

          <div className="p-3 rounded-xl glass-subtle text-xs text-slate-600 dark:text-slate-300 space-y-1">
            <p>
              <strong>Owner:</strong> Full access (billing, reversals, inventory, backups, team management).
            </p>
            <p>
              <strong>Manager:</strong> Billing, inventory, reports, and adding cashiers.
            </p>
            <p>
              <strong>Cashier:</strong> Voice billing, customer ledger & payments (cannot reverse bills or delete records).
            </p>
          </div>

          {employees.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-3">{t.common.noData}</p>
          ) : (
            <div className="space-y-2.5">
              {employees.map((emp) => (
                <div
                  key={emp.id}
                  className="p-3.5 rounded-xl glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold text-sm text-slate-900 dark:text-white">
                      {emp.name}
                    </p>
                    <p className="text-xs text-slate-500">{emp.email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {user?.role === 'owner' && emp.id !== user.id ? (
                      <>
                        <select
                          value={emp.role}
                          onChange={(e) =>
                            handleToggleEmployee(emp, { role: e.target.value as EmployeeRole })
                          }
                          className="px-2.5 py-1.5 rounded-lg glass-surface text-xs font-medium capitalize outline-none"
                        >
                          <option value="manager">manager</option>
                          <option value="cashier">cashier</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleToggleEmployee(emp, { is_active: !emp.is_active })}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            emp.is_active
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                          }`}
                        >
                          {emp.is_active ? 'Active' : 'Inactive'}
                        </button>
                      </>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold capitalize glass-surface">
                        {emp.role}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="glass-surface rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <FileText className="w-5 h-5 text-brand-600 dark:text-brand-400" />
          <h2 className="font-semibold text-slate-900 dark:text-white">{t.settings.auditLogs}</h2>
        </div>
        {logs.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-4">{t.common.noData}</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {logs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl glass-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div>
                  <span className="font-semibold text-brand-600 dark:text-brand-400">
                    {log.action}
                  </span>{' '}
                  <span className="text-slate-700 dark:text-slate-200 font-medium tabular-nums">
                    ({log.entity_type} #{log.entity_id ?? '—'})
                  </span>
                  {log.details && <p className="text-slate-500 mt-0.5">{log.details}</p>}
                </div>
                <span className="text-slate-400 shrink-0 tabular-nums">
                  {formatDateTime(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={empModalOpen}
        onClose={() => setEmpModalOpen(false)}
        title="Add Staff Member"
      >
        <form onSubmit={handleAddEmployee} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.common.name}
            </label>
            <input
              type="text"
              required
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.auth.email}
            </label>
            <input
              type="email"
              required
              value={empEmail}
              onChange={(e) => setEmpEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.auth.password}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={empPassword}
              onChange={(e) => setEmpPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Role
            </label>
            <select
              value={empRole}
              onChange={(e) => setEmpRole(e.target.value as EmployeeRole)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none"
            >
              <option value="cashier">Cashier</option>
              {user?.role === 'owner' && <option value="manager">Manager</option>}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEmpModalOpen(false)}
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
