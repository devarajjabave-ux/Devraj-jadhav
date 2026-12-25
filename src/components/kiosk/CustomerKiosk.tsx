import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  FileText,
  Grid3X3,
  HelpCircle,
  Image as ImageIcon,
  LayoutDashboard,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BindingEdge,
  Orientation,
  PageRangeMode,
  PrintColorMode,
  PrintJob,
  PrintJobCategory,
  PrintSide,
  ShopConfig,
} from '../../types/print';
import {
  calculatePrintQuote,
  formatCurrency,
  formatFileSize,
  getShopSummaryRates,
  parseCustomPageRange,
  playNotificationChime,
} from '../../utils/pricing';
import { PassportPhotoMaker } from './PassportPhotoMaker';

interface CustomerKioskProps {
  shop: ShopConfig;
  jobs: PrintJob[];
  onCreateJob: (payload: Partial<PrintJob>) => Promise<PrintJob>;
  onSwitchToDashboard: () => void;
}

type Lang = 'en' | 'hi' | 'mr';

const COPY: Record<
  Lang,
  {
    uploadPdf: string;
    uploadPhotos: string;
    passportTitle: string;
    makePhotos: string;
    whatsappHelp: string;
    secureNote: string;
    offlineTitle: string;
    offlineBody: string;
    printColor: string;
    paperSize: string;
    printSides: string;
    copies: string;
    orderEstimate: string;
    continueToPay: string;
    scanPayTitle: string;
    confirmPay: string;
    sending: string;
    readyTitle: string;
    printingTitle: string;
    queuedTitle: string;
    printAnother: string;
  }
> = {
  en: {
    uploadPdf: 'PDF / Document',
    uploadPhotos: 'Photos / Gallery',
    passportTitle: 'Passport Photo Maker',
    makePhotos: 'Make Photos',
    whatsappHelp: "Can't find your WhatsApp file?",
    secureNote: '100% Secure & Auto-Deleted After Print',
    offlineTitle: 'Shop Printer / PC Agent is Currently Offline',
    offlineBody:
      'Document uploads are temporarily paused because the shop counter print agent is disconnected. Please ask the shopkeeper to turn on Scan&Prints Agent on their computer.',
    printColor: 'Print Color',
    paperSize: 'Paper Size',
    printSides: 'Print Sides',
    copies: 'Number of Copies',
    orderEstimate: 'Order Estimate',
    continueToPay: 'Continue to Pay',
    scanPayTitle: 'Scan & Pay via UPI',
    confirmPay: 'Confirm Payment & Auto-Print',
    sending: 'Sending to Printer...',
    readyTitle: 'Your Print is Ready!',
    printingTitle: 'Printing Automatically...',
    queuedTitle: 'Queued at Shop Printer',
    printAnother: 'Print Another Document',
  },
  hi: {
    uploadPdf: 'PDF / डॉक्यूमेंट',
    uploadPhotos: 'फ़ोटो / गैलरी',
    passportTitle: 'पासपोर्ट फ़ोटो मेकर',
    makePhotos: 'फ़ोटो बनाएं',
    whatsappHelp: 'WhatsApp फ़ाइल नहीं मिल रही?',
    secureNote: '100% सुरक्षित · प्रिंट के बाद फ़ाइल ऑटो-डिलीट',
    offlineTitle: 'दुकान का प्रिंटर / PC एजेंट ऑफलाइन है',
    offlineBody:
      'दुकान का प्रिंट एजेंट अभी कनेक्ट नहीं है। कृपया दुकानदार से Scan&Prints एजेंट चालू करने के लिए कहें।',
    printColor: 'प्रिंट कलर',
    paperSize: 'पेपर साइज',
    printSides: 'प्रिंट साइड',
    copies: 'कॉपी की संख्या',
    orderEstimate: 'कुल अनुमान',
    continueToPay: 'भुगतान के लिए आगे बढ़ें',
    scanPayTitle: 'UPI से स्कैन और भुगतान करें',
    confirmPay: 'भुगतान पुष्टि करें और ऑटो-प्रिंट',
    sending: 'प्रिंटर पर भेजा जा रहा है...',
    readyTitle: 'आपका प्रिंट तैयार है!',
    printingTitle: 'ऑटोमैटिक प्रिंट हो रहा है...',
    queuedTitle: 'प्रिंटर कतार में जोड़ा गया',
    printAnother: 'दूसरा डॉक्यूमेंट प्रिंट करें',
  },
  mr: {
    uploadPdf: 'PDF / दस्तऐवज',
    uploadPhotos: 'फोटो / गॅलरी',
    passportTitle: 'पासपोर्ट फोटो मेकर',
    makePhotos: 'फोटो बनवा',
    whatsappHelp: 'WhatsApp फाईल सापडत नाही का?',
    secureNote: '100% सुरक्षित · प्रिंटनंतर फाईल ऑटो-डिलीट',
    offlineTitle: 'दुकानाचा प्रिंटर / PC एजंट ऑफलाइन आहे',
    offlineBody:
      'काउंटरवरील प्रिंट एजंट बंद आहे. कृपया दुकानदाराला Scan&Prints एजंट सुरू करण्यास सांगा.',
    printColor: 'प्रिंट रंग',
    paperSize: 'पेपर आकार',
    printSides: 'प्रिंट बाजू',
    copies: 'प्रतींची संख्या',
    orderEstimate: 'एकूण रक्कम',
    continueToPay: 'पेमेंटसाठी पुढे जा',
    scanPayTitle: 'UPI ने स्कॅन व पेमेंट करा',
    confirmPay: 'पेमेंट निश्चित करा आणि ऑटो-प्रिंट',
    sending: 'प्रिंटरकडे पाठवत आहे...',
    readyTitle: 'तुमची प्रिंट तयार आहे!',
    printingTitle: 'ऑटोमॅटिक प्रिंट होत आहे...',
    queuedTitle: 'प्रिंटर रांगेत जोडले आहे',
    printAnother: 'दुसरे दस्तऐवज प्रिंट करा',
  },
};

export const CustomerKiosk: React.FC<CustomerKioskProps> = ({
  shop,
  jobs,
  onCreateJob,
  onSwitchToDashboard,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [lang, setLang] = useState<Lang>('en');
  const [soundOn, setSoundOn] = useState(true);
  const [showWhatsappTip, setShowWhatsappTip] = useState(false);
  const [showPassportMaker, setShowPassportMaker] = useState(false);

  // Uploaded file state
  const [category, setCategory] = useState<PrintJobCategory>('document');
  const [fileName, setFileName] = useState('');
  const [fileType, setFileType] = useState('application/pdf');
  const [fileSizeBytes, setFileSizeBytes] = useState(0);
  const [totalPagesInFile, setTotalPagesInFile] = useState(1);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | undefined>(undefined);
  const [passportCount, setPassportCount] = useState<number>(
    shop.pricing.passportPacks[0]?.count ?? 8
  );

  // Configuration options
  const enabledPaperSizes = shop.kioskOptions.paperSizes.filter((p) => p.enabled);
  const [paperSize, setPaperSize] = useState<string>(enabledPaperSizes[0]?.id || 'A4');
  const [orientation, setOrientation] = useState<Orientation>('portrait');
  const [colorMode, setColorMode] = useState<PrintColorMode>(
    shop.pricing.bwEnabled ? 'bw' : 'color'
  );
  const [printSide, setPrintSide] = useState<PrintSide>('simplex');
  const [bindingEdge, setBindingEdge] = useState<BindingEdge>('long');
  const [pageRangeMode, setPageRangeMode] = useState<PageRangeMode>('all');
  const [customRange, setCustomRange] = useState('');
  const [copies, setCopies] = useState(1);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('UPI (GPay)');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  const docInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const isOfflineBlocked =
    shop.printerStatus !== 'online' && shop.safeguards.pausePaymentsOnError;
  const summaryRates = getShopSummaryRates(shop);
  const t = COPY[lang];

  const liveActiveJob = useMemo(
    () => (activeJobId ? jobs.find((j) => j.id === activeJobId) || null : null),
    [jobs, activeJobId]
  );

  // Play completion chime once when the customer's active job completes
  const lastCompletedIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (
      step === 4 &&
      liveActiveJob?.status === 'completed' &&
      lastCompletedIdRef.current !== liveActiveJob.id
    ) {
      lastCompletedIdRef.current = liveActiveJob.id;
      playNotificationChime(soundOn, 'done');
    }
  }, [step, liveActiveJob, soundOn]);

  // Keep selected options valid if shopkeeper toggles them off in the dashboard
  useEffect(() => {
    if (!shop.pricing.bwEnabled && shop.pricing.colorEnabled && colorMode === 'bw') {
      setColorMode('color');
    } else if (!shop.pricing.colorEnabled && shop.pricing.bwEnabled && colorMode === 'color') {
      setColorMode('bw');
    }
  }, [shop.pricing.bwEnabled, shop.pricing.colorEnabled, colorMode]);

  useEffect(() => {
    const enabledSizes = shop.kioskOptions.paperSizes.filter((p) => p.enabled);
    if (enabledSizes.length > 0 && !enabledSizes.some((p) => p.id === paperSize)) {
      setPaperSize(enabledSizes[0].id);
    }
  }, [shop.kioskOptions.paperSizes, paperSize]);

  useEffect(() => {
    if (!shop.kioskOptions.duplexEnabled && printSide === 'duplex') {
      setPrintSide('simplex');
    } else if (!shop.kioskOptions.singleSidedEnabled && shop.kioskOptions.duplexEnabled && printSide === 'simplex') {
      setPrintSide('duplex');
    }
  }, [shop.kioskOptions.duplexEnabled, shop.kioskOptions.singleSidedEnabled, printSide]);

  useEffect(() => {
    if (!shop.kioskOptions.portraitEnabled && shop.kioskOptions.landscapeEnabled && orientation === 'portrait') {
      setOrientation('landscape');
    } else if (!shop.kioskOptions.landscapeEnabled && shop.kioskOptions.portraitEnabled && orientation === 'landscape') {
      setOrientation('portrait');
    }
  }, [shop.kioskOptions.portraitEnabled, shop.kioskOptions.landscapeEnabled, orientation]);

  useEffect(() => {
    const allowedModes = (['all', 'odd', 'even', 'first', 'last', 'custom'] as PageRangeMode[]).filter(
      (m) => shop.kioskOptions.pageRanges[m]
    );
    if (allowedModes.length > 0 && !allowedModes.includes(pageRangeMode)) {
      setPageRangeMode(allowedModes[0]);
    }
  }, [shop.kioskOptions.pageRanges, pageRangeMode]);

  const customRangeInvalid =
    pageRangeMode === 'custom' &&
    customRange.trim().length > 0 &&
    parseCustomPageRange(customRange, totalPagesInFile).length === 0;

  const quote = useMemo(
    () =>
      calculatePrintQuote({
        shop,
        category,
        totalPagesInFile,
        pageRangeMode,
        customRange,
        paperSize,
        colorMode: category === 'passport' ? 'color' : colorMode,
        printSide: category === 'passport' || category === 'photo' ? 'simplex' : printSide,
        copies,
        passportCount,
      }),
    [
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
    ]
  );

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCategory('document');
    setFileName(file.name);
    setFileType(file.type || 'application/pdf');
    setFileSizeBytes(file.size);
    setColorMode(shop.pricing.bwEnabled ? 'bw' : 'color');
    setPaperSize(enabledPaperSizes[0]?.id || 'A4');

    let detectedPages = 1;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        const buffer = await file.arrayBuffer();
        const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
        detectedPages = Math.max(1, pdfDoc.getPageCount());
      } catch {
        // Fallback page estimation
        detectedPages = Math.max(1, Math.round(file.size / 160_000));
      }
      // Keep small preview data URL if <= 3MB
      if (file.size <= 3_000_000) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') setPreviewDataUrl(reader.result);
        };
        reader.readAsDataURL(file);
      } else {
        setPreviewDataUrl(undefined);
      }
    } else {
      detectedPages = Math.max(1, Math.round(file.size / 120_000));
      setPreviewDataUrl(undefined);
    }

    setTotalPagesInFile(detectedPages);
    setPageRangeMode('all');
    setCustomRange('');
    setStep(2);
    e.target.value = '';
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCategory('photo');
    setFileName(file.name);
    setFileType(file.type || 'image/jpeg');
    setFileSizeBytes(file.size);
    setTotalPagesInFile(1);
    setColorMode('color');
    setPrintSide('simplex');
    setPaperSize('A4');

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPreviewDataUrl(reader.result);
    };
    reader.readAsDataURL(file);

    setStep(2);
    e.target.value = '';
  };

  const handlePassportComplete = (res: {
    fileName: string;
    dataUrl: string;
    passportCount: number;
    fileSizeBytes: number;
  }) => {
    setCategory('passport');
    setFileName(res.fileName);
    setFileType('image/jpeg');
    setFileSizeBytes(res.fileSizeBytes);
    setPreviewDataUrl(res.dataUrl);
    setTotalPagesInFile(1);
    setColorMode('color');
    setPrintSide('simplex');
    setPaperSize('4x6');
    setPassportCount(res.passportCount);
    setShowPassportMaker(false);
    setStep(2);
  };

  const handlePayAndPrint = async () => {
    if (isOfflineBlocked || submitting) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const created = await onCreateJob({
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim() || undefined,
        fileName,
        fileType,
        fileSizeBytes,
        category,
        totalPagesInFile,
        effectivePages: quote.effectivePages,
        pageRangeMode,
        customRange: pageRangeMode === 'custom' ? customRange : undefined,
        paperSize: paperSize === '4x6' ? '4×6 Photo' : paperSize,
        orientation,
        colorMode: category === 'passport' ? 'color' : colorMode,
        printSide: category === 'passport' || category === 'photo' ? 'simplex' : printSide,
        bindingEdge,
        copies,
        passportCount: category === 'passport' ? passportCount : undefined,
        unitRate: quote.unitRate,
        bulkDiscountSaved: quote.bulkDiscountSaved,
        totalAmount: quote.totalAmount,
        assignedPrinter: quote.assignedPrinter,
        paymentMethod,
        paymentRef:
          paymentMethod === 'Cash on Print'
            ? 'CASH-DUE'
            : `UPI${Date.now().toString().slice(-10)}`,
        previewDataUrl,
      });
      setActiveJobId(created.id);
      setStep(4);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to send print job. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setStep(1);
    setFileName('');
    setPreviewDataUrl(undefined);
    setActiveJobId(null);
    setSubmitError(null);
    setCopies(1);
    setShowPassportMaker(false);
  };

  const upiUri = `upi://pay?pa=${encodeURIComponent(shop.upiId)}&pn=${encodeURIComponent(
    shop.shopName
  )}&am=${quote.totalAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Print ${fileName.slice(0, 20)}`)}`;

  const duplexEnabledInShop = shop.kioskOptions.printSidesEnabled && shop.kioskOptions.duplexEnabled;
  const showBindingEdge =
    duplexEnabledInShop && printSide === 'duplex' && shop.kioskOptions.bindingEdgeEnabled;

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col">
      {/* Compact Sticky Kiosk Header (matching screenshot 114159) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-[#e11d5a]">
              <Printer className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-[#111827]">{shop.shopName}</p>
              <p className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                {formatCurrency(summaryRates.bw)} B&amp;W ·{' '}
                <span className="text-[#e11d5a]">{formatCurrency(summaryRates.color)} Color</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {shop.serviceModes.multiLanguage && (
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as Lang)}
                aria-label="Language"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value="en">EN</option>
                <option value="hi">हिंदी</option>
                <option value="mr">मराठी</option>
              </select>
            )}

            <button
              type="button"
              onClick={() => setSoundOn(!soundOn)}
              aria-label="Toggle sound"
              className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            >
              {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            </button>

            <span
              className={`rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide whitespace-nowrap ${
                shop.printerStatus === 'online'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-[#e11d5a]'
              }`}
            >
              {shop.printerStatus === 'online' ? 'ONLINE' : 'OFFLINE'}
            </span>

            <button
              type="button"
              onClick={onSwitchToDashboard}
              title="Back to Shop Dashboard"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>Admin</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Kiosk Workspace */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        {/* 4-Step Progress Bar (matching screenshot 114159) */}
        <div className="mb-6 flex items-center justify-between px-2">
          {[1, 2, 3, 4].map((num, idx) => {
            const active = step === num;
            const done = step > num;
            return (
              <React.Fragment key={num}>
                <div className="flex flex-col items-center">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-extrabold transition-colors ${
                      active
                        ? 'bg-[#e11d5a] text-white shadow-sm'
                        : done
                        ? 'bg-[#111827] text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {num}
                  </div>
                </div>
                {idx < 3 && (
                  <div
                    className={`mx-2 h-1 flex-1 rounded-full ${
                      step > num ? 'bg-[#111827]' : 'bg-slate-200'
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* STEP 1: Upload (or Passport Photo Maker) */}
        {step === 1 && !showPassportMaker && (
          <div className="space-y-5">
            {isOfflineBlocked && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                    <AlertCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-amber-800">Shop Printer Offline</p>
                    <h2 className="mt-1 text-base font-extrabold text-[#111827]">
                      {t.offlineTitle}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-amber-950/80">
                      {t.offlineBody}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <input
              ref={docInputRef}
              type="file"
              accept=".pdf,.doc,.docx,application/pdf"
              onChange={handleDocumentUpload}
              className="hidden"
            />
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />

            {/* Two Primary Upload Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                disabled={isOfflineBlocked}
                onClick={() => docInputRef.current?.click()}
                className={`flex flex-col items-center justify-center rounded-3xl border-2 border-rose-100 bg-white px-6 py-10 text-center transition-all ${
                  isOfflineBlocked
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:border-[#e11d5a] hover:bg-rose-50/30 active:scale-[0.99]'
                }`}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-[#e11d5a]">
                  <FileText className="h-7 w-7" />
                </div>
                <p className="mt-4 text-base font-extrabold text-[#111827]">{t.uploadPdf}</p>
                <p className="mt-1 text-xs font-semibold text-[#e11d5a]">PDF, DOCX, DOC</p>
                <p className="mt-3 text-[11px] font-medium text-slate-500">Max 50 MB</p>
              </button>

              <button
                type="button"
                disabled={isOfflineBlocked}
                onClick={() => photoInputRef.current?.click()}
                className={`flex flex-col items-center justify-center rounded-3xl border-2 border-emerald-100 bg-white px-6 py-10 text-center transition-all ${
                  isOfflineBlocked
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:border-emerald-500 hover:bg-emerald-50/30 active:scale-[0.99]'
                }`}
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <ImageIcon className="h-7 w-7" />
                </div>
                <p className="mt-4 text-base font-extrabold text-[#111827]">{t.uploadPhotos}</p>
                <p className="mt-1 text-xs font-semibold text-emerald-700">
                  JPG, PNG, HEIC, WEBP
                </p>
                <p className="mt-3 text-[11px] font-medium text-slate-500">Max 50 MB</p>
              </button>
            </div>

            {/* Passport Photo Maker Card */}
            {shop.pricing.passportEnabled && (
              <div
                className={`flex flex-col gap-4 rounded-3xl border-2 border-purple-100 bg-white p-5 sm:flex-row sm:items-center sm:justify-between ${
                  isOfflineBlocked ? 'opacity-50' : ''
                }`}
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-purple-100 text-purple-700">
                    <Grid3X3 className="h-7 w-7" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-base font-extrabold text-[#111827]">{t.passportTitle}</p>
                      <span className="text-[10px] font-extrabold uppercase tracking-wide text-purple-700">
                        New
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      35×45 mm · Stamp · Visa Photo Grid
                    </p>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-purple-700 tabular-nums">
                      From {formatCurrency(shop.pricing.passportPacks[0]?.price ?? 40)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isOfflineBlocked}
                  onClick={() => setShowPassportMaker(true)}
                  className="rounded-xl bg-purple-600 px-5 py-3 text-xs font-bold text-white hover:bg-purple-700 transition-colors disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  {t.makePhotos}
                </button>
              </div>
            )}

            {/* WhatsApp File Helper Accordion */}
            <div className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowWhatsappTip(!showWhatsappTip)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-[#111827]"
              >
                <HelpCircle className="h-4 w-4 text-emerald-600" />
                <span>{t.whatsappHelp}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    showWhatsappTip ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showWhatsappTip && (
                <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600">
                  In WhatsApp, open the PDF/document → tap the 3-dot menu → choose{' '}
                  <strong className="text-slate-900">Save to Device</strong> or{' '}
                  <strong className="text-slate-900">Share → Files</strong>, then select it from
                  your <strong className="text-slate-900">Downloads</strong> folder here.
                </div>
              )}

              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                <span>{t.secureNote}</span>
              </p>
            </div>
          </div>
        )}

        {/* Passport Photo Maker Sub-View */}
        {step === 1 && showPassportMaker && (
          <PassportPhotoMaker
            packs={shop.pricing.passportPacks}
            onCancel={() => setShowPassportMaker(false)}
            onComplete={handlePassportComplete}
          />
        )}

        {/* STEP 2: Print Options (dynamically driven by Dashboard -> Kiosk Print Options!) */}
        {step === 2 && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex min-w-0 items-center gap-3">
                  {previewDataUrl && fileType.startsWith('image/') ? (
                    <img
                      src={previewDataUrl}
                      alt={fileName}
                      className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-[#e11d5a]">
                      <FileText className="h-6 w-6" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#111827]">{fileName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {category === 'passport'
                        ? `${passportCount} Passport Photos Grid`
                        : `${totalPagesInFile} page(s)`}{' '}
                      · {formatFileSize(fileSizeBytes)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-[#e11d5a] hover:underline shrink-0"
                >
                  Change
                </button>
              </div>

              {/* Manual Page Count Adjuster for DOCX/non-PDF files */}
              {category === 'document' && !fileName.toLowerCase().endsWith('.pdf') && (
                <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
                  <span className="text-xs font-bold text-[#111827]">
                    Confirm Document Page Count
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTotalPagesInFile(Math.max(1, totalPagesInFile - 1))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center font-mono text-sm font-bold tabular-nums">
                      {totalPagesInFile}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTotalPagesInFile(totalPagesInFile + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Color Mode */}
              {category !== 'passport' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {t.printColor}
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-3">
                    {shop.pricing.bwEnabled && (
                      <button
                        type="button"
                        onClick={() => setColorMode('bw')}
                        className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                          colorMode === 'bw'
                            ? 'border-[#111827] bg-[#111827] text-white'
                            : 'border-slate-200 bg-white text-slate-800'
                        }`}
                      >
                        <div className="text-sm font-bold">Black &amp; White</div>
                        <div className="font-mono text-xs opacity-80 tabular-nums">
                          From {formatCurrency(summaryRates.bw)}/pg
                        </div>
                      </button>
                    )}
                    {shop.pricing.colorEnabled && (
                      <button
                        type="button"
                        onClick={() => setColorMode('color')}
                        className={`rounded-xl border px-4 py-3 text-left transition-colors ${
                          colorMode === 'color'
                            ? 'border-[#e11d5a] bg-[#e11d5a] text-white'
                            : 'border-slate-200 bg-white text-slate-800'
                        }`}
                      >
                        <div className="text-sm font-bold">Full Color</div>
                        <div className="font-mono text-xs opacity-90 tabular-nums">
                          From {formatCurrency(summaryRates.color)}/pg
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Paper Size (honors shopkeeper toggles) */}
              {shop.kioskOptions.paperSizeEnabled && enabledPaperSizes.length > 0 && category !== 'passport' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    {t.paperSize}
                  </p>
                  <select
                    value={paperSize}
                    onChange={(e) => setPaperSize(e.target.value)}
                    className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-[#111827] focus:border-[#e11d5a] focus:outline-none"
                  >
                    {enabledPaperSizes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.dimensions})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Print Sides (Duplex) & Binding Edge */}
              {category === 'document' && shop.kioskOptions.printSidesEnabled && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      {t.printSides}
                    </p>
                    <div className="mt-2.5 grid grid-cols-2 gap-3">
                      {shop.kioskOptions.singleSidedEnabled && (
                        <button
                          type="button"
                          onClick={() => setPrintSide('simplex')}
                          className={`rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                            printSide === 'simplex'
                              ? 'border-[#111827] bg-[#111827] text-white'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          Single Sided
                        </button>
                      )}
                      {duplexEnabledInShop && (
                        <button
                          type="button"
                          onClick={() => setPrintSide('duplex')}
                          className={`rounded-xl border px-4 py-3 text-sm font-bold transition-colors ${
                            printSide === 'duplex'
                              ? 'border-[#111827] bg-[#111827] text-white'
                              : 'border-slate-200 text-slate-700'
                          }`}
                        >
                          Double Sided (Duplex)
                        </button>
                      )}
                    </div>
                  </div>

                  {showBindingEdge && (
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Binding Edge
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        {shop.kioskOptions.longEdgeEnabled && (
                          <button
                            type="button"
                            onClick={() => setBindingEdge('long')}
                            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                              bindingEdge === 'long'
                                ? 'border-[#e11d5a] bg-rose-50 text-[#e11d5a]'
                                : 'border-slate-200 text-slate-700'
                            }`}
                          >
                            Long Edge (Book)
                          </button>
                        )}
                        {shop.kioskOptions.shortEdgeEnabled && (
                          <button
                            type="button"
                            onClick={() => setBindingEdge('short')}
                            className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                              bindingEdge === 'short'
                                ? 'border-[#e11d5a] bg-rose-50 text-[#e11d5a]'
                                : 'border-slate-200 text-slate-700'
                            }`}
                          >
                            Short Edge (Flip Top)
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Orientation & Page Range */}
              {category === 'document' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {shop.kioskOptions.orientationEnabled && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Orientation
                      </p>
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        {shop.kioskOptions.portraitEnabled && (
                          <button
                            type="button"
                            onClick={() => setOrientation('portrait')}
                            className={`rounded-xl border py-2.5 text-xs font-bold ${
                              orientation === 'portrait'
                                ? 'border-[#111827] bg-[#111827] text-white'
                                : 'border-slate-200 text-slate-700'
                            }`}
                          >
                            Portrait
                          </button>
                        )}
                        {shop.kioskOptions.landscapeEnabled && (
                          <button
                            type="button"
                            onClick={() => setOrientation('landscape')}
                            className={`rounded-xl border py-2.5 text-xs font-bold ${
                              orientation === 'landscape'
                                ? 'border-[#111827] bg-[#111827] text-white'
                                : 'border-slate-200 text-slate-700'
                            }`}
                          >
                            Landscape
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {shop.kioskOptions.pageRangeEnabled && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Page Range
                      </p>
                      <select
                        value={pageRangeMode}
                        onChange={(e) => setPageRangeMode(e.target.value as PageRangeMode)}
                        className="mt-2.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-[#111827]"
                      >
                        {shop.kioskOptions.pageRanges.all && <option value="all">All Pages</option>}
                        {shop.kioskOptions.pageRanges.odd && <option value="odd">Odd Pages (1,3,5...)</option>}
                        {shop.kioskOptions.pageRanges.even && <option value="even">Even Pages (2,4,6...)</option>}
                        {shop.kioskOptions.pageRanges.first && <option value="first">First Page Only</option>}
                        {shop.kioskOptions.pageRanges.last && <option value="last">Last Page Only</option>}
                        {shop.kioskOptions.pageRanges.custom && <option value="custom">Custom Range</option>}
                      </select>
                      {pageRangeMode === 'custom' && (
                        <>
                          <input
                            type="text"
                            value={customRange}
                            onChange={(e) => setCustomRange(e.target.value)}
                            placeholder={`e.g. 1-${Math.min(4, totalPagesInFile)}, ${totalPagesInFile}`}
                            className={`mt-2 w-full rounded-xl border px-3 py-2 font-mono text-xs ${
                              customRangeInvalid ? 'border-red-400 bg-red-50' : 'border-slate-200'
                            }`}
                          />
                          {customRangeInvalid && (
                            <p className="mt-1 text-[11px] font-medium text-red-600">
                              Enter pages between 1 and {totalPagesInFile}.
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Copies Stepper */}
              <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
                <div>
                  <p className="text-sm font-bold text-[#111827]">{t.copies}</p>
                  <p className="text-xs text-slate-500">
                    Bulk discount applies automatically on larger quantities
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCopies(Math.max(1, copies - 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center font-mono text-lg font-extrabold tabular-nums">
                    {copies}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCopies(Math.min(99, copies + 1))}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Price Summary Column */}
            <div className="lg:col-span-4">
              <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <h3 className="text-sm font-bold text-[#111827]">{t.orderEstimate}</h3>
                <div className="space-y-2 border-b border-slate-100 pb-4 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Applied Rate</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(quote.unitRate)} {category === 'passport' ? '/ pack' : '/ pg'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Billable {category === 'passport' ? 'Packs' : 'Pages'}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {quote.billableUnits}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Assigned Machine</span>
                    <span className="truncate max-w-[140px] font-semibold text-slate-900">
                      {quote.assignedPrinter}
                    </span>
                  </div>
                  {quote.bulkDiscountSaved > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-700">
                      <span>Bulk Discount Saved</span>
                      <span className="font-mono tabular-nums">
                        −{formatCurrency(quote.bulkDiscountSaved)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-bold text-[#111827]">Total Payable</span>
                  <span className="font-mono text-2xl font-extrabold text-[#e11d5a] tabular-nums">
                    {formatCurrency(quote.totalAmount)}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="w-full rounded-xl bg-[#e11d5a] py-3.5 text-sm font-bold text-white hover:bg-[#c8154e] transition-colors"
                >
                  {t.continueToPay} {formatCurrency(quote.totalAmount)}
                </button>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to Upload
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: UPI & Cash on Print Checkout */}
        {step === 3 && (
          <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#111827]">
                  {paymentMethod === 'Cash on Print' ? 'Cash on Print (Pay at Counter)' : t.scanPayTitle}
                </h2>
                <p className="text-xs text-slate-500">
                  {paymentMethod === 'Cash on Print'
                    ? 'Show your order token and pay cash at the counter to start printing.'
                    : 'Instant print starts right after payment confirms.'}
                </p>
              </div>
              <span className="font-mono text-2xl font-extrabold text-[#e11d5a] tabular-nums">
                {formatCurrency(quote.totalAmount)}
              </span>
            </div>

            {shop.safeguards.allowCashOnPrint !== false && (
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    if (paymentMethod === 'Cash on Print') setPaymentMethod('UPI (GPay)');
                  }}
                  className={`rounded-lg py-2.5 text-xs font-bold transition-colors ${
                    paymentMethod !== 'Cash on Print'
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-slate-600 hover:text-[#111827]'
                  }`}
                >
                  Pay via UPI
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('Cash on Print')}
                  className={`rounded-lg py-2.5 text-xs font-bold transition-colors ${
                    paymentMethod === 'Cash on Print'
                      ? 'bg-amber-500 text-slate-950 shadow-xs'
                      : 'text-slate-600 hover:text-[#111827]'
                  }`}
                >
                  Cash on Print
                </button>
              </div>
            )}

            {paymentMethod !== 'Cash on Print' ? (
              <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
                <div className="rounded-2xl border-2 border-[#e11d5a] bg-white p-3">
                  <QRCodeSVG value={upiUri} size={172} level="M" fgColor="#111827" />
                </div>
                <p className="mt-3 font-mono text-xs font-bold text-slate-800">{shop.upiId}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Scan with PhonePe, GPay, Paytm, or any UPI app
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
                <p className="text-sm font-extrabold text-amber-950">Pay Cash at Shop Counter</p>
                <p className="mt-1.5 text-xs leading-relaxed text-amber-900">
                  Your file will be sent to the counter right away. Hand{' '}
                  <strong className="font-mono">{formatCurrency(quote.totalAmount)}</strong> cash to{' '}
                  <strong>{shop.ownerName}</strong> with your Order Token, and printing starts immediately.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Your Name (optional)</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in Customer"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-[#e11d5a] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-slate-600">Phone (optional)</span>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 font-mono text-sm focus:border-[#e11d5a] focus:outline-none"
                />
              </label>
            </div>

            {paymentMethod !== 'Cash on Print' && (
              <div className="grid grid-cols-3 gap-2">
                {['UPI (GPay)', 'UPI (PhonePe)', 'UPI (Paytm)'].map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setPaymentMethod(method)}
                    className={`rounded-xl border py-2 text-xs font-bold ${
                      paymentMethod === method
                        ? 'border-[#111827] bg-[#111827] text-white'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    {method.replace('UPI (', '').replace(')', '')}
                  </button>
                ))}
              </div>
            )}

            {submitError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {submitError}
              </div>
            )}

            <button
              type="button"
              disabled={submitting || isOfflineBlocked}
              onClick={handlePayAndPrint}
              className={`w-full rounded-2xl py-4 text-sm font-extrabold text-white transition-colors disabled:opacity-50 ${
                paymentMethod === 'Cash on Print'
                  ? 'bg-[#111827] hover:bg-slate-800'
                  : 'bg-[#e11d5a] hover:bg-[#c8154e]'
              }`}
            >
              {submitting
                ? t.sending
                : paymentMethod === 'Cash on Print'
                ? `Place Cash Order & Get Token (${formatCurrency(quote.totalAmount)})`
                : `${t.confirmPay} (${formatCurrency(quote.totalAmount)})`}
            </button>

            <button
              type="button"
              onClick={() => setStep(2)}
              className="flex w-full items-center justify-center gap-1 py-1 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Print Options
            </button>
          </div>
        )}

        {/* STEP 4: Live Printing Tracker */}
        {step === 4 && (
          <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 text-center space-y-5">
            {(() => {
              const status = liveActiveJob?.status || 'queued';
              const totalUnits = Math.max(
                1,
                (liveActiveJob?.effectivePages || quote.effectivePages) *
                  (liveActiveJob?.copies || copies)
              );
              const doneUnits = liveActiveJob?.progressPages || 0;
              const pct = status === 'completed' ? 100 : Math.min(95, Math.round((doneUnits / totalUnits) * 100));

              return (
                <>
                  <div
                    className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
                      status === 'completed'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-50 text-[#e11d5a]'
                    }`}
                  >
                    {status === 'completed' ? (
                      <CheckCircle2 className="h-9 w-9" />
                    ) : (
                      <Printer className="h-9 w-9" />
                    )}
                  </div>

                  <div>
                    <p className="font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
                      Order Token
                    </p>
                    <p className="mt-1 font-mono text-3xl font-extrabold text-[#111827] tabular-nums">
                      #{liveActiveJob?.token || 'SP-NEW'}
                    </p>
                    <h2 className="mt-2 text-lg font-extrabold text-[#111827]">
                      {status === 'completed'
                        ? t.readyTitle
                        : status === 'pending_payment'
                        ? 'Pay Cash at Counter to Print'
                        : status === 'printing'
                        ? t.printingTitle
                        : t.queuedTitle}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {status === 'completed'
                        ? 'Please collect your pages from the counter tray.'
                        : status === 'pending_payment'
                        ? `Show Token #${liveActiveJob?.token || 'SP-NEW'} and pay ${formatCurrency(
                            liveActiveJob?.totalAmount ?? quote.totalAmount
                          )} cash at the counter.`
                        : `Sent directly to ${liveActiveJob?.assignedPrinter || quote.assignedPrinter}`}
                    </p>
                  </div>

                  <div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full transition-all duration-500 ${
                          status === 'completed'
                            ? 'bg-emerald-500'
                            : status === 'pending_payment'
                            ? 'bg-amber-500'
                            : 'bg-[#e11d5a]'
                        }`}
                        style={{
                          width: `${Math.max(
                            status === 'pending_payment' ? 10 : status === 'queued' ? 15 : 22,
                            pct
                          )}%`,
                        }}
                      />
                    </div>
                    <p className="mt-2 font-mono text-xs font-semibold text-slate-600 tabular-nums">
                      {status === 'completed'
                        ? `${totalUnits}/${totalUnits} pages completed`
                        : status === 'pending_payment'
                        ? 'Waiting for counter cash confirmation'
                        : `${doneUnits}/${totalUnits} pages printed`}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-50 p-4 text-left text-xs space-y-2 text-slate-600">
                    <div className="flex justify-between">
                      <span>File</span>
                      <span className="max-w-[220px] truncate font-semibold text-slate-900">
                        {liveActiveJob?.fileName || fileName}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>{status === 'pending_payment' ? 'Cash Payable' : 'Amount Paid'}</span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatCurrency(liveActiveJob?.totalAmount ?? quote.totalAmount)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Privacy</span>
                      <span className="font-semibold text-emerald-700">
                        {liveActiveJob?.fileDeleted
                          ? 'File auto-deleted'
                          : 'Will auto-delete after print'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="flex-1 rounded-xl bg-[#111827] py-3 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      {t.printAnother}
                    </button>
                    <button
                      type="button"
                      onClick={onSwitchToDashboard}
                      className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
                    >
                      Open Shop Dashboard
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </main>

      {/* Quiet Footer matching screenshot 114159 */}
      <footer className="py-5 text-center text-xs text-slate-500">
        Powered by{' '}
        <span className="font-extrabold text-[#111827]">
          Scan<span className="text-[#e11d5a]">&amp;</span>Prints
        </span>{' '}
        · Smart Self-Service Printing
      </footer>
    </div>
  );
};
