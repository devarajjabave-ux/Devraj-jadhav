import React, { useEffect, useState } from 'react';
import {
  Check,
  FileText,
  Maximize2,
  Plus,
  Trash2,
  TrendingDown,
  Camera,
} from 'lucide-react';
import { PriceTier, ShopConfig } from '../../types/print';
import { ToggleSwitch } from '../ToggleSwitch';

interface PricingPanelProps {
  shop: ShopConfig;
  saving: boolean;
  onSave: (patch: Partial<ShopConfig>) => void;
}

export const PricingPanel: React.FC<PricingPanelProps> = ({ shop, saving, onSave }) => {
  const [draftModes, setDraftModes] = useState(shop.serviceModes);
  const [draftPricing, setDraftPricing] = useState(shop.pricing);
  const [isDirty, setIsDirty] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    if (!isDirty) {
      setDraftModes(shop.serviceModes);
      setDraftPricing(shop.pricing);
    }
  }, [shop.serviceModes, shop.pricing, isDirty]);

  const patchModes = (next: typeof draftModes) => {
    setIsDirty(true);
    setDraftModes(next);
  };

  const patchPricing = (next: typeof draftPricing) => {
    setIsDirty(true);
    setDraftPricing(next);
  };

  const handleSave = () => {
    const cleanedBwTiers = draftPricing.bwTiers.map((t) => {
      const from = Math.max(1, Math.floor(Number(t.fromPage) || 1));
      const to = Math.max(from, Math.floor(Number(t.toPage) || from));
      return {
        ...t,
        fromPage: from,
        toPage: to,
        simplex: Math.max(0, Number(t.simplex) || 0),
        duplex: Math.max(0, Number(t.duplex) || 0),
      };
    });
    const cleanedColorTiers = draftPricing.colorTiers.map((t) => {
      const from = Math.max(1, Math.floor(Number(t.fromPage) || 1));
      const to = Math.max(from, Math.floor(Number(t.toPage) || from));
      return {
        ...t,
        fromPage: from,
        toPage: to,
        simplex: Math.max(0, Number(t.simplex) || 0),
        duplex: Math.max(0, Number(t.duplex) || 0),
      };
    });
    onSave({
      serviceModes: draftModes,
      pricing: { ...draftPricing, bwTiers: cleanedBwTiers, colorTiers: cleanedColorTiers },
    });
    setIsDirty(false);
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2000);
  };

  const addTier = (kind: 'bw' | 'color') => {
    const key = kind === 'bw' ? 'bwTiers' : 'colorTiers';
    const current = draftPricing[key];
    const lastTo = current.length ? Math.max(...current.map((t) => t.toPage)) : 0;
    const newTier: PriceTier = {
      id: `${kind}-${Date.now()}`,
      fromPage: lastTo + 1,
      toPage: lastTo + 100,
      simplex: kind === 'bw' ? 1 : 6,
      duplex: kind === 'bw' ? 0.75 : 4.5,
    };
    patchPricing({ ...draftPricing, [key]: [...current, newTier] });
  };

  const updateTier = (kind: 'bw' | 'color', id: string, field: keyof PriceTier, value: number) => {
    const key = kind === 'bw' ? 'bwTiers' : 'colorTiers';
    const safeVal = Number.isFinite(value) ? value : 0;
    patchPricing({
      ...draftPricing,
      [key]: draftPricing[key].map((t) => (t.id === id ? { ...t, [field]: safeVal } : t)),
    });
  };

  const removeTier = (kind: 'bw' | 'color', id: string) => {
    const key = kind === 'bw' ? 'bwTiers' : 'colorTiers';
    if (draftPricing[key].length <= 1) return;
    patchPricing({
      ...draftPricing,
      [key]: draftPricing[key].filter((t) => t.id !== id),
    });
  };

  const addPassportPack = () => {
    const lastCount = draftPricing.passportPacks.length
      ? Math.max(...draftPricing.passportPacks.map((p) => p.count))
      : 4;
    const nextCount = lastCount + 4;
    patchPricing({
      ...draftPricing,
      passportPacks: [
        ...draftPricing.passportPacks,
        {
          id: `pp-${Date.now()}`,
          count: nextCount,
          price: Math.round(nextCount * 4),
          label: `${nextCount} Photos`,
        },
      ],
    });
  };

  const modeItems: { key: keyof ShopConfig['serviceModes']; label: string }[] = [
    { key: 'documentPrint', label: 'Document Print' },
    { key: 'duplex', label: 'Duplex (2-Sided)' },
    { key: 'photoSheet4x6', label: '4×6 Photo Sheet' },
    { key: 'bigSizeA3A2', label: 'Big Size (A3/A2)' },
    { key: 'multiLanguage', label: 'Multi-Language (बहुभाषिक)' },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Pricing &amp; Rates
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure bulk page-wise rates, photo sheets, passport packs, and large-format posters.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#e11d5a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c8154e] transition-colors whitespace-nowrap shrink-0"
        >
          {savedToast ? <Check className="h-4 w-4" /> : null}
          <span>
            {savedToast
              ? 'Rates Saved'
              : saving
              ? 'Saving...'
              : isDirty
              ? 'Save Changes*'
              : 'Save Pricing'}
          </span>
        </button>
      </div>

      {/* Active Service Modules (matching screenshot 114111 top toggles) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Enabled Kiosk Services
        </p>
        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {modeItems.map((item) => {
            const active = draftModes[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => patchModes({ ...draftModes, [item.key]: !active })}
                className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                  active
                    ? 'border-[#111827] bg-[#111827] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border ${
                    active ? 'border-white bg-white text-[#111827]' : 'border-slate-300'
                  }`}
                >
                  {active && <Check className="h-3 w-3 stroke-[3]" />}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* A4 Document Print Rates (Page-Wise Pricing) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e11d5a] text-white">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#111827]">
              A4 Document Print Rates (Page-Wise Pricing)
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <TrendingDown className="h-3.5 w-3.5" />
              <span>Auto Bulk Discount enabled</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-500">
                Single pages use starting rate; larger documents automatically get bulk tier rates.
              </span>
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* B&W Rates */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#111827]" />
                <span className="text-xs font-bold uppercase tracking-wide text-[#111827]">
                  B&amp;W Rates (₹ / Page)
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <ToggleSwitch
                  checked={draftPricing.bwEnabled}
                  onChange={(v) => patchPricing({ ...draftPricing, bwEnabled: v })}
                  label="Enable B&W printing"
                />
                <button
                  type="button"
                  onClick={() => addTier('bw')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Tier
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {draftPricing.bwTiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={draftPricing.bwTiers.length <= 1}
                      onClick={() => removeTier('bw', tier.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        From Page
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={tier.fromPage}
                        onChange={(e) =>
                          updateTier('bw', tier.id, 'fromPage', Math.max(1, Number(e.target.value)))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#111827] focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        To Page
                      </span>
                      <input
                        type="number"
                        min={tier.fromPage}
                        value={tier.toPage}
                        onChange={(e) =>
                          updateTier('bw', tier.id, 'toPage', Math.max(tier.fromPage, Number(e.target.value)))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#111827] focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#e11d5a]">
                        Simplex (₹)
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={tier.simplex}
                        onChange={(e) =>
                          updateTier('bw', tier.id, 'simplex', Math.max(0, Number(e.target.value)))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#111827] focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600">
                        Duplex (₹)
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={tier.duplex}
                        onChange={(e) =>
                          updateTier('bw', tier.id, 'duplex', Math.max(0, Number(e.target.value)))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#111827] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Color Rates */}
          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#e11d5a]" />
                <span className="text-xs font-bold uppercase tracking-wide text-[#e11d5a]">
                  Color Rates (₹ / Page)
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <ToggleSwitch
                  accent="brand"
                  checked={draftPricing.colorEnabled}
                  onChange={(v) => patchPricing({ ...draftPricing, colorEnabled: v })}
                  label="Enable color printing"
                />
                <button
                  type="button"
                  onClick={() => addTier('color')}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#e11d5a] hover:bg-rose-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Tier
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {draftPricing.colorTiers.map((tier, idx) => (
                <div
                  key={tier.id}
                  className="rounded-xl border border-rose-200/70 bg-white p-3.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold text-rose-500">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      disabled={draftPricing.colorTiers.length <= 1}
                      onClick={() => removeTier('color', tier.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        From Page
                      </span>
                      <input
                        type="number"
                        min={1}
                        value={tier.fromPage}
                        onChange={(e) =>
                          updateTier('color', tier.id, 'fromPage', Math.max(1, Number(e.target.value)))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#e11d5a] focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        To Page
                      </span>
                      <input
                        type="number"
                        min={tier.fromPage}
                        value={tier.toPage}
                        onChange={(e) =>
                          updateTier(
                            'color',
                            tier.id,
                            'toPage',
                            Math.max(tier.fromPage, Number(e.target.value))
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#e11d5a] focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#e11d5a]">
                        Simplex (₹)
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={tier.simplex}
                        onChange={(e) =>
                          updateTier('color', tier.id, 'simplex', Math.max(0, Number(e.target.value)))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#e11d5a] focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600">
                        Duplex (₹)
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        value={tier.duplex}
                        onChange={(e) =>
                          updateTier('color', tier.id, 'duplex', Math.max(0, Number(e.target.value)))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#e11d5a] focus:outline-none"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Big Size Pricing (A3, A2, A1 Flat ₹ / Page) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700">
              <Maximize2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Big Size Pricing (A3, A2, A1 Flat ₹ / Page)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Leave rate as 0 to fallback to standard A4 rate. Status:{' '}
                <span className={draftPricing.bigSizeEnabled ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-500'}>
                  {draftPricing.bigSizeEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </p>
            </div>
          </div>

          <ToggleSwitch
            accent="brand"
            checked={draftPricing.bigSizeEnabled}
            onChange={(v) => patchPricing({ ...draftPricing, bigSizeEnabled: v })}
            label="Enable big size pricing"
          />
        </div>

        <div className={`mt-5 grid grid-cols-1 gap-4 md:grid-cols-3 ${!draftPricing.bigSizeEnabled ? 'opacity-60' : ''}`}>
          {(['A3', 'A2', 'A1'] as const).map((size) => (
            <div key={size} className="rounded-xl border border-slate-200 bg-slate-50/40 p-4">
              <p className="text-sm font-bold text-[#111827]">{size} Size Rate</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-500">B&amp;W (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={draftPricing.bigSizeRates[size].bw}
                    onChange={(e) =>
                      patchPricing({
                        ...draftPricing,
                        bigSizeRates: {
                          ...draftPricing.bigSizeRates,
                          [size]: {
                            ...draftPricing.bigSizeRates[size],
                            bw: Math.max(0, Number(e.target.value)),
                          },
                        },
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#e11d5a] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-semibold text-[#e11d5a]">COLOR (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={draftPricing.bigSizeRates[size].color}
                    onChange={(e) =>
                      patchPricing({
                        ...draftPricing,
                        bigSizeRates: {
                          ...draftPricing.bigSizeRates,
                          [size]: {
                            ...draftPricing.bigSizeRates[size],
                            color: Math.max(0, Number(e.target.value)),
                          },
                        },
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-[#e11d5a] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Passport Photo Pricing (Color Print Only) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-200 bg-purple-50 text-purple-700">
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111827]">
                Passport Photo Pricing (Color Print Only)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Set flat pack prices for the built-in Passport Photo Maker grid. Status:{' '}
                <span className={draftPricing.passportEnabled ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-500'}>
                  {draftPricing.passportEnabled ? 'Enabled' : 'Disabled'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ToggleSwitch
              accent="brand"
              checked={draftPricing.passportEnabled}
              onChange={(v) => patchPricing({ ...draftPricing, passportEnabled: v })}
              label="Enable passport photo pricing"
            />
            <button
              type="button"
              onClick={addPassportPack}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" /> Add Count
            </button>
          </div>
        </div>

        <div className={`mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 ${!draftPricing.passportEnabled ? 'opacity-60' : ''}`}>
          {draftPricing.passportPacks.map((pack) => (
            <div key={pack.id} className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#111827]">{pack.count} Photos</span>
                <button
                  type="button"
                  disabled={draftPricing.passportPacks.length <= 1}
                  onClick={() =>
                    patchPricing({
                      ...draftPricing,
                      passportPacks: draftPricing.passportPacks.filter((p) => p.id !== pack.id),
                    })
                  }
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] font-semibold text-slate-500">Count</span>
                  <input
                    type="number"
                    min={1}
                    value={pack.count}
                    onChange={(e) => {
                      const count = Math.max(1, Number(e.target.value));
                      patchPricing({
                        ...draftPricing,
                        passportPacks: draftPricing.passportPacks.map((p) =>
                          p.id === pack.id ? { ...p, count, label: `${count} Photos` } : p
                        ),
                      });
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-semibold text-[#e11d5a]">Price (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={pack.price}
                    onChange={(e) =>
                      patchPricing({
                        ...draftPricing,
                        passportPacks: draftPricing.passportPacks.map((p) =>
                          p.id === pack.id ? { ...p, price: Math.max(0, Number(e.target.value)) } : p
                        ),
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <p className="text-xs font-bold text-[#111827]">4×6 Glossy Photo Sheet Rate</p>
            <p className="text-[11px] text-slate-500">Flat price per single 4×6 photo sheet upload</p>
          </div>
          <label className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">₹ / sheet</span>
            <input
              type="number"
              min={1}
              value={draftPricing.photo4x6Rate}
              onChange={(e) =>
                patchPricing({
                  ...draftPricing,
                  photo4x6Rate: Math.max(1, Number(e.target.value)),
                })
              }
              className="w-24 rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 tabular-nums focus:border-[#e11d5a] focus:outline-none"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
