import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  IndianRupee,
  Laptop,
  LayoutList,
  LogOut,
  Menu,
  Printer,
  QrCode,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppView, AuthUser, DashboardTab, PrintJob, ShopConfig } from './types/print';
import { DEFAULT_SHOP_ID } from './utils/defaults';
import { triggerBrowserPrintJob } from './utils/printAgentFiles';
import { useShopSync } from './hooks/useShopSync';
import { LoginScreen } from './components/auth/LoginScreen';
import { QueueOverview } from './components/dashboard/QueueOverview';
import { PricingPanel } from './components/dashboard/PricingPanel';
import { KioskOptionsPanel } from './components/dashboard/KioskOptionsPanel';
import { PrintersSafeguardsPanel } from './components/dashboard/PrintersSafeguardsPanel';
import { QrStandeePanel } from './components/dashboard/QrStandeePanel';
import { DeviceBindingPanel } from './components/dashboard/DeviceBindingPanel';
import { CustomerKiosk } from './components/kiosk/CustomerKiosk';

function getInitialRoute(): { view: AppView; shopId: string } {
  if (typeof window === 'undefined') return { view: 'dashboard', shopId: DEFAULT_SHOP_ID };
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get('view');
  const shopParam = params.get('shop');
  return {
    view: viewParam === 'kiosk' ? 'kiosk' : 'dashboard',
    shopId: shopParam || DEFAULT_SHOP_ID,
  };
}

const NAV_ITEMS: {
  id: DashboardTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'queue', label: 'Print Queue', icon: LayoutList },
  { id: 'pricing', label: 'Pricing & Rates', icon: IndianRupee },
  { id: 'options', label: 'Kiosk Options', icon: SlidersHorizontal },
  { id: 'printers', label: 'Printers & Safety', icon: Printer },
  { id: 'standee', label: 'QR Standee', icon: QrCode },
  { id: 'binding', label: 'PC Binding', icon: Laptop },
];

export default function App() {
  const initial = useMemo(() => getInitialRoute(), []);
  const [view, setView] = useState<AppView>(initial.view);
  const [activeTab, setActiveTab] = useState<DashboardTab>('queue');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // In-memory auth session state (never stored in localStorage / sessionStorage)
  const [authChecked, setAuthChecked] = useState(false);
  const [hasAccounts, setHasAccounts] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [loginShopSeed, setLoginShopSeed] = useState<ShopConfig | null>(null);
  const [loginJobsSeed, setLoginJobsSeed] = useState<PrintJob[] | null>(null);

  const activeShopId = authUser?.shopId || initial.shopId;

  useEffect(() => {
    let active = true;
    async function checkAuthStatus() {
      try {
        const res = await fetch('/api/auth/status');
        if (res.ok) {
          const data = (await res.json()) as { hasAccounts: boolean };
          if (active) setHasAccounts(Boolean(data.hasAccounts));
        }
      } catch {
        // leave default
      } finally {
        if (active) setAuthChecked(true);
      }
    }
    checkAuthStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleAuthExpired = useCallback(() => {
    setAuthToken(null);
    setAuthUser(null);
    setLoginShopSeed(null);
    setLoginJobsSeed(null);
  }, []);

  const handleLogout = useCallback(async () => {
    const currentToken = authToken;
    handleAuthExpired();
    setMobileMenuOpen(false);
    if (currentToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {
        // ignore network error during logout
      }
    }
  }, [authToken, handleAuthExpired]);

  const {
    shop,
    jobs,
    saving,
    connected,
    updateShop,
    sendHeartbeat,
    createJob,
    updateJob,
    deleteJob,
    rotateAgentKey,
    sendTestPrint,
  } = useShopSync(activeShopId, {
    isKiosk: view === 'kiosk',
    authToken,
    initialShop: loginShopSeed,
    initialJobs: loginJobsSeed,
    onAuthExpired: handleAuthExpired,
  });

  // Track jobs already triggered by Browser Auto-Print so each prints exactly once
  const autoPrintedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (view !== 'dashboard' || !authToken || !shop.deviceBinding.browserAutoPrint) return;
    if (shop.printerStatus !== 'online' || !shop.safeguards.autoPrintPaidJobs) return;
    for (const job of jobs) {
      if (job.status !== 'queued' || !job.previewDataUrl) continue;
      if (autoPrintedIdsRef.current.has(job.id)) continue;
      autoPrintedIdsRef.current.add(job.id);
      const result = triggerBrowserPrintJob(job);
      if (result.ok) {
        updateJob(job.id, { status: 'printing', progressPages: 0 });
      }
      break;
    }
  }, [
    jobs,
    view,
    authToken,
    shop.deviceBinding.browserAutoPrint,
    shop.printerStatus,
    shop.safeguards.autoPrintPaidJobs,
    updateJob,
  ]);

  // Live trial countdown formatted like screenshot top strip
  const [trialLabel, setTrialLabel] = useState('1d 23h 51m 23s');
  useEffect(() => {
    const updateClock = () => {
      const target = new Date(shop.deviceBinding.trialEndsAt).getTime();
      const diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
      const d = Math.floor(diff / 86400);
      const h = Math.floor((diff % 86400) / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      setTrialLabel(
        `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, [shop.deviceBinding.trialEndsAt]);

  const switchView = (nextView: AppView) => {
    setView(nextView);
    setMobileMenuOpen(false);
    try {
      const url = new URL(window.location.href);
      if (nextView === 'kiosk') {
        url.searchParams.set('view', 'kiosk');
        url.searchParams.set('shop', activeShopId);
      } else {
        url.searchParams.delete('view');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // ignore
    }
  };

  // Public Customer QR Kiosk — zero login required!
  if (view === 'kiosk') {
    return (
      <CustomerKiosk
        shop={shop}
        jobs={jobs}
        onCreateJob={createJob}
        onSwitchToDashboard={() => switchView('dashboard')}
      />
    );
  }

  // Wait briefly for auth status check on boot
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-[#f6f7f9] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e11d5a] text-white">
            <Printer className="h-5 w-5" />
          </div>
          <p className="text-xs font-semibold">Loading Scan&amp;Prints...</p>
        </div>
      </div>
    );
  }

  // Require login for Shopkeeper Dashboard
  if (!authToken || !authUser) {
    return (
      <LoginScreen
        hasAccounts={hasAccounts}
        onSuccess={({ token, user, shop: loadedShop, jobs: loadedJobs }) => {
          setHasAccounts(true);
          setAuthToken(token);
          setAuthUser(user);
          setLoginShopSeed(loadedShop);
          setLoginJobsSeed(loadedJobs);
          setActiveTab('queue');
        }}
        onOpenKiosk={() => switchView('kiosk')}
      />
    );
  }

  const activeJobCount = jobs.filter((j) => j.status === 'queued' || j.status === 'printing').length;
  const initials = (shop.ownerName || authUser.ownerName || 'S')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col">
      {/* Slim Demo Trial Bar matching screenshots */}
      {shop.deviceBinding.demoTrialActive && (
        <div className="no-print flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-center text-xs font-semibold text-slate-950">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            Free Demo Trial Active:{' '}
            <span className="rounded bg-amber-400/70 px-1.5 py-0.5 font-mono font-bold tabular-nums">
              {trialLabel}
            </span>{' '}
            remaining
          </span>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-r border-slate-200 bg-white">
          <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e11d5a] text-white">
              <Printer className="h-4.5 w-4.5" />
            </div>
            <span className="text-lg font-extrabold tracking-tight text-[#111827]">
              Scan<span className="text-[#e11d5a]">&amp;</span>Prints
            </span>
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#111827] text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-[#111827]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.id === 'queue' && activeJobCount > 0 && (
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums ${
                        isActive ? 'text-rose-300' : 'text-[#e11d5a]'
                      }`}
                    >
                      {activeJobCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="border-t border-slate-100 p-3 space-y-2">
            <button
              type="button"
              onClick={() => switchView('kiosk')}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-[#e11d5a] hover:bg-rose-100 transition-colors"
            >
              <Smartphone className="h-4 w-4" />
              <span>Customer QR Kiosk</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
            <p className="px-2 text-center font-mono text-[11px] text-slate-400">
              {connected ? 'Live sync active' : 'Reconnecting...'}
            </p>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            className="no-print fixed inset-0 z-50 flex lg:hidden bg-slate-900/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          >
            <aside
              className="flex w-72 max-w-[82vw] flex-col bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5">
                <span className="text-lg font-extrabold tracking-tight text-[#111827]">
                  Scan<span className="text-[#e11d5a]">&amp;</span>Prints
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-xl px-3.5 py-3 text-sm font-semibold ${
                        isActive
                          ? 'bg-[#111827] text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4.5 w-4.5" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'queue' && activeJobCount > 0 && (
                        <span className="font-mono text-xs font-bold">{activeJobCount}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="border-t border-slate-100 p-3 space-y-2">
                <button
                  type="button"
                  onClick={() => switchView('kiosk')}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#e11d5a] px-4 py-3 text-xs font-bold text-white"
                >
                  <Smartphone className="h-4 w-4" />
                  <span>Open Customer Kiosk</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Right Main Column */}
        <div className="flex flex-1 min-w-0 flex-col">
          {/* Shopkeeper Top Header matching screenshot identity bar */}
          <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>

              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e11d5a] text-sm font-extrabold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#111827]">{shop.ownerName}</p>
                <p className="font-mono text-[11px] font-medium text-slate-500">
                  ID: {shop.id}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() =>
                  updateShop({
                    printerStatus: shop.printerStatus === 'online' ? 'offline' : 'online',
                  })
                }
                title="Click to toggle Online / Offline"
                className={`rounded-full border px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide transition-colors whitespace-nowrap ${
                  shop.printerStatus === 'online'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'border-rose-200 bg-rose-50 text-[#e11d5a] hover:bg-rose-100'
                }`}
              >
                {shop.printerStatus === 'online' ? 'Online' : 'Offline'}
              </button>

              <button
                type="button"
                onClick={() =>
                  updateShop({
                    safeguards: {
                      ...shop.safeguards,
                      soundChimeEnabled: !shop.safeguards.soundChimeEnabled,
                    },
                  })
                }
                aria-label="Toggle order sound chime"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                {shop.safeguards.soundChimeEnabled ? (
                  <Volume2 className="h-4 w-4" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-400" />
                )}
              </button>
            </div>
          </header>

          {/* Active Dashboard Tab Content */}
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            {activeTab === 'queue' && (
              <QueueOverview
                shop={shop}
                jobs={jobs}
                onUpdateShop={updateShop}
                onUpdateJob={updateJob}
                onDeleteJob={deleteJob}
                onOpenKiosk={() => switchView('kiosk')}
                onOpenStandee={() => setActiveTab('standee')}
              />
            )}

            {activeTab === 'pricing' && (
              <PricingPanel shop={shop} saving={saving} onSave={updateShop} />
            )}

            {activeTab === 'options' && (
              <KioskOptionsPanel shop={shop} onUpdateShop={updateShop} />
            )}

            {activeTab === 'printers' && (
              <PrintersSafeguardsPanel shop={shop} onUpdateShop={updateShop} />
            )}

            {activeTab === 'standee' && (
              <QrStandeePanel shop={shop} onOpenKiosk={() => switchView('kiosk')} />
            )}

            {activeTab === 'binding' && (
              <DeviceBindingPanel
                shop={shop}
                onUpdateShop={updateShop}
                onSendHeartbeat={sendHeartbeat}
                onRotateAgentKey={rotateAgentKey}
                onSendTestPrint={sendTestPrint}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
