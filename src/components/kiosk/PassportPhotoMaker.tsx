import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Grid3X3, Upload } from 'lucide-react';
import { PassportPack } from '../../types/print';
import { formatCurrency } from '../../utils/pricing';

interface PassportPhotoMakerProps {
  packs: PassportPack[];
  onCancel: () => void;
  onComplete: (result: {
    fileName: string;
    dataUrl: string;
    passportCount: number;
    fileSizeBytes: number;
  }) => void;
}

const BG_OPTIONS = [
  { id: 'original', label: 'Original', color: 'transparent', swatch: '#e2e8f0' },
  { id: 'white', label: 'Pure White', color: '#ffffff', swatch: '#ffffff' },
  { id: 'blue', label: 'Studio Blue', color: '#dbeafe', swatch: '#60a5fa' },
];

export const PassportPhotoMaker: React.FC<PassportPhotoMakerProps> = ({
  packs,
  onCancel,
  onComplete,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [selectedPack, setSelectedPack] = useState<PassportPack>(
    packs[0] || { id: 'pp-8', count: 8, price: 40, label: '8 Photos' }
  );

  useEffect(() => {
    if (!packs.length) return;
    const match = packs.find((p) => p.id === selectedPack.id);
    if (match) {
      if (match.price !== selectedPack.price || match.count !== selectedPack.count) {
        setSelectedPack(match);
      }
    } else {
      setSelectedPack(packs[0]);
    }
  }, [packs, selectedPack]);
  const [bgStyle, setBgStyle] = useState<string>('white');
  const [brightness, setBrightness] = useState<number>(105);
  const [cropZoom, setCropZoom] = useState<number>(1.0);
  const [borderEnabled, setBorderEnabled] = useState<boolean>(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setSourceUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.onload = () => {
      const count = selectedPack.count;
      const cols = count <= 6 ? 3 : 4;
      const rows = Math.ceil(count / cols);

      // Clean high-DPI sheet layout
      const photoW = 210;
      const photoH = 270; // 35x45mm ratio
      const gap = 20;
      const pad = 34;

      canvas.width = cols * photoW + (cols - 1) * gap + pad * 2;
      canvas.height = rows * photoH + (rows - 1) * gap + pad * 2 + 40;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle print guide header
      ctx.fillStyle = '#64748b';
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `Scan&Prints Passport Sheet · ${count} Photos · 35×45 mm`,
        canvas.width / 2,
        canvas.height - 14
      );

      for (let i = 0; i < count; i++) {
        const c = i % cols;
        const r = Math.floor(i / cols);
        const x = pad + c * (photoW + gap);
        const y = pad + r * (photoH + gap);

        // Background tint behind portrait
        const bgColor =
          bgStyle === 'white' ? '#ffffff' : bgStyle === 'blue' ? '#dbeafe' : '#f1f5f9';
        ctx.fillStyle = bgColor;
        ctx.fillRect(x, y, photoW, photoH);

        // Clip and draw image centered with zoom
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, photoW, photoH);
        ctx.clip();

        ctx.filter = `brightness(${brightness}%) contrast(104%)`;
        const targetRatio = photoW / photoH;
        const srcRatio = img.width / img.height;
        let sw = img.width;
        let sh = img.height;
        if (srcRatio > targetRatio) {
          sw = img.height * targetRatio;
        } else {
          sh = img.width / targetRatio;
        }
        sw = sw / cropZoom;
        sh = sh / cropZoom;
        const sx = (img.width - sw) / 2;
        const sy = Math.max(0, (img.height - sh) / 2.6);

        ctx.drawImage(img, sx, sy, sw, sh, x, y, photoW, photoH);
        ctx.restore();

        // Thin cut border
        if (borderEnabled) {
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, y, photoW, photoH);
        }
      }
    };
    img.src = sourceUrl;
  }, [sourceUrl, selectedPack, bgStyle, brightness, cropZoom, borderEnabled]);

  const handleConfirmSheet = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const approxSize = Math.round((dataUrl.length * 3) / 4);
    onComplete({
      fileName: `Passport_Photo_Grid_${selectedPack.count}x.jpg`,
      dataUrl,
      passportCount: selectedPack.count,
      fileSizeBytes: approxSize,
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
        <div className="text-right">
          <h2 className="text-base font-bold text-[#111827]">Passport Photo Maker</h2>
          <p className="text-[11px] text-slate-500">35×45 mm · Stamp · Visa Grid</p>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {!sourceUrl ? (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center rounded-3xl border-2 border-dashed border-purple-200 bg-purple-50/40 px-6 py-14 text-center transition-colors hover:bg-purple-50"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-600 text-white shadow-sm">
            <Upload className="h-6 w-6" />
          </div>
          <p className="mt-4 text-sm font-bold text-[#111827]">Upload Portrait Photo</p>
          <p className="mt-1 max-w-xs text-xs text-slate-500">
            Select a clear front-facing photo (JPG, PNG, WEBP). We arrange it automatically on a printable grid.
          </p>
        </button>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Live Grid Sheet Preview */}
          <div className="lg:col-span-7">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 p-4">
              <canvas
                ref={canvasRef}
                className="max-h-[420px] w-auto max-w-full rounded-lg bg-white shadow-md"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 text-xs font-semibold text-purple-700 hover:underline"
              >
                Change Photo
              </button>
            </div>
          </div>

          {/* Controls */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Select Photo Count Pack
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {packs.map((pack) => {
                  const active = selectedPack.id === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setSelectedPack(pack)}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#e11d5a] bg-rose-50 text-[#111827]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-bold">{pack.count} Photos</div>
                      <div className="font-mono text-xs font-semibold text-[#e11d5a] tabular-nums">
                        {formatCurrency(pack.price)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Background Tint
                </p>
                <div className="mt-2 flex gap-2">
                  {BG_OPTIONS.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBgStyle(bg.id)}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold ${
                        bgStyle === bg.id
                          ? 'border-[#111827] bg-[#111827] text-white'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-slate-300"
                        style={{ backgroundColor: bg.swatch }}
                      />
                      <span>{bg.label.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Zoom / Framing</span>
                  <span className="font-mono tabular-nums">{Math.round(cropZoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={1.8}
                  step={0.05}
                  value={cropZoom}
                  onChange={(e) => setCropZoom(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#e11d5a]"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Brightness</span>
                  <span className="font-mono tabular-nums">{brightness}%</span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={135}
                  step={1}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#e11d5a]"
                />
              </label>

              <button
                type="button"
                onClick={() => setBorderEnabled(!borderEnabled)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Grid3X3 className="h-3.5 w-3.5" /> Scissor Cut Borders
                </span>
                <span className={borderEnabled ? 'text-emerald-700' : 'text-slate-400'}>
                  {borderEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleConfirmSheet}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#e11d5a] px-5 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-[#c8154e] transition-colors"
            >
              <Check className="h-4 w-4" />
              <span>
                Use {selectedPack.count}-Photo Sheet ({formatCurrency(selectedPack.price)})
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
