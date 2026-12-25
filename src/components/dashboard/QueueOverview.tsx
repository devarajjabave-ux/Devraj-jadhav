import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Layers,
  Play,
  Printer,
  Search,
  Trash2,
  X,
  AlertTriangle,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { PrintJob, PrintJobStatus, ShopConfig } from '../../types/print';
import { WEEKLY_METRICS } from '../../utils/defaults';
import { formatCurrency, formatFileSize, formatRelativeTime } from '../../utils/pricing';
import { ToggleSwitch } from '../ToggleSwitch';

interface QueueOverviewProps {
  shop: ShopConfig;
  jobs: PrintJob[];
  onUpdateShop: (patch: Partial<ShopConfig>) => void;
  onUpdateJob: (jobId: string, patch: Partial<PrintJob>) => void;
  onDeleteJob: (jobId: string) => void;
  onOpenKiosk: () => void;
  onOpenStandee: () => void;
}

const STATUS_LABELS: Record<PrintJobStatus, { text: string; className: string }> = {
  pending_payment: { text: 'Pending Pay', className: 'text-amber-700' },
  queued: { text: 'Queued', className: 'text-sky-700' },
  printing: { text: 'Printing', className: 'text-[#e11d5a]' },
  completed: { text: 'Completed', className: 'text-emerald-700' },
  error: { text: 'Error', className: 'text-red-700' },
  cancelled: { text: 'Cancelled', className: 'text-slate-500' },
};

export const QueueOverview: React.FC<QueueOverviewProps> = ({
  shop,
  jobs,
  onUpdateShop,
  onUpdateJob,
  onDeleteJob,
  onOpenKiosk,
  onOpenStandee,
}) => {
  const [filter, setFilter] = useState<'all' | PrintJobStatus>('all');
  const [search, setSearch] = useState('');
  const [previewJob, setPreviewJob] = useState<PrintJob | null>(null);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const agentAgeMs = shop.deviceBinding.agentLastSeenAt
    ? Date.now() - new Date(shop.deviceBinding.agentLastSeenAt).getTime()
    : Infinity;
  const isRealAgentConnected = agentAgeMs >= 0 && agentAgeMs <= 45_000;
  const browserAutoPrintOn = Boolean(shop.deviceBinding.browserAutoPrint);

  // Automatic print engine simulator only runs when no real PC Print Agent or Browser Auto-Print is connected
  useEffect(() => {
    if (shop.printerStatus !== 'online' || isRealAgentConnected || browserAutoPrintOn) return;
    const activePrinting = jobs.find((j) => j.status === 'printing');
    if (!activePrinting) {
      if (shop.safeguards.autoPrintPaidJobs) {
        const nextQueued = jobs.find((j) => j.status === 'queued');
        if (nextQueued) {
          const timer = window.setTimeout(() => {
            onUpdateJob(nextQueued.id, { status: 'printing', progressPages: 0 });
          }, 900);
          return () => clearTimeout(timer);
        }
      }
      return;
    }

    const total = Math.max(1, activePrinting.effectivePages * activePrinting.copies);
    const current = activePrinting.progressPages || 0;
    const timer = window.setTimeout(() => {
      const step = Math.max(1, Math.ceil(total / 4));
      const nextProgress = Math.min(total, current + step);
      if (nextProgress >= total) {
        onUpdateJob(activePrinting.id, { status: 'completed', progressPages: total });
      } else {
        onUpdateJob(activePrinting.id, { progressPages: nextProgress });
      }
    }, 1800);
    return () => clearTimeout(timer);
  }, [
    jobs,
    shop.printerStatus,
    shop.safeguards.autoPrintPaidJobs,
    isRealAgentConnected,
    browserAutoPrintOn,
    onUpdateJob,
  ]);

  const stats = useMemo(() => {
    const completed = jobs.filter((j) => j.status === 'completed');
    const active = jobs.filter((j) => j.status === 'queued' || j.status === 'printing');
    const revenue = jobs
      .filter((j) => j.status !== 'cancelled' && j.status !== 'pending_payment')
      .reduce((acc, j) => acc + j.totalAmount, 0);
    const pages = jobs
      .filter((j) => j.status !== 'cancelled')
      .reduce((acc, j) => acc + j.effectivePages * j.copies, 0);

    return {
      revenue,
      pages,
      activeCount: active.length,
      completedCount: completed.length,
    };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (filter !== 'all' && job.status !== filter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          job.token.toLowerCase().includes(q) ||
          job.customerName.toLowerCase().includes(q) ||
          job.fileName.toLowerCase().includes(q) ||
          job.assignedPrinter.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [jobs, filter, search]);

  const handleDirectBrowserPrint = (job: PrintJob) => {
    const safeUrl =
      job.previewDataUrl &&
      (job.previewDataUrl.startsWith('data:image/') ||
        job.previewDataUrl.startsWith('data:application/pdf'))
        ? job.previewDataUrl
        : null;

    if (safeUrl) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.title = job.token;
        doc.body.style.margin = '0';
        if (safeUrl.startsWith('data:image/')) {
          const img = doc.createElement('img');
          img.src = safeUrl;
          img.style.maxWidth = '100%';
          img.style.height = 'auto';
          img.style.display = 'block';
          img.style.margin = '0 auto';
          doc.body.appendChild(img);
        } else {
          const embed = doc.createElement('embed');
          embed.src = safeUrl;
          embed.type = 'application/pdf';
          embed.style.width = '100%';
          embed.style.height = '100vh';
          doc.body.appendChild(embed);
        }
        window.setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch {
            // Ignore sandbox print blocks
          }
          window.setTimeout(() => iframe.remove(), 2000);
        }, 400);
      } else {
        iframe.remove();
      }
    } else {
      setPrintNotice(
        `No inline preview attached for #${job.token} (${job.fileDeleted ? 'auto-deleted' : job.fileName.toLowerCase().endsWith('.doc') || job.fileName.toLowerCase().endsWith('.docx') ? 'DOCX requires desktop agent' : 'file over preview limit'}). Spooling status started.`
      );
      window.setTimeout(() => setPrintNotice(null), 5000);
    }
    onUpdateJob(job.id, { status: 'printing', progressPages: 0 });
  };

  return (
    <div className="space-y-6">
      {printNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-sky-900">
          <span>{printNotice}</span>
          <button
            type="button"
            onClick={() => setPrintNotice(null)}
            className="text-sky-700 hover:text-sky-950 font-bold"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Top Action Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Live Print Queue
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Incoming QR orders route automatically to your linked printers and clear after print.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2">
            <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              Auto-Print Paid Jobs
            </span>
            <ToggleSwitch
              accent="brand"
              checked={shop.safeguards.autoPrintPaidJobs}
              onChange={(val) =>
                onUpdateShop({ safeguards: { ...shop.safeguards, autoPrintPaidJobs: val } })
              }
              label="Toggle auto-print for paid jobs"
            />
          </div>

          <button
            type="button"
            onClick={onOpenStandee}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            QR Poster
          </button>

          <button
            type="button"
            onClick={onOpenKiosk}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Open Kiosk</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Offline / Error Alert Strip */}
      {shop.printerStatus !== 'online' && (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                Printer agent is currently{' '}
                {shop.printerStatus === 'offline'
                  ? 'offline'
                  : shop.printerStatus === 'paper_jam'
                  ? 'reporting a paper jam'
                  : 'out of paper'}
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                {shop.safeguards.pausePaymentsOnError
                  ? 'Customer UPI checkouts are automatically paused until you restore the printer online.'
                  : 'Auto-pause safeguard is OFF — customers can still queue jobs while offline.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onUpdateShop({ printerStatus: 'online' })}
            className="rounded-lg bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-800 transition-colors whitespace-nowrap shrink-0"
          >
            Set Online
          </button>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Queue Revenue</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {formatCurrency(stats.revenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {jobs.filter((j) => j.status !== 'cancelled').length} paid orders today
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Pages Processed</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#111827] tabular-nums">
            {stats.pages}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across B&amp;W, duplex &amp; color</p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active In Queue</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#e11d5a] tabular-nums">
            {stats.activeCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {shop.safeguards.autoPrintPaidJobs ? 'Auto-printing enabled' : 'Manual approval mode'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Completed Prints</p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {stats.completedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {shop.safeguards.autoDeleteAfterPrint ? 'Files auto-deleted' : 'Files retained'}
          </p>
        </div>
      </div>

      {/* Main Queue Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {(['all', 'pending_payment', 'printing', 'queued', 'completed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-slate-600 hover:text-[#111827]'
                }`}
              >
                {tab === 'all'
                  ? `All (${jobs.length})`
                  : tab === 'pending_payment'
                  ? `Cash Due (${jobs.filter((j) => j.status === 'pending_payment').length})`
                  : tab === 'printing'
                  ? `Printing (${jobs.filter((j) => j.status === 'printing').length})`
                  : tab === 'queued'
                  ? `Queued (${jobs.filter((j) => j.status === 'queued').length})`
                  : `Done (${jobs.filter((j) => j.status === 'completed').length})`}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search token, file, or customer..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#e11d5a] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Printer className="h-9 w-9 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-800">No print jobs match</p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Scan the counter QR poster or open the customer kiosk to send a live test print straight to this queue.
            </p>
            <button
              type="button"
              onClick={onOpenKiosk}
              className="mt-4 rounded-xl bg-[#e11d5a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c8154e] transition-colors"
            >
              Send Test Print via Kiosk
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Token &amp; Customer</th>
                  <th className="px-4 py-3">Document &amp; Specs</th>
                  <th className="px-4 py-3">Routed Printer</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredJobs.map((job) => {
                  const totalUnits = Math.max(1, job.effectivePages * job.copies);
                  const pct = Math.min(100, Math.round((job.progressPages / totalUnits) * 100));
                  const statusMeta = STATUS_LABELS[job.status] || STATUS_LABELS.queued;

                  return (
                    <tr key={job.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-mono text-xs font-bold text-[#111827] tabular-nums">
                          #{job.token}
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-slate-800">
                          {job.customerName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {formatRelativeTime(job.createdAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <button
                          type="button"
                          onClick={() => setPreviewJob(job)}
                          className="group flex items-center gap-2 text-left"
                        >
                          {job.category === 'passport' || job.category === 'photo' ? (
                            <ImageIcon className="h-4 w-4 shrink-0 text-[#e11d5a]" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0 text-slate-500" />
                          )}
                          <span className="max-w-[240px] truncate text-xs font-semibold text-slate-900 group-hover:text-[#e11d5a] transition-colors">
                            {job.fileName}
                          </span>
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-500 tabular-nums">
                          <span>{job.paperSize}</span>
                          <span>·</span>
                          <span>{job.colorMode === 'color' ? 'Color' : 'B&W'}</span>
                          <span>·</span>
                          <span>{job.printSide === 'duplex' ? 'Duplex' : 'Simplex'}</span>
                          <span>·</span>
                          <span>
                            {job.category === 'passport'
                              ? `${job.passportCount || 8} photos`
                              : `${job.effectivePages} pg × ${job.copies}`}
                          </span>
                          {job.fileDeleted && (
                            <>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5 text-emerald-700">
                                <ShieldCheck className="h-3 w-3" /> Auto-deleted
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <Layers className="h-3.5 w-3.5 text-slate-400" />
                          <span className="truncate max-w-[160px]">{job.assignedPrinter}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {job.paymentMethod}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className={`flex items-center gap-1.5 text-xs font-semibold ${statusMeta.className}`}>
                          {job.status === 'completed' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : job.status === 'printing' ? (
                            <Printer className="h-3.5 w-3.5" />
                          ) : job.status === 'error' ? (
                            <AlertTriangle className="h-3.5 w-3.5" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {job.status === 'pending_payment' ? 'Cash Due' : statusMeta.text}
                          </span>
                        </div>
                        {job.lastError && (
                          <p className="mt-1 max-w-[160px] text-[10px] font-medium text-red-700 leading-snug">
                            {job.lastError}
                          </p>
                        )}
                        {(job.status === 'printing' || job.status === 'completed') && (
                          <div className="mt-1.5 w-28">
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className={`h-full transition-all duration-300 ${
                                  job.status === 'completed' ? 'bg-emerald-500' : 'bg-[#e11d5a]'
                                }`}
                                style={{ width: `${job.status === 'completed' ? 100 : pct}%` }}
                              />
                            </div>
                            <p className="mt-1 font-mono text-[10px] text-slate-500 tabular-nums">
                              {job.progressPages}/{totalUnits} pg
                            </p>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="font-mono text-xs font-bold text-[#111827] tabular-nums">
                          {formatCurrency(job.totalAmount)}
                        </div>
                        {job.bulkDiscountSaved > 0 && (
                          <div className="mt-0.5 text-[10px] font-medium text-emerald-700 tabular-nums">
                            Saved {formatCurrency(job.bulkDiscountSaved)}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center gap-1">
                          {job.status === 'pending_payment' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateJob(job.id, {
                                  status:
                                    isRealAgentConnected || browserAutoPrintOn
                                      ? 'queued'
                                      : 'printing',
                                  paymentRef: 'CASH-COLLECTED',
                                })
                              }
                              title="Confirm cash received and start printing"
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
                            >
                              <Play className="h-3 w-3" /> Cash Paid &amp; Print
                            </button>
                          )}
                          {job.status === 'queued' && (
                            <button
                              type="button"
                              onClick={() => handleDirectBrowserPrint(job)}
                              title="Print Now"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#111827] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 transition-colors"
                            >
                              <Play className="h-3 w-3" /> Print
                            </button>
                          )}
                          {job.status === 'error' && (
                            <button
                              type="button"
                              onClick={() => onUpdateJob(job.id, { status: 'queued' })}
                              title="Retry Print"
                              className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 transition-colors"
                            >
                              Retry
                            </button>
                          )}
                          {job.status === 'printing' && (
                            <button
                              type="button"
                              onClick={() => onUpdateJob(job.id, { status: 'completed' })}
                              title="Mark Completed"
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 transition-colors"
                            >
                              Done
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteJob(job.id)}
                            title="Delete job"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 7-Day Revenue & Volume Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        {(() => {
          const chartData = WEEKLY_METRICS.map((item, idx) =>
            idx === WEEKLY_METRICS.length - 1
              ? {
                  ...item,
                  day: 'Today',
                  revenue: stats.revenue,
                  pages: stats.pages,
                }
              : item
          );
          const totalRev = chartData.reduce((s, d) => s + d.revenue, 0);
          const totalPgs = chartData.reduce((s, d) => s + d.pages, 0);
          return (
            <>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">Weekly Print Revenue (₹)</h2>
                  <p className="text-xs text-slate-500">
                    Combined earnings from B&amp;W, duplex, color, and passport photo orders
                  </p>
                </div>
                <span className="font-mono text-xs font-semibold text-slate-600 tabular-nums">
                  Total ₹{totalRev.toLocaleString('en-IN')} · {totalPgs.toLocaleString('en-IN')} pages
                </span>
              </div>

              <div className="mt-5 h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid #e2e8f0',
                  fontSize: 12,
                  boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                }}
                formatter={(value) => [`₹${value}`, 'Revenue']}
              />
                  <Bar dataKey="revenue" fill="#e11d5a" radius={[8, 8, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            </>
          );
        })()}
      </div>

      {/* Job Details / Preview Modal */}
      {previewJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setPreviewJob(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="font-mono text-xs font-bold text-[#e11d5a]">#{previewJob.token}</p>
                <h3 className="text-sm font-bold text-[#111827] truncate max-w-[360px]">
                  {previewJob.fileName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewJob(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              {previewJob.previewDataUrl && previewJob.fileType.startsWith('image/') ? (
                <div className="flex max-h-64 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <img
                    src={previewJob.previewDataUrl}
                    alt={previewJob.fileName}
                    className="max-h-60 rounded-lg object-contain"
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center">
                  <FileText className="h-8 w-8 text-slate-400" />
                  <p className="mt-2 font-medium text-slate-700">
                    {previewJob.fileDeleted
                      ? 'File auto-deleted after printing for privacy.'
                      : 'Document ready for direct printer spooling.'}
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    {formatFileSize(previewJob.fileSizeBytes)} · {previewJob.totalPagesInFile} page(s)
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-slate-700">
                <div>
                  <span className="text-slate-400">Customer</span>
                  <p className="mt-0.5 font-semibold text-slate-900">{previewJob.customerName}</p>
                </div>
                <div>
                  <span className="text-slate-400">Payment Ref</span>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900">
                    {previewJob.paymentRef}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Configuration</span>
                  <p className="mt-0.5 font-semibold text-slate-900">
                    {previewJob.paperSize} · {previewJob.orientation} ·{' '}
                    {previewJob.colorMode === 'color' ? 'Color' : 'B&W'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Assigned Printer</span>
                  <p className="mt-0.5 font-semibold text-slate-900">{previewJob.assignedPrinter}</p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                {previewJob.status !== 'completed' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleDirectBrowserPrint(previewJob);
                      setPreviewJob(null);
                    }}
                    className="rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Print Directly
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewJob(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
