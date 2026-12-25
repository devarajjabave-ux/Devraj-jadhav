import React from 'react';
import { PageRangeMode, ShopConfig } from '../../types/print';
import { ToggleSwitch } from '../ToggleSwitch';

interface KioskOptionsPanelProps {
  shop: ShopConfig;
  onUpdateShop: (patch: Partial<ShopConfig>) => void;
}

const PAGE_RANGE_ITEMS: { key: PageRangeMode; title: string; subtitle: string }[] = [
  { key: 'all', title: 'All Pages', subtitle: 'Full document' },
  { key: 'odd', title: 'Odd Pages', subtitle: '1, 3, 5...' },
  { key: 'even', title: 'Even Pages', subtitle: '2, 4, 6...' },
  { key: 'first', title: 'First Page', subtitle: 'Page 1 only' },
  { key: 'last', title: 'Last Page', subtitle: 'Final page' },
  { key: 'custom', title: 'Custom Range', subtitle: 'e.g. 1-4, 7' },
];

export const KioskOptionsPanel: React.FC<KioskOptionsPanelProps> = ({ shop, onUpdateShop }) => {
  const opts = shop.kioskOptions;

  const updateOpts = (next: Partial<ShopConfig['kioskOptions']>) => {
    onUpdateShop({ kioskOptions: { ...opts, ...next } });
  };

  const activePaperCount = opts.paperSizes.filter((p) => p.enabled).length;
  const activeOrientationCount =
    (opts.portraitEnabled ? 1 : 0) + (opts.landscapeEnabled ? 1 : 0);
  const activeRangeCount = PAGE_RANGE_ITEMS.filter((r) => opts.pageRanges[r.key]).length;
  const duplexActive = opts.printSidesEnabled && opts.duplexEnabled;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
          Customer Kiosk Print Options
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Toggle each group or individual option ON/OFF to control what customers see on the QR kiosk.
          Hidden options use default values automatically.
        </p>
      </div>

      {/* Paper Size (matching screenshot 114058) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-[#111827]">Paper Size</h2>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  opts.paperSizeEnabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {opts.paperSizeEnabled
                  ? `Active (${activePaperCount}/${opts.paperSizes.length})`
                  : 'Hidden on Kiosk'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Control Paper Size selector &amp; each individual sheet size
            </p>
          </div>
          <ToggleSwitch
            checked={opts.paperSizeEnabled}
            onChange={(val) => updateOpts({ paperSizeEnabled: val })}
            label="Toggle Paper Size group"
          />
        </div>

        <div
          className={`mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 ${
            !opts.paperSizeEnabled ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          {opts.paperSizes.map((size) => (
            <div
              key={size.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#111827] truncate">{size.name}</p>
                <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {size.dimensions}
                </p>
              </div>
              <ToggleSwitch
                checked={size.enabled}
                onChange={(val) =>
                  updateOpts({
                    paperSizes: opts.paperSizes.map((p) =>
                      p.id === size.id ? { ...p, enabled: val } : p
                    ),
                  })
                }
                label={`Toggle ${size.name}`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Orientation */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-[#111827]">Orientation</h2>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  opts.orientationEnabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {opts.orientationEnabled
                  ? `Active (${activeOrientationCount}/2)`
                  : 'Hidden on Kiosk'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Control Orientation selector &amp; Portrait / Landscape modes
            </p>
          </div>
          <ToggleSwitch
            checked={opts.orientationEnabled}
            onChange={(val) => updateOpts({ orientationEnabled: val })}
            label="Toggle Orientation group"
          />
        </div>

        <div
          className={`mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 ${
            !opts.orientationEnabled ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[#111827]">Portrait</p>
              <p className="text-[11px] text-slate-500">Tall vertical layout</p>
            </div>
            <ToggleSwitch
              checked={opts.portraitEnabled}
              onChange={(val) => updateOpts({ portraitEnabled: val })}
              label="Toggle Portrait"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-[#111827]">Landscape</p>
              <p className="text-[11px] text-slate-500">Wide horizontal layout</p>
            </div>
            <ToggleSwitch
              checked={opts.landscapeEnabled}
              onChange={(val) => updateOpts({ landscapeEnabled: val })}
              label="Toggle Landscape"
            />
          </div>
        </div>
      </div>

      {/* Page Range (matching screenshot 114104) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-base font-bold text-[#111827]">Page Range</h2>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  opts.pageRangeEnabled ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {opts.pageRangeEnabled
                  ? `Active (${activeRangeCount}/${PAGE_RANGE_ITEMS.length})`
                  : 'Hidden on Kiosk'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Control Page Range section &amp; each individual page tab
            </p>
          </div>
          <ToggleSwitch
            checked={opts.pageRangeEnabled}
            onChange={(val) => updateOpts({ pageRangeEnabled: val })}
            label="Toggle Page Range group"
          />
        </div>

        <div
          className={`mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 ${
            !opts.pageRangeEnabled ? 'opacity-50 pointer-events-none' : ''
          }`}
        >
          {PAGE_RANGE_ITEMS.map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3"
            >
              <div>
                <p className="text-sm font-semibold text-[#111827]">{item.title}</p>
                <p className="text-[11px] text-slate-500">{item.subtitle}</p>
              </div>
              <ToggleSwitch
                checked={opts.pageRanges[item.key]}
                onChange={(val) =>
                  updateOpts({
                    pageRanges: { ...opts.pageRanges, [item.key]: val },
                  })
                }
                label={`Toggle ${item.title}`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Print Sides (Duplex) + Binding Edge nested dependency */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-[#111827]">Print Sides (Duplex)</h2>
                <span
                  className={`text-xs font-semibold ${
                    opts.printSidesEnabled ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {opts.printSidesEnabled ? 'Active' : 'Hidden on Kiosk'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Control Single Sided &amp; Double Sided (Duplex) options
              </p>
            </div>
            <ToggleSwitch
              checked={opts.printSidesEnabled}
              onChange={(val) => updateOpts({ printSidesEnabled: val })}
              label="Toggle Print Sides"
            />
          </div>

          <div
            className={`mt-5 space-y-3 ${
              !opts.printSidesEnabled ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#111827]">Single Sided</p>
                <p className="text-[11px] text-slate-500">1-side standard print</p>
              </div>
              <ToggleSwitch
                checked={opts.singleSidedEnabled}
                onChange={(val) => updateOpts({ singleSidedEnabled: val })}
                label="Toggle Single Sided"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#111827]">Double Sided (Duplex)</p>
                <p className="text-[11px] text-slate-500">Front &amp; back printing</p>
              </div>
              <ToggleSwitch
                checked={opts.duplexEnabled}
                onChange={(val) => updateOpts({ duplexEnabled: val })}
                label="Toggle Double Sided Duplex"
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-bold text-[#111827]">Binding Edge</h2>
                <span
                  className={`text-xs font-semibold ${
                    !duplexActive
                      ? 'text-amber-700'
                      : opts.bindingEdgeEnabled
                      ? 'text-emerald-700'
                      : 'text-slate-500'
                  }`}
                >
                  {!duplexActive
                    ? 'Hidden (Duplex OFF)'
                    : opts.bindingEdgeEnabled
                    ? 'Active'
                    : 'Hidden on Kiosk'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Flip edge controls shown only when Duplex is enabled
              </p>
            </div>
            <ToggleSwitch
              checked={opts.bindingEdgeEnabled}
              disabled={!duplexActive}
              onChange={(val) => updateOpts({ bindingEdgeEnabled: val })}
              label="Toggle Binding Edge"
            />
          </div>

          <div
            className={`mt-5 space-y-3 ${
              !duplexActive || !opts.bindingEdgeEnabled ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#111827]">Long Edge</p>
                <p className="text-[11px] text-slate-500">Book-style left-to-right flip</p>
              </div>
              <ToggleSwitch
                checked={opts.longEdgeEnabled}
                onChange={(val) => updateOpts({ longEdgeEnabled: val })}
                label="Toggle Long Edge"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-[#111827]">Short Edge</p>
                <p className="text-[11px] text-slate-500">Calendar-style top flip</p>
              </div>
              <ToggleSwitch
                checked={opts.shortEdgeEnabled}
                onChange={(val) => updateOpts({ shortEdgeEnabled: val })}
                label="Toggle Short Edge"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
