export type AppView = 'dashboard' | 'kiosk';

export type DashboardTab =
  | 'queue'
  | 'pricing'
  | 'options'
  | 'printers'
  | 'standee'
  | 'binding';

export type PrinterStatus = 'online' | 'offline' | 'paper_jam' | 'out_of_paper';

export type PrintColorMode = 'bw' | 'color';

export type PrintSide = 'simplex' | 'duplex';

export type BindingEdge = 'long' | 'short';

export type Orientation = 'portrait' | 'landscape';

export type PageRangeMode = 'all' | 'odd' | 'even' | 'first' | 'last' | 'custom';

export type PrintJobCategory = 'document' | 'photo' | 'passport';

export type PrintJobStatus =
  | 'pending_payment'
  | 'queued'
  | 'printing'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface PriceTier {
  id: string;
  fromPage: number;
  toPage: number;
  simplex: number;
  duplex: number;
}

export interface BigSizeRate {
  bw: number;
  color: number;
}

export interface PassportPack {
  id: string;
  count: number;
  price: number;
  label: string;
}

export interface PaperSizeOption {
  id: string;
  name: string;
  dimensions: string;
  enabled: boolean;
  isBigSize?: boolean;
}

export interface KioskOptionsConfig {
  paperSizeEnabled: boolean;
  paperSizes: PaperSizeOption[];
  orientationEnabled: boolean;
  portraitEnabled: boolean;
  landscapeEnabled: boolean;
  pageRangeEnabled: boolean;
  pageRanges: Record<PageRangeMode, boolean>;
  printSidesEnabled: boolean;
  singleSidedEnabled: boolean;
  duplexEnabled: boolean;
  bindingEdgeEnabled: boolean;
  longEdgeEnabled: boolean;
  shortEdgeEnabled: boolean;
}

export interface ServiceModes {
  documentPrint: boolean;
  duplex: boolean;
  photoSheet4x6: boolean;
  bigSizeA3A2: boolean;
  multiLanguage: boolean;
}

export interface PrinterRoutingConfig {
  twoMachineMode: boolean;
  singleBwLaser: string;
  duplexMachine: string;
  colorInktank: string;
}

export interface SafeguardsConfig {
  pausePaymentsOnError: boolean;
  autoRefundExpiredHours: boolean;
  autoDeleteAfterPrint: boolean;
  autoPrintPaidJobs: boolean;
  soundChimeEnabled: boolean;
  allowCashOnPrint?: boolean;
}

export interface DeviceBindingInfo {
  demoTrialActive: boolean;
  trialEndsAt: string;
  secretKey: string;
  linkedPcName: string | null;
  linkedPcId: string | null;
  linkedAt: string | null;
  lastHeartbeatAt: string | null;
  approvedByAdmin: boolean;
  agentVersion?: string;
  agentPlatform?: string;
  agentPrinters?: string[];
  agentLastSeenAt?: string;
  browserAutoPrint?: boolean;
}

export interface ShopConfig {
  id: string;
  shopName: string;
  ownerName: string;
  tagline: string;
  upiId: string;
  phone: string;
  printerStatus: PrinterStatus;
  serviceModes: ServiceModes;
  pricing: {
    bwEnabled: boolean;
    bwTiers: PriceTier[];
    colorEnabled: boolean;
    colorTiers: PriceTier[];
    bigSizeEnabled: boolean;
    bigSizeRates: {
      A3: BigSizeRate;
      A2: BigSizeRate;
      A1: BigSizeRate;
    };
    passportEnabled: boolean;
    passportPacks: PassportPack[];
    photo4x6Rate: number;
  };
  kioskOptions: KioskOptionsConfig;
  routing: PrinterRoutingConfig;
  safeguards: SafeguardsConfig;
  deviceBinding: DeviceBindingInfo;
  updatedAt: string;
}

export interface PrintJob {
  id: string;
  token: string;
  shopId: string;
  customerName: string;
  customerPhone?: string;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  category: PrintJobCategory;
  totalPagesInFile: number;
  effectivePages: number;
  pageRangeMode: PageRangeMode;
  customRange?: string;
  paperSize: string;
  orientation: Orientation;
  colorMode: PrintColorMode;
  printSide: PrintSide;
  bindingEdge: BindingEdge;
  copies: number;
  passportCount?: number;
  unitRate: number;
  bulkDiscountSaved: number;
  totalAmount: number;
  assignedPrinter: string;
  status: PrintJobStatus;
  progressPages: number;
  paymentMethod: string;
  paymentRef: string;
  previewDataUrl?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  fileDeleted?: boolean;
  agentClaimedAt?: string;
  lastError?: string;
  isTestPrint?: boolean;
}

export interface DailyMetric {
  day: string;
  pages: number;
  revenue: number;
  jobs: number;
}

export interface PrintQuote {
  effectivePages: number;
  billableUnits: number;
  unitRate: number;
  baseTotal: number;
  bulkDiscountSaved: number;
  totalAmount: number;
  assignedPrinter: string;
  tierLabel: string;
  usedFallbackToA4: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  ownerName: string;
  shopId: string;
  shopName: string;
  createdAt: string;
}

export type PublicShopConfig = Omit<ShopConfig, 'deviceBinding' | 'phone'> & {
  deviceBinding: Pick<ShopConfig['deviceBinding'], 'demoTrialActive' | 'trialEndsAt'>;
};
