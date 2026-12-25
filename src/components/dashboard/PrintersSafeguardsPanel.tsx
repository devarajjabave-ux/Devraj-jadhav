import React, { useEffect, useState } from 'react';
import {
  Check,
  FileText,
  Layers,
  Palette,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { PrinterStatus, ShopConfig } from '../../types/print';
import { ToggleSwitch } from '../ToggleSwitch';

interface PrintersSafeguardsPanelProps {
  shop: ShopConfig;
  onUpdateShop: (patch: Partial<ShopConfig>) => void;
}

const STATUS_OPTIONS: { value: PrinterStatus; label: string; desc: string }[] = [
  { value: 'online', label: 'Online & Ready', desc: 'Kiosk accepts uploads & prints automatically' },
  { value: 'offline', label: 'Offline', desc: 'PC Print Agent disconnected' },
  { value: 'paper_jam', label: 'Paper Jam', desc: 'Alert triggered on kiosk' },
  { value: 'out_of_paper', label: 'Out of Paper', desc: 'Tray empty — pause new checkouts' },
];

export const PrintersSafeguardsPanel: React.FC<PrintersSafeguardsPanelProps> = ({
  shop,
  onUpdateShop,
}) => {
  const [routing, setRouting] = useState(shop.routing);
  const [routingDirty, setRoutingDirty] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!routingDirty) setRouting(shop.routing);
  }, [shop.routing, routingDirty]);

  const updateRoutingField = (next: ShopConfig['routing']) => {
    setRoutingDirty(true);
    setRouting(next);
  };

  const handleSaveRouting = () => {
    onUpdateShop({ routing });
    setRoutingDirty(false);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
          Printers, Routing &amp; Safeguards
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Map single B&amp;W, duplex, and color jobs to dedicated machines and control kiosk safety protections.
        </p>
      </div>

      {/* Live Printer Status Switcher (syncs instantaneously to Customer Kiosk!) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#111827]">Live Shop Printer Status</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Changes reflect immediately on the customer QR kiosk screen.
            </p>
          </div>
          <span
            className={`text-xs font-bold uppercase tracking-wide ${
              shop.printerStatus === 'online' ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            Current: {shop.printerStatus.replace(/_/g, ' ')}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STATUS_OPTIONS.map((opt) => {
            const active = shop.printerStatus === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onUpdateShop({ printerStatus: opt.value })}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? opt.value === 'online'
                      ? 'border-emerald-600 bg-emerald-50'
                      : 'border-amber-500 bg-amber-50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[#111827]">{opt.label}</span>
                  {active && <Check className="h-4 w-4 text-[#111827]" />}
                </div>
                <p className="mt-1 text-[11px] text-slate-600">{opt.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dedicated 3-Option Hardware Routing (matching screenshot 114024) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e11d5a] text-white">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Dedicated 3-Option Kiosk Hardware Routing
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Assign exact Windows/CUPS printer queue names for automated spooling.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveRouting}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {saved && <Check className="h-3.5 w-3.5" />}
            <span>{saved ? 'Routing Saved' : 'Save Printers'}</span>
          </button>
        </div>

        <label className="mt-5 flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 cursor-pointer">
          <div>
            <p className="text-sm font-semibold text-[#111827]">
              Use same machine for Single B&amp;W and Duplex (2-Machine Mode)
            </p>
            <p className="text-[11px] text-slate-500">
              Enable if you run one B&amp;W laser printer plus one color inktank machine.
            </p>
          </div>
          <ToggleSwitch
            checked={routing.twoMachineMode}
            onChange={(val) => updateRoutingField({ ...routing, twoMachineMode: val })}
            label="Toggle 2-Machine mode"
          />
        </label>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block rounded-xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
              1. Single B&amp;W Laser
            </span>
            <input
              type="text"
              value={routing.singleBwLaser}
              onChange={(e) => updateRoutingField({ ...routing, singleBwLaser: e.target.value })}
              placeholder="e.g. HP LaserJet 1020"
              className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#111827] focus:bg-white focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              Routes single-sided black &amp; white documents.
            </p>
          </label>

          <label
            className={`block rounded-xl border border-slate-200 p-4 ${
              routing.twoMachineMode ? 'opacity-50' : ''
            }`}
          >
            <span className="text-[11px] font-bold uppercase tracking-wide text-sky-700">
              2. Duplex Machine
            </span>
            <input
              type="text"
              disabled={routing.twoMachineMode}
              value={routing.twoMachineMode ? routing.singleBwLaser : routing.duplexMachine}
              onChange={(e) => updateRoutingField({ ...routing, duplexMachine: e.target.value })}
              placeholder="e.g. Brother HL-L2361DN"
              className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-sky-600 focus:bg-white focus:outline-none disabled:cursor-not-allowed"
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              Dedicated machine for 2-sided books &amp; legal notes.
            </p>
          </label>

          <label className="block rounded-xl border border-slate-200 p-4">
            <span className="text-[11px] font-bold uppercase tracking-wide text-[#e11d5a]">
              3. Color Inktank
            </span>
            <input
              type="text"
              value={routing.colorInktank}
              onChange={(e) => updateRoutingField({ ...routing, colorInktank: e.target.value })}
              placeholder="e.g. Epson L3210, Canon G3010"
              className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 focus:border-[#e11d5a] focus:bg-white focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              Routes color documents, photos &amp; passport sheets.
            </p>
          </label>
        </div>

        {/* Live Routing Summary Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                <FileText className="h-3.5 w-3.5 text-slate-500" />
                <span>Single B&amp;W</span>
              </div>
              <p className="mt-1 truncate text-xs text-slate-600">
                {routing.singleBwLaser || 'Unassigned'}
              </p>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">Fast Laser</span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                <Layers className="h-3.5 w-3.5 text-sky-600" />
                <span>Duplex Orders</span>
              </div>
              <p className="mt-1 truncate text-xs text-slate-600">
                {(routing.twoMachineMode ? routing.singleBwLaser : routing.duplexMachine) ||
                  'Unassigned'}
              </p>
            </div>
            <span className="text-[11px] font-semibold text-sky-700 shrink-0">
              {routing.twoMachineMode ? 'Shared' : 'Dedicated'}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#111827]">
                <Palette className="h-3.5 w-3.5 text-[#e11d5a]" />
                <span>Color Orders</span>
              </div>
              <p className="mt-1 truncate text-xs text-slate-600">
                {routing.colorInktank || 'Unassigned'}
              </p>
            </div>
            <span className="text-[11px] font-semibold text-[#e11d5a] shrink-0">Color Tank</span>
          </div>
        </div>
      </div>

      {/* Kiosk Safeguards */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[#111827]">Kiosk Safeguards</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Safety protections for unattended self-service counters.
            </p>
          </div>
        </div>

        <div className="mt-5 divide-y divide-slate-100">
          <div className="flex items-start justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[#111827]">
                Pause Payments on Printer Error / Offline
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Automatically blocks new UPI checkouts when the target printer reports Paper Jam, Out of Paper, or Offline.
              </p>
            </div>
            <ToggleSwitch
              accent="brand"
              checked={shop.safeguards.pausePaymentsOnError}
              onChange={(val) =>
                onUpdateShop({ safeguards: { ...shop.safeguards, pausePaymentsOnError: val } })
              }
              label="Pause payments on printer error"
            />
          </div>

          <div className="flex items-start justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[#111827]">
                Auto-Delete Customer Files After Print
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Immediately purges document previews and uploads once a print job completes for privacy.
              </p>
            </div>
            <ToggleSwitch
              accent="brand"
              checked={shop.safeguards.autoDeleteAfterPrint}
              onChange={(val) =>
                onUpdateShop({ safeguards: { ...shop.safeguards, autoDeleteAfterPrint: val } })
              }
              label="Auto-delete customer files after print"
            />
          </div>

          <div className="flex items-start justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[#111827]">
                Auto-Expire Unprinted Paid Orders (2 Hours)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Flags orders stuck unprinted for over 2 hours for quick refund review.
              </p>
            </div>
            <ToggleSwitch
              checked={shop.safeguards.autoRefundExpiredHours}
              onChange={(val) =>
                onUpdateShop({ safeguards: { ...shop.safeguards, autoRefundExpiredHours: val } })
              }
              label="Auto-expire unprinted orders"
            />
          </div>

          <div className="flex items-start justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[#111827]">
                Allow Cash on Print (Pay at Counter)
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Lets customers place an order and pay cash at the counter. Printing waits until you tap Cash Paid &amp; Print.
              </p>
            </div>
            <ToggleSwitch
              accent="brand"
              checked={shop.safeguards.allowCashOnPrint !== false}
              onChange={(val) =>
                onUpdateShop({ safeguards: { ...shop.safeguards, allowCashOnPrint: val } })
              }
              label="Allow Cash on Print"
            />
          </div>

          <div className="flex items-start justify-between gap-4 py-3.5">
            <div>
              <p className="text-sm font-semibold text-[#111827]">Sound Chime on New Orders</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Plays a soft alert tone whenever a customer sends a UPI or Cash order on the QR kiosk.
              </p>
            </div>
            <ToggleSwitch
              checked={shop.safeguards.soundChimeEnabled}
              onChange={(val) =>
                onUpdateShop({ safeguards: { ...shop.safeguards, soundChimeEnabled: val } })
              }
              label="Enable sound chime"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
