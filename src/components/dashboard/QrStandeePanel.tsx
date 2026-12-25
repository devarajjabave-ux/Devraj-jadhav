import React, { useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CloudUpload,
  Copy,
  Check,
  Download,
  ExternalLink,
  FileText,
  Printer,
  QrCode,
  Smartphone,
} from 'lucide-react';
import { ShopConfig } from '../../types/print';
import { formatCurrency, getShopSummaryRates } from '../../utils/pricing';

interface QrStandeePanelProps {
  shop: ShopConfig;
  onOpenKiosk: () => void;
}

export const QrStandeePanel: React.FC<QrStandeePanelProps> = ({ shop, onOpenKiosk }) => {
  const [posterMode, setPosterMode] = useState<'standee' | 'ratelist'>('standee');
  const [copied, setCopied] = useState(false);
  const svgContainerRef = useRef<HTMLDivElement>(null);

  const kioskUrl = `${window.location.origin}/?view=kiosk&shop=${encodeURIComponent(shop.id)}`;
  const summary = getShopSummaryRates(shop);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(kioskUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDirectPrint = () => {
    window.print();
  };

  const handleDownloadPoster = () => {
    const svgEl = svgContainerRef.current?.querySelector('svg');
    if (!svgEl) return;

    const canvas = document.createElement('canvas');
    canvas.width = 1240;
    canvas.height = 1754; // A4 @ 150dpi
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Outer subtle border
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 48, canvas.width - 96, canvas.height - 96);

    // Brand Title
    ctx.textAlign = 'center';
    ctx.font = '800 92px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#111827';
    ctx.fillText('Scan', canvas.width / 2 - 145, 220);
    ctx.fillStyle = '#e11d5a';
    ctx.fillText('&', canvas.width / 2 - 12, 220);
    ctx.fillStyle = '#111827';
    ctx.fillText('Prints', canvas.width / 2 + 160, 220);

    // Magenta Banner Bar
    ctx.fillStyle = '#e11d5a';
    ctx.beginPath();
    ctx.roundRect(140, 275, canvas.width - 280, 92, 46);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SCAN  •  UPLOAD  •  PAY  •  PRINT', canvas.width / 2, 333);

    // Shop name
    ctx.fillStyle = '#374151';
    ctx.font = '700 40px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(shop.shopName, canvas.width / 2, 445);

    // QR border box
    const qrBoxSize = posterMode === 'standee' ? 620 : 500;
    const qrX = (canvas.width - qrBoxSize) / 2;
    const qrY = 500;
    ctx.strokeStyle = '#e11d5a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(qrX, qrY, qrBoxSize, qrBoxSize, 42);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();

    // Serialize SVG QR and draw
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const img = new Image();
    img.onload = () => {
      const pad = 42;
      ctx.drawImage(img, qrX + pad, qrY + pad, qrBoxSize - pad * 2, qrBoxSize - pad * 2);

      // Step cards footer
      if (posterMode === 'standee') {
        ctx.fillStyle = '#111827';
        ctx.font = '700 38px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('1. QR Code Scan करें   →   2. File Upload & Pay करें   →   3. Automatic Print होगा', canvas.width / 2, 1235);
      } else {
        ctx.fillStyle = '#111827';
        ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('PRINT RATE LIST', canvas.width / 2, 1090);

        const rows = [
          `A4 B&W Single Side: ${formatCurrency(summary.bw)} / page`,
          `A4 B&W Duplex (2-Side): ${formatCurrency(shop.pricing.bwTiers[0]?.duplex ?? 1)} / page`,
          `A4 Color Single Side: ${formatCurrency(summary.color)} / page`,
          `Passport Photo Pack (${shop.pricing.passportPacks[0]?.count ?? 8} pcs): ${formatCurrency(shop.pricing.passportPacks[0]?.price ?? 40)}`,
          `4×6 Photo Sheet: ${formatCurrency(shop.pricing.photo4x6Rate)} / sheet`,
        ];
        ctx.font = '600 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#334155';
        rows.forEach((line, idx) => {
          ctx.fillText(line, canvas.width / 2, 1165 + idx * 62);
        });
      }

      // Bottom highlight bar
      ctx.fillStyle = '#fff1f5';
      ctx.beginPath();
      ctx.roundRect(140, 1490, canvas.width - 280, 140, 28);
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('AUTOMATIC PRINT', canvas.width / 2, 1558);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Shop ID: ${shop.id}  ·  Fast  ·  Easy  ·  Secure`, canvas.width / 2, 1602);

      const link = document.createElement('a');
      link.download = `${shop.id}-${posterMode}-A4.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgStr)))}`;
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Header & Actions */}
      <div className="no-print flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Shop QR Standee Poster (A4)
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            High-resolution Scan&amp;Prints portrait standee for your Xerox counter acrylic frame.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDirectPrint}
            className="inline-flex items-center gap-2 rounded-xl bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
          >
            <Printer className="h-4 w-4" />
            <span>Direct Print</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPoster}
            className="inline-flex items-center gap-2 rounded-xl bg-[#e11d5a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#c8154e] transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>Download PNG</span>
          </button>
        </div>
      </div>

      {/* Mode Switcher + Live Kiosk Link */}
      <div className="no-print flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex rounded-2xl border border-slate-200 bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setPosterMode('standee')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
              posterMode === 'standee'
                ? 'bg-[#111827] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#111827]'
            }`}
          >
            <QrCode className="h-4 w-4" />
            <span>Counter QR Standee</span>
          </button>
          <button
            type="button"
            onClick={() => setPosterMode('ratelist')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors ${
              posterMode === 'ratelist'
                ? 'bg-[#111827] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#111827]'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Rate List + QR Poster</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
          <span className="max-w-[260px] truncate font-mono text-xs text-slate-600">
            {kioskUrl}
          </span>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-200"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenKiosk}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-[#e11d5a] hover:bg-rose-100"
          >
            <span>Test Kiosk</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Printable A4 Standee Poster (matching screenshot 114117) */}
      <div className="flex justify-center">
        <div className="print-only-standee w-full max-w-[540px] rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
          {/* Logo Header */}
          <div className="flex items-center justify-center gap-3">
            <div className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              <span className="text-[#111827]">Scan</span>
              <span className="text-[#e11d5a]">&amp;</span>
              <span className="text-[#111827]">Prints</span>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-[#e11d5a]">
              <Printer className="h-6 w-6" />
            </div>
          </div>

          {/* Magenta Banner */}
          <div className="mt-5 rounded-full bg-[#e11d5a] px-6 py-2.5 text-center text-xs font-extrabold tracking-[0.18em] text-white sm:text-sm">
            SCAN &bull; UPLOAD &bull; PAY &bull; PRINT
          </div>

          <p className="mt-4 text-center text-sm font-bold text-slate-800">{shop.shopName}</p>

          {/* Main QR Showcase */}
          <div className="mt-6 flex items-center justify-center gap-3 sm:gap-5">
            {posterMode === 'standee' && (
              <div className="hidden w-28 flex-col items-center rounded-2xl border border-rose-200 bg-rose-50/40 px-2.5 py-4 text-center sm:flex">
                <Smartphone className="h-6 w-6 text-[#111827]" />
                <span className="mt-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#e11d5a] text-[10px] font-bold text-white">
                  1
                </span>
                <p className="mt-1 text-xs font-extrabold text-[#111827]">SCAN</p>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-600">QR Code Scan करें</p>
              </div>
            )}

            <div
              ref={svgContainerRef}
              className="relative flex items-center justify-center rounded-3xl border-[3px] border-[#e11d5a] bg-white p-4 shadow-xs"
            >
              <QRCodeSVG
                value={kioskUrl}
                size={posterMode === 'standee' ? 210 : 184}
                level="H"
                fgColor="#111827"
                bgColor="#ffffff"
              />
              <div className="pointer-events-none absolute flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#e11d5a] bg-white text-[#111827] shadow-xs">
                <Printer className="h-5 w-5" />
              </div>
            </div>

            {posterMode === 'standee' && (
              <div className="hidden w-28 flex-col items-center rounded-2xl border border-rose-200 bg-rose-50/40 px-2.5 py-4 text-center sm:flex">
                <Printer className="h-6 w-6 text-[#111827]" />
                <span className="mt-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#e11d5a] text-[10px] font-bold text-white">
                  3
                </span>
                <p className="mt-1 text-xs font-extrabold text-[#111827]">PRINT</p>
                <p className="mt-0.5 text-[10px] leading-snug text-slate-600">
                  Automatic Print होगा
                </p>
              </div>
            )}
          </div>

          {posterMode === 'standee' ? (
            <div className="mt-5 flex items-center justify-center gap-3 rounded-2xl border border-rose-200 bg-white px-5 py-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e11d5a] text-white">
                <CloudUpload className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-extrabold text-[#111827]">2. UPLOAD &amp; PAY</p>
                <p className="text-[11px] text-slate-600">अपनी File Upload करें और Payment करें</p>
              </div>
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-center text-xs font-extrabold uppercase tracking-wider text-[#111827]">
                Official Print Rate List
              </p>
              <div className="mt-3 divide-y divide-slate-200 text-xs">
                <div className="flex items-center justify-between py-2">
                  <span className="font-medium text-slate-700">A4 B&amp;W (Single Side)</span>
                  <span className="font-mono font-bold text-[#111827] tabular-nums">
                    {formatCurrency(summary.bw)} / pg
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="font-medium text-slate-700">A4 B&amp;W (Duplex / 2-Side)</span>
                  <span className="font-mono font-bold text-[#111827] tabular-nums">
                    {formatCurrency(shop.pricing.bwTiers[0]?.duplex ?? 1.5)} / pg
                  </span>
                </div>
                <div className="flex items-center justify-between py-2">
                  <span className="font-medium text-slate-700">A4 Color (Single Side)</span>
                  <span className="font-mono font-bold text-[#e11d5a] tabular-nums">
                    {formatCurrency(summary.color)} / pg
                  </span>
                </div>
                {shop.pricing.passportEnabled && shop.pricing.passportPacks[0] && (
                  <div className="flex items-center justify-between py-2">
                    <span className="font-medium text-slate-700">
                      Passport Photos ({shop.pricing.passportPacks[0].count} pcs)
                    </span>
                    <span className="font-mono font-bold text-[#111827] tabular-nums">
                      {formatCurrency(shop.pricing.passportPacks[0].price)}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between py-2">
                  <span className="font-medium text-slate-700">4×6 Glossy Photo Sheet</span>
                  <span className="font-mono font-bold text-[#111827] tabular-nums">
                    {formatCurrency(shop.pricing.photo4x6Rate)} / sheet
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Banner */}
          <div className="mt-6 flex items-center justify-center gap-3.5 rounded-2xl bg-rose-50 px-5 py-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e11d5a] text-white">
              <Printer className="h-5 w-5" />
            </div>
            <div>
              <p className="text-lg font-extrabold tracking-tight text-[#111827]">
                AUTOMATIC PRINT
              </p>
              <p className="text-[11px] font-semibold text-slate-600">
                Fast &bull; Easy &bull; Secure &bull; ID: {shop.id}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
