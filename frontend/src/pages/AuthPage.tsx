import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Mic, Sparkles, ArrowRight, Store, Phone, Mail, Lock, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';

export const AuthPage: React.FC = () => {
  const { login, register, demoLogin } = useAuth();
  const { t, language, toggleLanguage, showToast } = useApp();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [shopName, setShopName] = useState('');
  const [phone, setPhone] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, password, shop_name: shopName, phone });
      }
      showToast(mode === 'login' ? 'Welcome back!' : 'Shop account created!', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Authentication failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    try {
      await demoLogin();
      showToast('Logged into Sharma Kirana Store (Demo)', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Demo login failed', 'error');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md flex justify-end mb-4">
        <button
          onClick={toggleLanguage}
          className="glass-surface px-3.5 py-1.5 rounded-xl text-xs font-semibold text-brand-600 dark:text-brand-400 transition-colors hover:bg-white/90 dark:hover:bg-slate-800/80"
        >
          {language === 'en' ? 'हिंदी में देखें (हिं)' : 'Switch to English (EN)'}
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="w-full max-w-md glass-surface rounded-3xl p-6 sm:p-8"
      >
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-brand-600 flex items-center justify-center text-white shadow-soft mb-3">
            <Mic className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white tracking-tight">
            {t.appName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {mode === 'login' ? t.auth.loginSubtitle : t.auth.registerSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDemoLogin}
          disabled={demoLoading}
          className="w-full py-3.5 px-4 rounded-2xl bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm shadow-soft flex items-center justify-center gap-2 transition-[transform,opacity,background-color] active:scale-[0.99] disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" />
          <span>{demoLoading ? t.common.loading : t.auth.demoLogin}</span>
        </button>
        <p className="text-xs text-center text-slate-500 dark:text-slate-400 mt-2 mb-6">
          {t.auth.demoHint}
        </p>

        <div className="relative flex py-2 items-center mb-5">
          <div className="flex-grow border-t border-black/10 dark:border-white/10" />
          <span className="flex-shrink mx-3 text-xs font-medium text-slate-400">
            {mode === 'login' ? t.auth.signIn : t.auth.createAccount}
          </span>
          <div className="flex-grow border-t border-black/10 dark:border-white/10" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.auth.ownerName}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ramesh Sharma"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40 transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.auth.shopName}
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="Sharma Kirana Store"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40 transition-colors"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  {t.auth.phone}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl glass-subtle text-sm tabular-nums outline-none focus:ring-2 focus:ring-brand-500/40 transition-colors"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.auth.email}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ramesh@sharmakirana.in"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              {t.auth.password}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl glass-subtle text-sm outline-none focus:ring-2 focus:ring-brand-500/40 transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <span>{loading ? t.common.loading : mode === 'login' ? t.auth.signIn : t.auth.createAccount}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
          {mode === 'login' ? (
            <>
              {t.auth.noAccount}{' '}
              <button
                type="button"
                onClick={() => setMode('register')}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                {t.auth.registerLink}
              </button>
            </>
          ) : (
            <>
              {t.auth.hasAccount}{' '}
              <button
                type="button"
                onClick={() => setMode('login')}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                {t.auth.loginLink}
              </button>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
