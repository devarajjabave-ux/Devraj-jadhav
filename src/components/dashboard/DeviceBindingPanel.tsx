import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  KeyRound,
  Laptop,
  Printer,
  RefreshCw,
  Send,
  ShieldCheck,
  Store,
  Terminal,
} from 'lucide-react';
import type { PrintJob, ShopConfig } from '../../types/print';
import { formatRelativeTime } from '../../utils/pricing';
import {
  buildAgentConfigJson,
  buildPrintAgentScript,
  buildWindowsLauncherBat,
  downloadTextFile,
} from '../../utils/printAgentFiles';
import { ToggleSwitch } from '../ToggleSwitch';

interface DeviceBindingPanelProps {
  shop: ShopConfig;
  onUpdateShop: (patch: Partial<ShopConfig>) => void;
  onSendHeartbeat: (opts?: { pcName?: string; pcId?: string; status?: ShopConfig['printerStatus'] }) => void;
  onRotateAgentKey: () => Promise<ShopConfig | null>;
  onSendTestPrint: () => Promise<PrintJob | null>;
}

export const DeviceBindingPanel: React.FC<DeviceBindingPanelProps> = ({
  shop,
  onUpdateShop,
  onSendHeartbeat,
  onRotateAgentKey,
  onSendTestPrint,
}) => {
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [checking, setChecking] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [profile, setProfile] = useState({
    shopName: shop.shopName,
    ownerName: shop.ownerName,
    upiId: shop.upiId,
    phone: shop.phone,
  });
  const [profileDirty, setProfileDirty] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    if (!profileDirty) {
      setProfile({
        shopName: shop.shopName,
        ownerName: shop.ownerName,
        upiId: shop.upiId,
        phone: shop.phone,
      });
    }
  }, [shop.shopName, shop.ownerName, shop.upiId, shop.phone, profileDirty]);

  const binding = shop.deviceBinding;
  const serverUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const agentAgeMs = binding.agentLastSeenAt
    ? Date.now() - new Date(binding.agentLastSeenAt).getTime()
    : Infinity;
  const isAgentLive = agentAgeMs >= 0 && agentAgeMs <= 45_000;
  const detectedPrinters = binding.agentPrinters || [];

  const handleCopyKey = async () => {
    try {
      await navigator.clipboard.writeText(binding.secretKey);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText('node scanandprints-agent.mjs');
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleRegenerateKey = async () => {
    setRotating(true);
    await onRotateAgentKey();
    window.setTimeout(() => setRotating(false), 400);
  };

  const handleCheckStatus = async () => {
    setChecking(true);
    await onSendHeartbeat({ status: shop.printerStatus });
    window.setTimeout(() => setChecking(false), 500);
  };

  const handleSendTestPrint = async () => {
    setTesting(true);
    setTestMessage(null);
    const created = await onSendTestPrint();
    setTesting(false);
    if (created) {
      if (isAgentLive) {
        setTestMessage(`Test slip #${created.token} sent to ${binding.linkedPcName || 'your PC Print Agent'}.`);
      } else if (binding.browserAutoPrint) {
        setTestMessage(`Test slip #${created.token} created — opening browser print dialog.`);
      } else {
        setTestMessage(
          `Test slip #${created.token} added to the Print Queue. Start the PC Print Bridge or turn on Browser Auto-Print to print it.`
        );
      }
      window.setTimeout(() => setTestMessage(null), 6000);
    }
  };

  const handleDownloadAgent = () => {
    downloadTextFile('scanandprints-agent.mjs', buildPrintAgentScript(), 'text/javascript');
  };

  const handleDownloadConfig = () => {
    downloadTextFile(
      'agent-config.json',
      buildAgentConfigJson({
        serverUrl,
        shopId: shop.id,
        agentKey: binding.secretKey,
      }),
      'application/json'
    );
  };

  const handleDownloadBat = () => {
    downloadTextFile('start-print-bridge.bat', buildWindowsLauncherBat(), 'text/plain');
  };

  const handleAssignPrinter = (slot: 'singleBwLaser' | 'duplexMachine' | 'colorInktank', printerName: string) => {
    onUpdateShop({
      routing: {
        ...shop.routing,
        [slot]: printerName,
      },
    });
  };

  const handleSaveProfile = () => {
    onUpdateShop({
      shopName: profile.shopName.trim() || shop.shopName,
      ownerName: profile.ownerName.trim() || shop.ownerName,
      upiId: profile.upiId.trim() || shop.upiId,
      phone: profile.phone.trim() || shop.phone,
    });
    setProfileDirty(false);
    setProfileSaved(true);
    window.setTimeout(() => setProfileSaved(false), 1800);
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Connect Printer to Web
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Link your shop&apos;s Windows, Mac, or Linux printer directly to Scan&amp;Prints for automatic QR printing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={testing}
            onClick={handleSendTestPrint}
            className="inline-flex items-center gap-2 rounded-xl bg-[#e11d5a] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#c8154e] transition-colors whitespace-nowrap disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{testing ? 'Sending...' : 'Send Test Print'}</span>
          </button>

          <button
            type="button"
            onClick={handleCheckStatus}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>Refresh Status</span>
          </button>
        </div>
      </div>

      {testMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-900">
          {testMessage}
        </div>
      )}

      {/* Live Printer Bridge Status Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isAgentLive
                  ? 'bg-emerald-50 text-emerald-700'
                  : binding.browserAutoPrint
                  ? 'bg-sky-50 text-sky-700'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                {isAgentLive
                  ? 'PC Print Bridge Connected'
                  : binding.browserAutoPrint
                  ? 'Browser Auto-Print Active'
                  : 'No Live Printer Connected Yet'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {isAgentLive
                  ? `${binding.linkedPcName || 'Shop PC'} · ${binding.agentPlatform || 'Desktop'} · Last seen ${
                      binding.agentLastSeenAt ? formatRelativeTime(binding.agentLastSeenAt) : 'just now'
                    }`
                  : binding.browserAutoPrint
                  ? 'New paid QR print jobs open this browser’s print dialog automatically.'
                  : 'Choose Option 1 (Automatic PC Print Bridge) or Option 2 (Browser Auto-Print) below.'}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wide shrink-0 ${
              isAgentLive
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : binding.browserAutoPrint
                ? 'border-sky-200 bg-sky-50 text-sky-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                isAgentLive
                  ? 'bg-emerald-500'
                  : binding.browserAutoPrint
                  ? 'bg-sky-500'
                  : 'bg-amber-500'
              }`}
            />
            {isAgentLive ? 'Live Bridge' : binding.browserAutoPrint ? 'Browser Mode' : 'Waiting'}
          </span>
        </div>

        {/* Detected OS Printers from connected PC */}
        {detectedPrinters.length > 0 && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                <Printer className="h-3.5 w-3.5 text-[#e11d5a]" />
                Detected Printers on {binding.linkedPcName || 'Shop PC'} ({detectedPrinters.length})
              </p>
              <span className="text-[11px] text-slate-500">Tap to assign routing</span>
            </div>
            <div className="mt-3 space-y-2">
              {detectedPrinters.map((pName) => (
                <div
                  key={pName}
                  className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="truncate font-mono text-xs font-semibold text-slate-800">
                    {pName}
                  </span>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAssignPrinter('singleBwLaser', pName)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        shop.routing.singleBwLaser === pName
                          ? 'bg-[#111827] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      B&amp;W
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAssignPrinter('duplexMachine', pName)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        shop.routing.duplexMachine === pName
                          ? 'bg-sky-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Duplex
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAssignPrinter('colorInktank', pName)}
                      className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                        shop.routing.colorInktank === pName
                          ? 'bg-[#e11d5a] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Color
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active PC Info + Unlink */}
        {binding.linkedPcName && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-200 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <Laptop className="h-5 w-5 text-slate-600 shrink-0" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#111827]">{binding.linkedPcName}</p>
                <p className="font-mono text-[11px] text-slate-500">
                  ID: {binding.linkedPcId} · v{binding.agentVersion || '1.0'} · Heartbeat:{' '}
                  {binding.lastHeartbeatAt ? formatRelativeTime(binding.lastHeartbeatAt) : 'Just now'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateShop({
                  printerStatus: 'offline',
                  deviceBinding: {
                    ...binding,
                    linkedPcName: null,
                    linkedPcId: null,
                    agentLastSeenAt: undefined,
                    agentPrinters: [],
                  },
                })
              }
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100"
            >
              Unlink PC
            </button>
          </div>
        )}
      </div>

      {/* Option 1: PC Print Bridge (Zero-dependency automatic silent printing) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#111827] text-white">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#111827]">
              Option 1: Automatic PC Print Bridge (Recommended)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Connects your USB or Wi-Fi printer directly to this website. Prints paid QR orders automatically with zero clicks.
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#e11d5a]">
              Step 1 · Download Files
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Save all 3 files into one folder on your shop computer (requires Node.js 18+).
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleDownloadAgent}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" /> scanandprints-agent.mjs
              </button>
              <button
                type="button"
                onClick={handleDownloadConfig}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" /> agent-config.json
              </button>
              <button
                type="button"
                onClick={handleDownloadBat}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Download className="h-3.5 w-3.5" /> start-print-bridge.bat (Win)
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#e11d5a]">
              Step 2 · Run on Shop PC
            </p>
            <p className="mt-1 text-xs text-slate-600">
              On Windows, double-click <strong className="text-slate-900">start-print-bridge.bat</strong>. On Mac/Linux, run:
            </p>
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
              <code className="truncate font-mono text-[11px] font-semibold text-slate-900">
                node scanandprints-agent.mjs
              </code>
              <button
                type="button"
                onClick={handleCopyCommand}
                className="shrink-0 rounded bg-slate-100 p-1 text-slate-700 hover:bg-slate-200"
              >
                {copiedCmd ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              For silent PDF printing on Windows, installing free SumatraPDF lets the bridge send directly to named printers.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <p className="font-mono text-[11px] font-bold uppercase tracking-wide text-[#e11d5a]">
              Step 3 · Verify &amp; Print
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Once connected, your real printer names appear above automatically. Click <strong className="text-slate-900">Send Test Print</strong> to print a test slip right out of your machine.
            </p>
            <div className="mt-3 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] text-emerald-900">
              <CheckCircle2 className="inline h-3.5 w-3.5 mr-1 text-emerald-700" />
              Temp files auto-delete right after printing.
            </div>
          </div>
        </div>

        {/* Credentials */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Shop ID
            </span>
            <p className="mt-1.5 font-mono text-sm font-bold text-[#111827]">{shop.id}</p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <KeyRound className="h-3 w-3" /> Agent Secret Key
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyKey}
                  className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                >
                  {copiedKey ? <Check className="h-3 w-3 text-emerald-700" /> : <Copy className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  disabled={rotating}
                  onClick={handleRegenerateKey}
                  className="rounded-md bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                >
                  {rotating ? 'Rotating...' : 'Rotate'}
                </button>
              </div>
            </div>
            <p className="mt-1.5 font-mono text-sm font-bold text-[#111827] truncate">
              {binding.secretKey}
            </p>
          </div>
        </div>
      </div>

      {/* Option 2: Zero-Install Browser Auto-Print */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Option 2: Browser Auto-Print (No Install Needed)
              </h2>
              <p className="mt-0.5 max-w-2xl text-xs text-slate-500">
                Keep this dashboard open on the PC connected to your printer. Whenever a paid QR order arrives (or a Cash order is approved), your browser automatically opens the print dialog.
              </p>
            </div>
          </div>

          <ToggleSwitch
            accent="brand"
            checked={Boolean(binding.browserAutoPrint)}
            onChange={(val) =>
              onUpdateShop({
                deviceBinding: {
                  ...binding,
                  browserAutoPrint: val,
                },
              })
            }
            label="Toggle Browser Auto-Print"
          />
        </div>
      </div>

      {/* Shop Profile & UPI ID */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">Shop Profile &amp; UPI Payment</h2>
              <p className="text-xs text-slate-500">
                Used on the QR Standee Poster and customer UPI payment checkout.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveProfile}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {profileSaved && <Check className="h-3.5 w-3.5" />}
            <span>{profileSaved ? 'Saved' : 'Save Profile'}</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Shop Name</span>
            <input
              type="text"
              value={profile.shopName}
              onChange={(e) => {
                setProfileDirty(true);
                setProfile({ ...profile, shopName: e.target.value });
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#e11d5a] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Owner Name</span>
            <input
              type="text"
              value={profile.ownerName}
              onChange={(e) => {
                setProfileDirty(true);
                setProfile({ ...profile, ownerName: e.target.value });
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#e11d5a] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Shop UPI ID (for QR Checkout)</span>
            <input
              type="text"
              value={profile.upiId}
              onChange={(e) => {
                setProfileDirty(true);
                setProfile({ ...profile, upiId: e.target.value });
              }}
              placeholder="name@okaxis"
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#e11d5a] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Contact Phone</span>
            <input
              type="text"
              value={profile.phone}
              onChange={(e) => {
                setProfileDirty(true);
                setProfile({ ...profile, phone: e.target.value });
              }}
              className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-[#e11d5a] focus:outline-none"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
