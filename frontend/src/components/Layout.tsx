import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Mic,
  Users,
  Receipt,
  BookOpen,
  Package,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Wifi,
  WifiOff,
  Store,
  ChevronDown,
  Menu,
  X,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApp } from '../context/AppContext';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const {
    t,
    language,
    toggleLanguage,
    darkMode,
    toggleDarkMode,
    isOnline,
    globalSearch,
    setGlobalSearch,
    pendingSyncCount,
    isSyncing,
    syncNow,
  } = useApp();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { to: '/', label: t.nav.dashboard, icon: LayoutDashboard },
    { to: '/voice', label: t.nav.voice, icon: Mic },
    { to: '/customers', label: t.nav.customers, icon: Users },
    { to: '/transactions', label: t.nav.transactions, icon: Receipt },
    { to: '/udhaar', label: t.nav.udhaar, icon: BookOpen },
    { to: '/products', label: t.nav.products, icon: Package },
    { to: '/reports', label: t.nav.reports, icon: BarChart3 },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (globalSearch.trim()) {
      navigate(`/transactions?search=${encodeURIComponent(globalSearch.trim())}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-neutral-900 dark:text-neutral-100">
      {/* Top Translucent Navigation Bar */}
      <header className="sticky top-0 z-40 glass-bar border-b no-print">
        <div className="flex items-center justify-between h-14 px-4 lg:px-6 gap-4">
          {/* Left: Brand & Shop Name */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" strokeWidth={1.5} /> : <Menu className="w-5 h-5" strokeWidth={1.5} />}
            </button>
            <NavLink to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center text-white">
                <Mic className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div className="hidden sm:block">
                <span className="font-semibold text-neutral-900 dark:text-neutral-100 tracking-tight text-[15px] block leading-none">
                  {t.appName}
                </span>
                <span className="text-[11px] font-normal text-neutral-500 dark:text-neutral-400 flex items-center gap-1 mt-1">
                  <Store className="w-3 h-3" strokeWidth={1.5} />
                  <span className="truncate max-w-[160px]">{user?.shop_name || 'Kirana Store'}</span>
                </span>
              </div>
            </NavLink>
          </div>

          {/* Center: Global Search */}
          <form onSubmit={handleSearchSubmit} className="hidden md:flex flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.5} />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t.common.globalSearch}
                className="w-full pl-9 pr-4 py-1.5 text-sm rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border border-transparent focus:border-brand-600/40 focus:bg-white/80 dark:focus:bg-neutral-900/80 outline-none transition-colors text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400"
              />
            </div>
          </form>

          {/* Right: Sync, Connectivity, Lang, Theme, Notifications, Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Offline Queue Sync Pill */}
            {pendingSyncCount > 0 ? (
              <button
                type="button"
                onClick={syncNow}
                disabled={isSyncing || !isOnline}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50/90 text-amber-700 border border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70 transition-colors disabled:opacity-60 tabular-nums"
                title="Click to sync pending offline transactions"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{pendingSyncCount} pending sync</span>
              </button>
            ) : (
              <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium glass-subtle text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Synced</span>
              </div>
            )}

            {/* Online/Offline Status */}
            <div
              title={isOnline ? t.common.online : t.common.offline}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium glass-subtle text-neutral-600 dark:text-neutral-300"
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              {isOnline ? <Wifi className="w-3.5 h-3.5 text-neutral-500" strokeWidth={1.5} /> : <WifiOff className="w-3.5 h-3.5 text-amber-500" strokeWidth={1.5} />}
              <span>{isOnline ? t.common.online : t.common.offline}</span>
            </div>

            {/* Language Toggle */}
            <button
              onClick={toggleLanguage}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium glass-subtle text-neutral-700 dark:text-neutral-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.08] transition-colors min-h-[32px]"
              title="Switch Language (EN / हिं)"
            >
              {language === 'en' ? 'EN / हिं' : 'हिं / EN'}
            </button>

            {/* Dark Mode Toggle */}
            <button
              onClick={toggleDarkMode}
              className="p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors min-h-[32px] min-w-[32px] flex items-center justify-center"
              aria-label="Toggle Dark Mode"
            >
              {darkMode ? <Sun className="w-4 h-4 text-neutral-300" strokeWidth={1.5} /> : <Moon className="w-4 h-4" strokeWidth={1.5} />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors relative"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" strokeWidth={1.5} />
                <span className="w-1.5 h-1.5 rounded-full bg-brand-600 absolute top-1.5 right-1.5" />
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl glass-surface p-4 z-50">
                  <p className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                    Status and tips
                  </p>
                  <div className="space-y-2 text-sm">
                    <div className="p-3 rounded-xl glass-subtle text-neutral-700 dark:text-neutral-200">
                      <p className="font-medium text-neutral-900 dark:text-neutral-100 text-xs">
                        Voice billing ready
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
                        {t.voice.internetNote}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 flex items-center justify-center text-xs font-medium">
                  {(user?.name || 'S').charAt(0).toUpperCase()}
                </div>
                <span className="hidden lg:block text-sm font-medium text-neutral-700 dark:text-neutral-200 max-w-[110px] truncate">
                  {user?.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-neutral-400 hidden lg:block" strokeWidth={1.5} />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl glass-surface py-1.5 z-50">
                  <div className="px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                      {user?.name}
                    </p>
                    <p className="text-xs text-neutral-500 truncate">{user?.email}</p>
                  </div>
                  <NavLink
                    to="/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 px-4 py-2 text-sm text-neutral-700 dark:text-neutral-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
                  >
                    <Settings className="w-4 h-4 text-neutral-500" strokeWidth={1.5} />
                    {t.nav.settings}
                  </NavLink>
                  <button
                    onClick={logout}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <LogOut className="w-4 h-4" strokeWidth={1.5} />
                    {t.common.logout}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/25 backdrop-blur-sm no-print"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 h-full glass-surface rounded-none p-4 flex flex-col gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-2 border-b border-black/[0.06] dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-brand-600 text-white flex items-center justify-center">
                  <Mic className="w-4 h-4" strokeWidth={1.75} />
                </div>
                <div>
                  <p className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">{t.appName}</p>
                  <p className="text-xs text-neutral-500">{user?.shop_name}</p>
                </div>
              </div>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-neutral-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              >
                <X className="w-5 h-5" strokeWidth={1.5} />
              </button>
            </div>
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-black/[0.06] dark:bg-white/[0.1] text-neutral-900 dark:text-white'
                      : 'text-neutral-600 dark:text-neutral-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                  }`
                }
              >
                <item.icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}

      {/* Body: Sidebar + Main */}
      <div className="flex flex-1">
        {/* Desktop Translucent Sidebar */}
        <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 md:top-14 glass-bar border-r p-3 gap-0.5 no-print">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-black/[0.06] dark:bg-white/[0.1] text-neutral-900 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-neutral-900 dark:hover:text-neutral-100'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-brand-600 dark:text-brand-500' : 'text-neutral-500 dark:text-neutral-400'
                    }`}
                    strokeWidth={1.5}
                  />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </aside>

        {/* Main Content */}
        <main className="flex-1 md:pl-60 pb-24 md:pb-8">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Translucent Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 glass-bar border-t safe-bottom no-print">
        <div className="grid grid-cols-5 items-center h-16 px-1">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                isActive ? 'text-brand-600 dark:text-brand-500' : 'text-neutral-500 dark:text-neutral-400'
              }`
            }
          >
            <LayoutDashboard className="w-5 h-5" strokeWidth={1.5} />
            <span>{t.nav.dashboard}</span>
          </NavLink>

          <NavLink
            to="/customers"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                isActive ? 'text-brand-600 dark:text-brand-500' : 'text-neutral-500 dark:text-neutral-400'
              }`
            }
          >
            <Users className="w-5 h-5" strokeWidth={1.5} />
            <span>{t.nav.customers}</span>
          </NavLink>

          {/* Center Mic Button */}
          <div className="flex justify-center -mt-5">
            <NavLink
              to="/voice"
              className="w-13 h-13 w-[52px] h-[52px] rounded-full bg-brand-600 hover:bg-brand-700 text-white flex items-center justify-center shadow-soft ring-4 ring-[#f5f5f7] dark:ring-[#0b0b0d] active:scale-95 transition-transform"
              aria-label={t.nav.voice}
            >
              <Mic className="w-5 h-5" strokeWidth={1.75} />
            </NavLink>
          </div>

          <NavLink
            to="/udhaar"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                isActive ? 'text-brand-600 dark:text-brand-500' : 'text-neutral-500 dark:text-neutral-400'
              }`
            }
          >
            <BookOpen className="w-5 h-5" strokeWidth={1.5} />
            <span>{t.nav.udhaar.split(' ')[0]}</span>
          </NavLink>

          <NavLink
            to="/transactions"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium ${
                isActive ? 'text-brand-600 dark:text-brand-500' : 'text-neutral-500 dark:text-neutral-400'
              }`
            }
          >
            <Receipt className="w-5 h-5" strokeWidth={1.5} />
            <span>{t.nav.transactions}</span>
          </NavLink>
        </div>
      </nav>
    </div>
  );
};
