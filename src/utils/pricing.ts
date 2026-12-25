import type {
  PageRangeMode,
  PriceTier,
  PrintColorMode,
  PrintJobCategory,
  PrintQuote,
  PrintSide,
  ShopConfig,
} from '../types/print.ts';

export function parseCustomPageRange(rangeStr: string, totalPages: number): number[] {
  if (!rangeStr || !rangeStr.trim()) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = new Set<number>();
  const parts = rangeStr.split(',').map((p) => p.trim()).filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startRaw, endRaw] = part.split('-').map((n) => parseInt(n.trim(), 10));
      if (!Number.isFinite(startRaw)) continue;
      const start = Math.max(1, Math.min(totalPages, startRaw));
      const end = Number.isFinite(endRaw)
        ? Math.max(1, Math.min(totalPages, endRaw))
        : totalPages;
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let i = lo; i <= hi; i++) pages.add(i);
    } else {
      const single = parseInt(part, 10);
      if (Number.isFinite(single) && single >= 1 && single <= totalPages) {
        pages.add(single);
      }
    }
  }

  return Array.from(pages).sort((a, b) => a - b);
}

export function countEffectivePages(
  totalPages: number,
  mode: PageRangeMode,
  customRange?: string
): number {
  const safeTotal = Math.max(1, Math.floor(totalPages || 1));
  switch (mode) {
    case 'first':
    case 'last':
      return 1;
    case 'odd':
      return Math.ceil(safeTotal / 2);
    case 'even':
      return Math.max(1, Math.floor(safeTotal / 2));
    case 'custom': {
      const parsed = parseCustomPageRange(customRange || '', safeTotal);
      return Math.max(1, parsed.length);
    }
    case 'all':
    default:
      return safeTotal;
  }
}

export function resolveTierForPageCount(tiers: PriceTier[], pages: number): PriceTier | null {
  if (!tiers.length) return null;
  const sorted = [...tiers].sort((a, b) => a.fromPage - b.fromPage);
  const match = sorted.find((t) => pages >= t.fromPage && pages <= t.toPage);
  if (match) return match;
  if (pages > sorted[sorted.length - 1].toPage) return sorted[sorted.length - 1];
  return sorted[0];
}

export function routeJobToPrinter(
  shop: ShopConfig,
  colorMode: PrintColorMode,
  printSide: PrintSide,
  category: PrintJobCategory
): string {
  if (colorMode === 'color' || category === 'passport' || category === 'photo') {
    return shop.routing.colorInktank || 'Color Inktank Printer';
  }
  if (printSide === 'duplex' && !shop.routing.twoMachineMode) {
    return shop.routing.duplexMachine || shop.routing.singleBwLaser || 'Duplex Laser Printer';
  }
  return shop.routing.singleBwLaser || 'Single B&W Laser';
}

export function calculatePrintQuote(params: {
  shop: ShopConfig;
  category: PrintJobCategory;
  totalPagesInFile: number;
  pageRangeMode: PageRangeMode;
  customRange?: string;
  paperSize: string;
  colorMode: PrintColorMode;
  printSide: PrintSide;
  copies: number;
  passportCount?: number;
}): PrintQuote {
  const {
    shop,
    category,
    totalPagesInFile,
    pageRangeMode,
    customRange,
    paperSize,
    colorMode,
    printSide,
    copies,
    passportCount,
  } = params;

  const safeCopies = Math.max(1, Math.min(99, Math.floor(copies || 1)));
  const effectivePages =
    category === 'passport'
      ? 1
      : countEffectivePages(totalPagesInFile, pageRangeMode, customRange);
  const totalPagesToPrint = effectivePages * safeCopies;
  const assignedPrinter = routeJobToPrinter(shop, colorMode, printSide, category);

  // Passport Photo Pack flat pricing (Color only)
  if (category === 'passport') {
    const pack =
      shop.pricing.passportPacks.find((p) => p.count === passportCount) ||
      shop.pricing.passportPacks[0];
    const packPrice = pack ? pack.price : 40;
    return {
      effectivePages: 1,
      billableUnits: safeCopies,
      unitRate: packPrice,
      baseTotal: packPrice * safeCopies,
      bulkDiscountSaved: 0,
      totalAmount: Math.round(packPrice * safeCopies * 100) / 100,
      assignedPrinter: shop.routing.colorInktank || 'Color Inktank Printer',
      tierLabel: `${pack?.count ?? 8} Passport Photos Pack`,
      usedFallbackToA4: false,
    };
  }

  // 4x6 Photo Sheet flat pricing (Color glossy sheet only; B&W always uses B&W rate)
  if (category === 'photo' && paperSize === '4x6' && colorMode === 'color') {
    const rate = shop.pricing.photo4x6Rate || 20;
    return {
      effectivePages,
      billableUnits: totalPagesToPrint,
      unitRate: rate,
      baseTotal: rate * totalPagesToPrint,
      bulkDiscountSaved: 0,
      totalAmount: Math.round(rate * totalPagesToPrint * 100) / 100,
      assignedPrinter: shop.routing.colorInktank || 'Color Inktank Printer',
      tierLabel: '4×6 Photo Sheet Flat Rate',
      usedFallbackToA4: false,
    };
  }

  // Big Size (A3, A2, A1) flat pricing with fallback to A4
  if (
    shop.pricing.bigSizeEnabled &&
    (paperSize === 'A3' || paperSize === 'A2' || paperSize === 'A1')
  ) {
    const big = shop.pricing.bigSizeRates[paperSize];
    const bigRate = colorMode === 'color' ? big.color : big.bw;
    if (bigRate > 0) {
      return {
        effectivePages,
        billableUnits: totalPagesToPrint,
        unitRate: bigRate,
        baseTotal: bigRate * totalPagesToPrint,
        bulkDiscountSaved: 0,
        totalAmount: Math.round(bigRate * totalPagesToPrint * 100) / 100,
        assignedPrinter,
        tierLabel: `${paperSize} Big Size (${colorMode === 'color' ? 'Color' : 'B&W'})`,
        usedFallbackToA4: false,
      };
    }
  }

  // Standard A4 / Document Page-Wise Tiered Pricing
  const tiers = colorMode === 'color' ? shop.pricing.colorTiers : shop.pricing.bwTiers;
  const startingTier = [...tiers].sort((a, b) => a.fromPage - b.fromPage)[0];
  const matchedTier = resolveTierForPageCount(tiers, totalPagesToPrint);

  const startingRate = startingTier
    ? printSide === 'duplex'
      ? startingTier.duplex
      : startingTier.simplex
    : colorMode === 'color'
    ? 10
    : 2;

  const activeRate = matchedTier
    ? printSide === 'duplex'
      ? matchedTier.duplex
      : matchedTier.simplex
    : startingRate;

  const baseTotal = startingRate * totalPagesToPrint;
  const totalAmount = activeRate * totalPagesToPrint;
  const saved = Math.max(0, baseTotal - totalAmount);

  const usedFallback =
    shop.pricing.bigSizeEnabled &&
    (paperSize === 'A3' || paperSize === 'A2' || paperSize === 'A1');

  return {
    effectivePages,
    billableUnits: totalPagesToPrint,
    unitRate: activeRate,
    baseTotal: Math.round(baseTotal * 100) / 100,
    bulkDiscountSaved: Math.round(saved * 100) / 100,
    totalAmount: Math.round(totalAmount * 100) / 100,
    assignedPrinter,
    tierLabel: matchedTier
      ? `${matchedTier.fromPage}–${matchedTier.toPage} pages tier (${printSide})`
      : 'Standard A4 rate',
    usedFallbackToA4: usedFallback,
  };
}

export function formatCurrency(amount: number): string {
  if (Number.isInteger(amount)) return `₹${amount}`;
  return `₹${amount.toFixed(2)}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function playNotificationChime(enabled = true, type: 'order' | 'done' = 'order'): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'order') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.09);
      osc.frequency.setValueAtTime(783.99, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.07, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    }
  } catch {
    // Ignore audio context blocks prior to user gesture
  }
}

export function getShopSummaryRates(shop: ShopConfig): { bw: number; color: number } {
  const bwSorted = [...shop.pricing.bwTiers].sort((a, b) => a.fromPage - b.fromPage);
  const colSorted = [...shop.pricing.colorTiers].sort((a, b) => a.fromPage - b.fromPage);
  return {
    bw: bwSorted[0]?.simplex ?? 2,
    color: colSorted[0]?.simplex ?? 10,
  };
}
