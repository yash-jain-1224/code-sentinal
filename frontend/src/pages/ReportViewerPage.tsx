/**
 * Report Viewer Page — Clean enterprise report viewer
 * with analytics charts, code relationship visualization,
 * tabbed sections, and PDF / DOCX download.
 */
import { useEffect, useState, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useReportsStore } from '@/store';
import { api } from '@/services/api';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import AvatarPanel from '@/components/AvatarPanel';
import AvatarFab from '@/components/AvatarFab';
import { useReportWebSocket } from '@/hooks/useReportWebSocket';
import { ConfirmDialog, IllustrationEmpty, IllustrationError, IllustrationSuccess, IllustrationNoData, IllustrationSecurity } from '@/components/ui';
import {
  ArrowLeftIcon,
  DocumentArrowDownIcon,
  DocumentTextIcon,
  ShieldCheckIcon,
  CodeBracketIcon,
  CloudIcon,
  LightBulbIcon,
  ChartBarIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  InformationCircleIcon,
  ClockIcon,
  StarIcon,
  PrinterIcon,
  FolderIcon,
  FolderOpenIcon,
  CpuChipIcon,
  ChevronDownIcon,
  ChevronRightIcon as ChevronRightSmIcon,
  BookOpenIcon,
  SparklesIcon,
  CubeTransparentIcon,
  FireIcon,
  BoltIcon,
  EyeIcon,
  MagnifyingGlassIcon,
  ChevronUpDownIcon,
  ServerStackIcon,
} from '@heroicons/react/24/outline';
import {
  ScoreRadarChart,
  SecurityDistributionChart,
  TechStackTreemap,
  CodeQualityBreakdownChart,
  RecommendationsPriorityChart,
  ComplexityHeatmap,
  PerformanceMetricsChart,
} from '@/components/charts/AnalyticsCharts';
import type {
  Report,
  Vulnerability,
  CodeSmell,
  Recommendation,
} from '@/types';

// Lazy-load heavy 3D component
const CodeRelationshipGraph = lazy(
  () => import('@/components/charts/CodeRelationshipGraph')
);

// Lazy-load architecture diagram
const ArchitectureDiagram = lazy(
  () => import('@/components/charts/ArchitectureDiagram')
);

// ─── Helpers ──────────────────────────────────────────────

function formatDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString();
}

const severityColor: Record<string, string> = {
  critical: 'bg-red-50 text-red-700 border-red-100 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800/50',
  high: 'bg-orange-50 text-orange-700 border-orange-100 dark:bg-orange-900/30 dark:text-orange-400 dark:border-orange-800/50',
  medium: 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800/50',
  low: 'bg-emerald-50 text-emerald-700 border-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800/50',
};

const priorityColor: Record<string, string> = {
  high: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  medium: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  low: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
};

function scoreColor(v: number | null | undefined): string {
  const s = v ?? 0;
  if (s >= 70) return 'text-emerald-600 dark:text-emerald-400';
  if (s >= 40) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

function barColor(v: number | null | undefined): string {
  const s = v ?? 0;
  if (s >= 70) return 'bg-emerald-500';
  if (s >= 40) return 'bg-amber-500';
  return 'bg-red-500';
}

// Icon background uses neutral dark
function bgForScore(_v: number | null | undefined): string {
  return 'bg-neutral-900 dark:bg-neutral-100';
}

// ─── Tab definitions ──────────────────────────────────────

type TabId =
  | 'overview'
  | 'analytics'
  | 'visualization'
  | 'architecture'
  | 'preview'
  | 'structure'
  | 'techstack'
  | 'security'
  | 'quality'
  | 'performance'
  | 'cloud'
  | 'recommendations';

interface Tab {
  id: TabId;
  label: string;
  icon: React.ElementType;
}

const TABS: Tab[] = [
  { id: 'overview', label: 'Overview', icon: ChartBarIcon },
  { id: 'analytics', label: 'Insights & Analytics', icon: SparklesIcon },
  { id: 'visualization', label: 'Visualization', icon: CubeTransparentIcon },
  { id: 'architecture', label: 'Architecture', icon: ServerStackIcon },
  { id: 'preview', label: 'Report Preview', icon: BookOpenIcon },
  { id: 'structure', label: 'Structure', icon: FolderIcon },
  { id: 'techstack', label: 'Tech Stack', icon: CpuChipIcon },
  { id: 'security', label: 'Security', icon: ShieldCheckIcon },
  { id: 'quality', label: 'Code Quality', icon: CodeBracketIcon },
  { id: 'performance', label: 'Performance', icon: BoltIcon },
  { id: 'cloud', label: 'Cloud Readiness', icon: CloudIcon },
  { id: 'recommendations', label: 'Recommendations', icon: LightBulbIcon },
];

// ─── Animated Score Card ──────────────────────────────────

function ScoreCard({
  value,
  label,
  icon: Icon,
  delay = 0,
}: {
  value: number | null;
  label: string;
  icon: React.ElementType;
  delay?: number;
}) {
  const score = value ?? 0;
  const bg = bgForScore(value);       // primary blue icon bg
  const bar = barColor(value);        // score-based progress bar
  const IconComp = Icon as React.FC<React.SVGProps<SVGSVGElement>>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, delay }}
      className="card p-4 hover:shadow-sm transition-all duration-200"
    >
      <div className="flex items-center justify-between mb-2.5">
        <div className={`p-1.5 rounded-lg ${bg}`}>
          <IconComp className="w-4 h-4 text-white dark:text-neutral-900" />
        </div>
        <span className="text-xxs font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
          {label}
        </span>
      </div>

      <div className="flex items-end gap-1 mb-2.5">
        <motion.span
          className={`text-2xl font-bold ${scoreColor(value)}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: delay + 0.2 }}
        >
          {value !== null && value !== undefined ? Math.round(value) : '—'}
        </motion.span>
        <span className="text-xs font-medium text-neutral-400 dark:text-neutral-500 mb-0.5">/100</span>
      </div>

      {/* Animated progress bar */}
      <div className="h-1 bg-neutral-100 dark:bg-dark-tertiary rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${bar}`}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(score, 100)}%` }}
          transition={{ duration: 1, delay: delay + 0.3, ease: 'easeOut' }}
        />
      </div>
    </motion.div>
  );
}

// ─── Score Ring (for detail tabs) ─────────────────────────

function ScoreRing({
  value,
  label,
  size = 120,
}: {
  value: number | null;
  label: string;
  size?: number;
}) {
  const score = value ?? 0;
  const radius = (size - 12) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  // Use neutral for ring stroke — consistent with minimalist app theme
  const stroke = 'stroke-neutral-900 dark:stroke-neutral-100';

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className="stroke-neutral-100 dark:stroke-dark-tertiary"
            strokeWidth="10"
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            className={stroke}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-black text-neutral-900 dark:text-neutral-100">
            {value !== null && value !== undefined ? Math.round(value) : '—'}
          </span>
          <span className="text-xxs text-neutral-400 dark:text-neutral-500 font-medium">/100</span>
        </div>
      </div>
      <span className="text-xxs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">{label}</span>
    </div>
  );
}

// ─── Preview Modal ─────────────────────────────────────────

function PreviewModal({
  reportId,
  format,
  onClose,
}: {
  reportId: string;
  format: 'pdf' | 'docx';
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [docxHtml, setDocxHtml] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    const load = async () => {
      try {
        const blob = await api.downloadReportBlob(reportId, format);
        if (format === 'pdf') {
          objectUrl = URL.createObjectURL(blob);
          setPdfUrl(objectUrl);
        } else {
          // Convert DOCX → HTML using mammoth
          const mammoth = await import('mammoth');
          const arrayBuffer = await blob.arrayBuffer();
          const result = await mammoth.convertToHtml({ arrayBuffer });
          setDocxHtml(result.value);
        }
      } catch (e: any) {
        setError(e?.message ?? 'Failed to load preview');
      } finally {
        setLoading(false);
      }
    };
    load();
    return () => { if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [reportId, format]);

  const handleDownload = async () => {
    try {
      const blob = await api.downloadReportBlob(reportId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `report-${reportId}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`${format.toUpperCase()} downloaded`);
    } catch {
      toast.error(`Download failed`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-900/80 backdrop-blur-sm" onClick={onClose}>
      {/* Toolbar */}
      <div
        className="flex items-center justify-between px-5 py-2.5 bg-white dark:bg-dark-card border-b border-neutral-200 dark:border-dark-border shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <span className="text-lg">{format === 'pdf' ? '📄' : '📝'}</span>
          <div>
            <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">
              {format === 'pdf' ? 'PDF Preview' : 'Word Document Preview'}
            </p>
            <p className="text-xs text-neutral-400 dark:text-neutral-500">report-{reportId.slice(0, 8)}…{format}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleDownload}
            className="btn-primary flex items-center gap-1.5 text-xs py-1.5 px-3"
          >
            <DocumentArrowDownIcon className="w-4 h-4" />
            Download
          </button>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:bg-neutral-100 dark:hover:bg-dark-hover transition-colors"
            title="Close preview"
          >
            <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {loading && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white">
            <svg className="animate-spin w-8 h-8 text-blue-400" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-sm text-neutral-300 dark:text-neutral-600">Loading {format.toUpperCase()} preview…</p>
          </div>
        )}
        {error && !loading && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white">
            <p className="text-red-400 font-semibold">Preview failed</p>
            <p className="text-sm text-neutral-400 dark:text-neutral-500">{error}</p>
          </div>
        )}
        {!loading && !error && format === 'pdf' && pdfUrl && (
          <iframe
            src={pdfUrl}
            className="w-full h-full border-0"
            title="PDF Preview"
          />
        )}
        {!loading && !error && format === 'docx' && docxHtml && (
          <div className="h-full overflow-y-auto bg-white">
            <div
              className="max-w-4xl mx-auto px-10 py-10 prose prose-slate prose-sm"
              dangerouslySetInnerHTML={{ __html: docxHtml }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Download + Preview Dropdown ──────────────────────────

function DownloadDropdown({ reportId }: { reportId: string }) {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [preview, setPreview] = useState<'pdf' | 'docx' | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleDownload = async (format: string, ext: string) => {
    setDownloading(format);
    try {
      const blob = await api.downloadReportBlob(reportId, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `report-${reportId}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`${format.toUpperCase()} downloaded successfully`);
    } catch (e: any) {
      toast.error(`Failed to download ${format.toUpperCase()}: ${e?.message ?? 'Unknown error'}`);
    } finally {
      setDownloading(null);
      setOpen(false);
    }
  };

  const formats: { format: 'pdf' | 'docx'; ext: string; label: string; icon: string; desc: string }[] = [
    { format: 'pdf',  ext: 'pdf',  label: 'PDF Document',   icon: '📄', desc: 'Best for sharing & printing' },
    { format: 'docx', ext: 'docx', label: 'Word Document',  icon: '📝', desc: 'Editable document format' },
  ];

  return (
    <>
      {preview && (
        <PreviewModal
          reportId={reportId}
          format={preview}
          onClose={() => setPreview(null)}
        />
      )}
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen(!open)}
          className="btn-primary flex items-center gap-2 text-sm"
        >
          <DocumentArrowDownIcon className="w-4 h-4" />
          Export
          <ChevronDownIcon className={`w-4 h-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute right-0 mt-2 w-72 bg-white dark:bg-dark-card rounded-xl shadow-lg border border-neutral-100 dark:border-dark-border z-50 overflow-hidden"
            >
              <div className="px-3 pt-3 pb-1">
                <p className="text-xxs font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider px-1 mb-2">Export Format</p>
                {formats.map((f) => (
                  <div
                    key={f.format}
                    className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-neutral-50 dark:hover:bg-dark-hover transition-colors group"
                  >
                    <span className="text-xl shrink-0">{f.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{f.label}</div>
                      <div className="text-xxs text-neutral-400 dark:text-neutral-500">{f.desc}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {/* Preview button */}
                      <button
                        onClick={() => { setPreview(f.format); setOpen(false); }}
                        className="px-2 py-1 rounded-md text-xxs font-medium text-neutral-500 border border-neutral-200 dark:border-dark-border dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-dark-hover hover:text-neutral-800 dark:hover:text-neutral-200 transition-colors"
                        title={`Preview ${f.format.toUpperCase()}`}
                      >
                        Preview
                      </button>
                      {/* Download button */}
                      <button
                        onClick={() => handleDownload(f.format, f.ext)}
                        disabled={downloading !== null}
                        className="px-2 py-1 rounded-md text-xxs font-medium text-white bg-neutral-900 dark:bg-neutral-100 dark:text-neutral-900 hover:bg-black dark:hover:bg-white transition-colors disabled:opacity-50"
                        title={`Download ${f.format.toUpperCase()}`}
                      >
                        {downloading === f.format ? (
                          <svg className="animate-spin w-3 h-3" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                        ) : '↓'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-4 py-2 border-t border-neutral-100 dark:border-dark-border mt-1">
                <p className="text-xxs text-neutral-400 dark:text-neutral-500">Preview opens the document inline before downloading.</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

// ─── Main Component ───────────────────────────────────────

export default function ReportViewerPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentReport, reportContent, isLoading, fetchReport, fetchReportContent } =
    useReportsStore();
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [showPrintConfirm, setShowPrintConfirm] = useState(false);
  const [isAvatarOpen, setIsAvatarOpen] = useState(false);
  const [avatarHasUpdates, setAvatarHasUpdates] = useState(false);

  // Real-time report update notifications via WebSocket
  useReportWebSocket({
    reportId: id,
    onUpdate: (event) => {
      setAvatarHasUpdates(true);
      if (id) {
        fetchReport(id).catch(() => {});
        fetchReportContent(id).catch(() => {});
      }
      toast.success(
        `Report updated: ${event.sections_updated.join(', ')}`,
        { duration: 3000, icon: '🔄' }
      );
      setTimeout(() => setAvatarHasUpdates(false), 5000);
    },
  });

  useEffect(() => {
    if (id) {
      fetchReport(id).catch(() => toast.error('Failed to load report'));
      fetchReportContent(id).catch(() => {});
    }
  }, [id]);

  const report = currentReport;

  // Extract scores for reuse
  const scores = useMemo(() => {
    if (!report) return { quality: null, security: null, cloud: null, performance: null };
    const cr = report.cloud_readiness as Record<string, any> | null;
    const crInner = cr?.cloud_readiness ?? cr;
    const pa = report.performance_analysis as Record<string, any> | null;
    const perfInner = pa?.performance ?? pa;
    return {
      quality: report.code_quality?.score ?? null,
      security: report.security_findings?.score ?? null,
      cloud: (crInner?.score ?? cr?.score ?? null) as number | null,
      performance: (perfInner?.score ?? pa?.score ?? null) as number | null,
    };
  }, [report]);

  const availableTabs = useMemo(() => {
    if (!report) return TABS;
    return TABS.filter((t) => {
      if (t.id === 'preview' && !reportContent) return false;
      if (t.id === 'structure' && !report.folder_structure) return false;
      if (t.id === 'techstack' && !report.tech_stack) return false;
      if (t.id === 'security' && !report.security_findings) return false;
      if (t.id === 'quality' && !report.code_quality) return false;
      if (t.id === 'performance' && !report.performance_analysis) return false;
      if (t.id === 'cloud' && !report.cloud_readiness) return false;
      if (t.id === 'recommendations' && (!report.recommendations || report.recommendations.length === 0)) return false;
      return true;
    });
  }, [report, reportContent]);

  const handlePrintPdf = useCallback(() => {
    if (!reportContent) {
      toast.error('Report content not loaded yet');
      return;
    }
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Pop-up blocked. Please allow pop-ups for this site.');
      return;
    }
    printWindow.document.write(reportContent);
    printWindow.document.close();
    printWindow.onload = () => {
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 500);
    };
  }, [reportContent]);

  const handlePrintClick = useCallback(() => {
    if (!reportContent) {
      toast.error('Report content not loaded yet');
      return;
    }
    setShowPrintConfirm(true);
  }, [reportContent]);

  // Handle report updates from the AI avatar
  const handleReportUpdated = useCallback((sections: string[]) => {
    setAvatarHasUpdates(true);
    // Re-fetch the report to get updated data
    if (id) {
      fetchReport(id).catch(() => {});
      fetchReportContent(id).catch(() => {});
    }
    // Clear update indicator after a few seconds
    setTimeout(() => setAvatarHasUpdates(false), 5000);
  }, [id, fetchReport, fetchReportContent]);

  // ─── Loading State ──────────────────────────────────────

  if (isLoading || !report) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="flex items-center gap-4">
          <div className="h-9 w-9 skeleton rounded-lg" />
          <div>
            <div className="h-6 skeleton rounded-lg w-72 mb-2" />
            <div className="h-3.5 skeleton rounded w-40" />
          </div>
        </div>
        <div className="grid grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card overflow-hidden">
              <div className="p-4">
                <div className="h-4 skeleton rounded w-16 mb-3" />
                <div className="h-8 skeleton rounded w-20 mb-2.5" />
                <div className="h-1 skeleton rounded-full" />
              </div>
            </div>
          ))}
        </div>
        <div className="h-10 skeleton rounded-lg" />
        <div className="h-80 skeleton rounded-xl" />
      </div>
    );
  }

  // ─── Main Render ────────────────────────────────────────

  return (
    <div className="space-y-4 pb-12 min-w-0">
      {/* Print confirmation modal */}
      <ConfirmDialog
        open={showPrintConfirm}
        title="Print Report?"
        message="This will open the report in a new tab and launch the browser print dialog. Make sure pop-ups are allowed for this site."
        confirmLabel="Open & Print"
        cancelLabel="Cancel"
        variant="primary"
        onConfirm={() => { setShowPrintConfirm(false); handlePrintPdf(); }}
        onCancel={() => setShowPrintConfirm(false)}
      />

      {/* ── Page Header ── */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between gap-4 flex-wrap"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <button
            onClick={() => navigate(-1)}
            className="p-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 dark:bg-dark-tertiary dark:hover:bg-dark-hover text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200 transition-all duration-150 flex-shrink-0 mt-0.5"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 truncate">
              {report.title}
            </h1>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className="badge badge-info flex items-center gap-1">
                <FireIcon className="w-3 h-3" />
                {report.report_type === 'analysis' ? 'Enterprise Assessment' : 'Modernization Report'}
              </span>
              <span className="text-xxs text-neutral-400 dark:text-neutral-500 flex items-center gap-1">
                <ClockIcon className="w-3 h-3" />
                {formatDate(report.created_at)}
              </span>
              <span className="text-xxs text-neutral-400 dark:text-neutral-500 bg-neutral-50 dark:bg-dark-tertiary px-1.5 py-0.5 rounded font-mono">
                v{report.version}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={handlePrintClick}
            className="btn-secondary flex items-center gap-1.5 text-sm py-2 px-3"
          >
            <PrinterIcon className="w-4 h-4" />
            Print
          </button>
          <DownloadDropdown reportId={report.id} />
          <Link
            to={`/modernize/${report.project_id}`}
            className="btn-primary flex items-center gap-1.5 text-sm py-2 px-3"
          >
            <StarIcon className="w-4 h-4" />
            Modernize
          </Link>
        </div>
      </motion.div>

      {/* ── Score Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <ScoreCard value={scores.quality} label="Code Quality" icon={CodeBracketIcon} delay={0} />
        <ScoreCard value={scores.security} label="Security" icon={ShieldCheckIcon} delay={0.1} />
        <ScoreCard value={scores.cloud} label="Cloud Ready" icon={CloudIcon} delay={0.2} />
        <ScoreCard value={scores.performance} label="Performance" icon={BoltIcon} delay={0.3} />
      </div>

      {/* ── Tab Bar ── */}
      <div className="card overflow-hidden">
        <nav className="flex overflow-x-auto" style={{ scrollbarWidth: 'thin' }}>
          {availableTabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const TabIcon = tab.icon as React.FC<React.SVGProps<SVGSVGElement>>;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-1.5 px-3.5 py-3 text-xs font-medium whitespace-nowrap transition-all duration-150 border-b-2 ${
                  isActive
                    ? 'text-neutral-900 dark:text-neutral-100 border-neutral-900 dark:border-neutral-100 bg-neutral-50/50 dark:bg-dark-hover/50'
                    : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-600 dark:hover:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-dark-hover border-transparent'
                }`}
              >
                <TabIcon className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? 'text-neutral-900 dark:text-neutral-100' : ''}`} />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ── Tab Content ── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.25 }}
        >
          {activeTab === 'overview' && <OverviewTab report={report} />}
          {activeTab === 'analytics' && <AnalyticsTab report={report} />}
          {activeTab === 'visualization' && <VisualizationTab report={report} />}
          {activeTab === 'architecture' && <ArchitectureTab report={report} />}
          {activeTab === 'preview' && <PreviewTab content={reportContent} onPrint={handlePrintClick} />}
          {activeTab === 'structure' && <StructureTab report={report} reportId={report.id} />}
          {activeTab === 'techstack' && <TechStackTab report={report} />}
          {activeTab === 'security' && <SecurityTab report={report} />}
          {activeTab === 'quality' && <QualityTab report={report} />}
          {activeTab === 'performance' && <PerformanceTab report={report} />}
          {activeTab === 'cloud' && <CloudTab report={report} />}
          {activeTab === 'recommendations' && <RecommendationsTab report={report} />}
        </motion.div>
      </AnimatePresence>

      {/* AI Avatar Assistant */}
      <AvatarFab onClick={() => setIsAvatarOpen(true)} hasUpdates={avatarHasUpdates} />
      <AvatarPanel
        isOpen={isAvatarOpen}
        onClose={() => setIsAvatarOpen(false)}
        reportId={report.id}
        onReportUpdated={handleReportUpdated}
      />
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Insights & Analytics
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function AnalyticsTab({ report }: { report: Report }) {
  return (
    <div className="space-y-6">
      {/* Section Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 mb-2"
      >
        <div className="p-2 rounded-lg bg-primary-50">
          <SparklesIcon className="w-5 h-5 text-primary-500" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">Insights & Analytics</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">Interactive visualizations of your codebase analysis</p>
        </div>
      </motion.div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Score Radar */}
        <ChartCard title="Overall Score Radar" subtitle="Multi-dimensional quality assessment" icon="📊" delay={0}>
          <ScoreRadarChart report={report} />
        </ChartCard>

        {/* Security Distribution */}
        <ChartCard title="Security Risk Distribution" subtitle="Vulnerability severity breakdown" icon="🛡️" delay={0.1}>
          <SecurityDistributionChart report={report} />
        </ChartCard>

        {/* Tech Stack Treemap */}
        <ChartCard title="Technology Stack" subtitle="Visual distribution of technologies used" icon="🧩" delay={0.2}>
          <TechStackTreemap report={report} />
        </ChartCard>

        {/* Code Quality Breakdown */}
        <ChartCard title="Code Quality Breakdown" subtitle="Quality metrics across dimensions" icon="📈" delay={0.3}>
          <CodeQualityBreakdownChart report={report} />
        </ChartCard>

        {/* Complexity Heatmap */}
        <ChartCard title="Complexity Analysis" subtitle="Code patterns and issue distribution" icon="🔥" delay={0.4}>
          <ComplexityHeatmap report={report} />
        </ChartCard>

        {/* Performance Metrics */}
        <ChartCard title="Performance Metrics" subtitle="Performance dimensions overview" icon="⚡" delay={0.5}>
          <PerformanceMetricsChart report={report} />
        </ChartCard>
      </div>

      {/* Full-width recommendations chart */}
      <ChartCard title="Recommendations Priority" subtitle="Distribution of action items by priority" icon="💡" delay={0.6}>
        <RecommendationsPriorityChart report={report} />
      </ChartCard>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  icon,
  delay = 0,
  children,
}: {
  title: string;
  subtitle: string;
  icon: string;
  delay?: number;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
      className="card hover:shadow-sm transition-shadow duration-200"
    >
      <div className="px-5 pt-4 pb-1.5">
        <div className="flex items-center gap-2.5">
          <span className="text-lg">{icon}</span>
          <div>
            <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{title}</h3>
            <p className="text-xxs text-neutral-400 dark:text-neutral-500">{subtitle}</p>
          </div>
        </div>
      </div>
      <div className="px-4 pb-3.5">
        {children}
      </div>
    </motion.div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: 3D Visualization
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function VisualizationTab({ report }: { report: Report }) {
  return (
    <div className="space-y-6">
      {/* Section Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center gap-3 mb-2"
      >
        <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20">
          <CubeTransparentIcon className="w-5 h-5 text-blue-500" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">Code Relationship Visualization</h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
            Interactive force-directed graph showing files, modules, and their relationships
          </p>
        </div>
      </motion.div>

      <Suspense
        fallback={
          <div className="card flex items-center justify-center" style={{ height: 560 }}>
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-900/20 mb-4">
                <CubeTransparentIcon className="w-6 h-6 text-blue-500 animate-pulse" />
              </div>
              <p className="text-neutral-600 dark:text-neutral-400 text-sm font-medium">Loading Visualization...</p>
              <p className="text-neutral-400 dark:text-neutral-500 text-xs mt-1">Preparing force-directed graph engine</p>
            </div>
          </div>
        }
      >
        <CodeRelationshipGraph report={report} />
      </Suspense>
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Architecture Diagrams
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function ArchitectureTab({ report }: { report: Report }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-5">
          {/* Header skeleton */}
          <div className="animate-pulse space-y-2">
            <div className="h-7 bg-neutral-200 dark:bg-dark-border rounded-lg w-72" />
            <div className="h-4 bg-neutral-200 dark:bg-dark-border rounded w-96" />
          </div>
          {/* Detection badge skeleton */}
          <div className="card px-4 py-3 animate-pulse">
            <div className="flex gap-2">
              {[80, 60, 90, 70, 55, 75].map(w => (
                <div key={w} className="h-5 bg-neutral-200 dark:bg-dark-border rounded-full" style={{ width: w }} />
              ))}
            </div>
          </div>
          {/* View tabs skeleton */}
          <div className="flex gap-2 animate-pulse">
            {[180, 200, 170].map(w => (
              <div key={w} className="h-10 bg-neutral-200 dark:bg-dark-border rounded-xl" style={{ width: w }} />
            ))}
          </div>
          {/* Stats row skeleton */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-pulse">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-16 bg-neutral-200 dark:bg-dark-border rounded-xl" />
            ))}
          </div>
          {/* Canvas skeleton */}
          <div
            className="card flex flex-col items-center justify-center gap-4 animate-pulse"
            style={{ height: 550 }}
          >
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-900/20">
              <ServerStackIcon className="w-7 h-7 text-indigo-400 animate-pulse" />
            </div>
            <div className="text-center">
              <p className="text-neutral-600 dark:text-neutral-400 text-sm font-semibold">Building Architecture Diagrams…</p>
              <p className="text-neutral-400 dark:text-neutral-500 text-xs mt-1">Inferring components from your codebase analysis</p>
            </div>
            <div className="flex gap-1.5 mt-1">
              {[0, 0.15, 0.3].map(d => (
                <div
                  key={d}
                  className="w-2 h-2 rounded-full bg-indigo-300"
                  style={{ animation: `pulse 1.2s ${d}s ease-in-out infinite` }}
                />
              ))}
            </div>
          </div>
        </div>
      }
    >
      <ArchitectureDiagram report={report} />
    </Suspense>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Report Preview (Document-style)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function PreviewTab({ content, onPrint }: { content: string | null; onPrint: () => void }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  if (!content) return <EmptyState message="Report content is loading or not available." variant="nodata" />;

  const isHtml = content.trim().startsWith('<') || content.includes('<html');

  if (isHtml) {
    // Fix double-numbering in legacy stored reports:
    // Inject a CSS override that suppresses list-item counters on .toc,
    // then replace <ol class="toc"> with <ul class="toc"> for clean semantics.
    const tocOverrideCSS = `<style id="toc-fix">
ol.toc { list-style: none !important; padding-left: 0 !important; }
ol.toc li::marker { content: "" !important; }
</style>`;

    const patchedContent = content
      .replace(/<\/head>/i, `${tocOverrideCSS}</head>`)
      .replace(/<ol(\s[^>]*class="toc"[^>]*)>/g, '<ul$1>')
      .replace(/<\/ol>(\s*<\/div>\s*<\/div>)/g, '</ul>$1');

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <p className="text-sm text-neutral-500 dark:text-neutral-400 flex items-center gap-2">
            <BookOpenIcon className="w-4 h-4" />
            Full enterprise report — document-style viewer
          </p>
          <button onClick={onPrint} className="btn-secondary flex items-center gap-2 text-sm">
            <PrinterIcon className="w-4 h-4" />
            Print / Save as PDF
          </button>
        </div>
        <div className="flex justify-center">
          <div
            className="card"
            style={{ maxWidth: '920px', width: '100%' }}
          >
            <div className="bg-primary-600 h-1" />
            <iframe
              ref={iframeRef}
              srcDoc={patchedContent}
              className="w-full border-0"
              style={{ minHeight: '90vh' }}
              title="Enterprise Assessment Report"
              sandbox="allow-same-origin"
              onLoad={() => {
                try {
                  const doc = iframeRef.current?.contentDocument;
                  if (doc?.body) {
                    const h = Math.max(doc.body.scrollHeight, doc.documentElement?.scrollHeight ?? 0, 800);
                    if (iframeRef.current) iframeRef.current.style.height = `${h + 40}px`;
                  }
                } catch { /* sandbox */ }
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="card p-6">
      <div className="prose prose-sm max-w-none text-neutral-700 dark:text-neutral-300 whitespace-pre-wrap font-mono text-xs leading-relaxed">
        {content}
      </div>
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Overview
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function OverviewTab({ report }: { report: Report }) {
  const exec = report.executive_summary;

  return (
    <div className="space-y-6">
      {/* Score rings in a card */}
      <div className="card p-6">
        <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 mb-5 flex items-center gap-2">
          <ChartBarIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
          Analysis Scores
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            { label: 'Code Quality', value: report.code_quality?.score ?? null },
            { label: 'Security', value: report.security_findings?.score ?? null },
            {
              label: 'Cloud Readiness',
              value: (() => {
                const cr = report.cloud_readiness as Record<string, unknown> | null;
                if (!cr) return null;
                const inner = cr.cloud_readiness as Record<string, unknown> | undefined;
                return (inner?.score as number) ?? (cr.score as number) ?? null;
              })(),
            },
            {
              label: 'Performance',
              value: (() => {
                const pa = report.performance_analysis as Record<string, unknown> | null;
                if (!pa) return null;
                const inner = pa.performance as Record<string, unknown> | undefined;
                return (inner?.score as number) ?? (pa.score as number) ?? null;
              })(),
            },
          ].map((s) => (
            <ScoreRing key={s.label} value={s.value} label={s.label} size={130} />
          ))}
        </div>
      </div>

      {exec && (
        <div className="card p-5 md:p-6">
          <h3 className="text-base font-bold text-neutral-900 dark:text-neutral-100 mb-4 flex items-center gap-2">
            <DocumentTextIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
            Executive Summary
          </h3>
          <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed mb-5 text-sm">{exec.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-100 dark:border-blue-800/50">
              <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100 mb-2.5 flex items-center gap-1.5">
                <EyeIcon className="w-3.5 h-3.5 text-blue-500" />
                Key Findings
              </h4>
              <ul className="space-y-2">
                {(exec.key_findings ?? []).map((f: string, i: number) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                    <InformationCircleIcon className="w-3.5 h-3.5 text-blue-500 mt-0.5 flex-shrink-0" />
                    {f}
                  </li>
                ))}
                {(!exec.key_findings || exec.key_findings.length === 0) && (
                  <li className="text-xs text-neutral-400 italic">No key findings recorded.</li>
                )}
              </ul>
            </div>
            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4 border border-amber-100 dark:border-amber-800/50">
              <h4 className="text-xs font-bold text-neutral-900 dark:text-neutral-100 mb-2.5 flex items-center gap-1.5">
                <LightBulbIcon className="w-3.5 h-3.5 text-amber-500" />
                Top Recommendations
              </h4>
              <ul className="space-y-2">
                {(exec.top_recommendations ?? []).map((r: string, i: number) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-neutral-700 dark:text-neutral-300">
                    <LightBulbIcon className="w-3.5 h-3.5 text-amber-500 mt-0.5 flex-shrink-0" />
                    {r}
                  </li>
                ))}
                {(!exec.top_recommendations || exec.top_recommendations.length === 0) && (
                  <li className="text-xs text-neutral-400 italic">No recommendations recorded.</li>
                )}
              </ul>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-dark-tertiary rounded-lg px-2.5 py-1.5">
              <span className="text-xxs text-neutral-400">Overall Health:</span>
              <span className="text-xxs font-bold text-neutral-800 dark:text-neutral-200 bg-white dark:bg-dark-secondary rounded-md px-1.5 py-0.5 border border-neutral-200 dark:border-dark-border">{exec.overall_health}</span>
            </div>
            <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-dark-tertiary rounded-lg px-2.5 py-1.5">
              <span className="text-xxs text-neutral-400">Risk Level:</span>
              <span className={`text-xxs font-bold px-1.5 py-0.5 rounded-md ${exec.risk_level === 'high' ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400' : exec.risk_level === 'medium' ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'}`}>
                {exec.risk_level}
              </span>
            </div>

          </div>
        </div>
      )}

      {report.summary && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-3">Summary</h3>
          <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed whitespace-pre-line">{report.summary}</p>
        </div>
      )}
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Structure
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// ── File-type icon mapping ──────────────────────────────
const FILE_ICONS: Record<string, { icon: string; color: string }> = {
  // Web
  ts: { icon: 'TS', color: '#3178c6' },
  tsx: { icon: 'TSX', color: '#3178c6' },
  js: { icon: 'JS', color: '#f7df1e' },
  jsx: { icon: 'JSX', color: '#61dafb' },
  html: { icon: 'HTML', color: '#e34c26' },
  css: { icon: 'CSS', color: '#264de4' },
  scss: { icon: 'SCSS', color: '#cd6799' },
  less: { icon: 'LESS', color: '#1d365d' },
  vue: { icon: 'VUE', color: '#42b883' },
  svelte: { icon: 'SVE', color: '#ff3e00' },
  // Python
  py: { icon: 'PY', color: '#3572A5' },
  // Java / JVM
  java: { icon: 'JAVA', color: '#b07219' },
  kt: { icon: 'KT', color: '#A97BFF' },
  scala: { icon: 'SC', color: '#c22d40' },
  // C family
  c: { icon: 'C', color: '#555555' },
  cpp: { icon: 'C++', color: '#f34b7d' },
  cs: { icon: 'C#', color: '#178600' },
  h: { icon: 'H', color: '#555555' },
  // Go / Rust
  go: { icon: 'GO', color: '#00ADD8' },
  rs: { icon: 'RS', color: '#dea584' },
  // Config / data
  json: { icon: 'JSON', color: '#cbcb41' },
  yaml: { icon: 'YAML', color: '#cb171e' },
  yml: { icon: 'YAML', color: '#cb171e' },
  toml: { icon: 'TOML', color: '#9c4121' },
  xml: { icon: 'XML', color: '#0060ac' },
  env: { icon: 'ENV', color: '#ecd53f' },
  // Docs
  md: { icon: 'MD', color: '#519aba' },
  mdx: { icon: 'MDX', color: '#fcb32c' },
  txt: { icon: 'TXT', color: '#888' },
  pdf: { icon: 'PDF', color: '#e2574c' },
  // Shell
  sh: { icon: 'SH', color: '#89e051' },
  bash: { icon: 'SH', color: '#89e051' },
  zsh: { icon: 'ZSH', color: '#89e051' },
  // Build / infra
  dockerfile: { icon: 'DOC', color: '#0db7ed' },
  lock: { icon: 'LOCK', color: '#999' },
  // SQL
  sql: { icon: 'SQL', color: '#e38c00' },
  // Ruby / PHP
  rb: { icon: 'RB', color: '#701516' },
  php: { icon: 'PHP', color: '#4F5D95' },
  // Swift / Dart
  swift: { icon: 'SW', color: '#ffac45' },
  dart: { icon: 'DART', color: '#00b4ab' },
};

function getFileIcon(filename: string): { icon: string; color: string } {
  const lower = filename.toLowerCase();
  // Special full-name matches
  if (lower === 'dockerfile') return { icon: '🐳', color: '#0db7ed' };
  if (lower === '.env' || lower.startsWith('.env.')) return { icon: 'ENV', color: '#ecd53f' };
  if (lower === 'makefile') return { icon: 'MK', color: '#427819' };
  if (lower === 'readme.md') return { icon: 'MD', color: '#519aba' };
  const ext = lower.split('.').pop() ?? '';
  return FILE_ICONS[ext] ?? { icon: '📄', color: '#888' };
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ── Tree node type ──────────────────────────────────────
interface FsNode {
  name: string;
  type: 'directory' | 'file';
  size?: number;
  content?: string;
  children?: (FsNode | string)[];
}

// Count all files recursively
function countFiles(node: FsNode | string | unknown): number {
  if (typeof node === 'string') return 1;
  if (typeof node !== 'object' || node === null) return 0;
  const n = node as FsNode;
  if (n.type === 'file') return 1;
  return (n.children ?? []).reduce((acc, c) => acc + countFiles(c), 0);
}

function countDirs(node: FsNode | string | unknown): number {
  if (typeof node === 'string') return 0;
  if (typeof node !== 'object' || node === null) return 0;
  const n = node as FsNode;
  if (n.type === 'file') return 0;
  const childDirs = (n.children ?? []).reduce((acc, c) => acc + countDirs(c), 0);
  return 1 + childDirs;
}

// Flatten tree for search
interface FlatNode { path: string; node: FsNode | string }
function flattenTree(node: FsNode | string | unknown, path = ''): FlatNode[] {
  if (typeof node === 'string') return [{ path: path + node, node }];
  if (typeof node !== 'object' || node === null) return [];
  const n = node as FsNode;
  const thisPath = path + n.name + (n.type === 'directory' ? '/' : '');
  const self: FlatNode[] = [{ path: thisPath, node: n }];
  if (n.type === 'directory') {
    return self.concat(...(n.children ?? []).map(c => flattenTree(c, path + n.name + '/')));
  }
  return self;
}

// ── VS Code-style tree node ─────────────────────────────
function VsTreeNode({
  node,
  depth,
  defaultOpen,
  searchQuery,
  selectedPath,
  onSelectFile,
  pathSoFar,
}: {
  node: FsNode | string;
  depth: number;
  defaultOpen: boolean;
  searchQuery: string;
  selectedPath: string;
  onSelectFile: (node: FsNode, path: string) => void;
  pathSoFar: string;
}) {
  const [open, setOpen] = useState(defaultOpen);

  // If plain string (truncation marker)
  if (typeof node === 'string') {
    return (
      <div className="flex items-center gap-1 select-none" style={{ paddingLeft: depth * 16 + 8 }}>
        <span className="text-[11px] text-neutral-400 dark:text-neutral-500 font-mono italic py-0.5">{node}</span>
      </div>
    );
  }

  const n = node as FsNode;
  const isDir = n.type === 'directory';
  const nodePath = pathSoFar + n.name + (isDir ? '/' : '');
  const fileInfo = isDir ? null : getFileIcon(n.name);
  const nameMatch = searchQuery ? n.name.toLowerCase().includes(searchQuery.toLowerCase()) : true;
  const isSelected = selectedPath === nodePath;

  if (searchQuery && !isDir && !nameMatch) return null;

  if (isDir) {
    const children = n.children ?? [];
    const visibleChildren = searchQuery
      ? children.filter((c) => {
          if (typeof c === 'string') return false;
          const cn = c as FsNode;
          if (cn.type === 'file') return cn.name.toLowerCase().includes(searchQuery.toLowerCase());
          return true;
        })
      : children;

    return (
      <div>
        <div
          className={`group flex items-center gap-0 cursor-pointer select-none rounded-sm transition-colors duration-75
            ${nameMatch && searchQuery ? 'bg-[#1f3a5f]' : 'hover:bg-[#2a2d2e]'}`}
          style={{ paddingLeft: depth * 16 }}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="w-5 h-6 flex items-center justify-center flex-shrink-0">
            {open ? <ChevronDownIcon className="w-3 h-3 text-neutral-400 dark:text-neutral-500" /> : <ChevronRightSmIcon className="w-3 h-3 text-neutral-400 dark:text-neutral-500" />}
          </span>
          <span className="w-5 h-6 flex items-center justify-center flex-shrink-0">
            {open ? <FolderOpenIcon className="w-4 h-4 text-[#dcb67a]" /> : <FolderIcon className="w-4 h-4 text-[#dcb67a]" />}
          </span>
          <span className="text-[13px] text-[#cccccc] font-normal leading-6 ml-1 truncate">{n.name}</span>
          <span className="ml-auto mr-2 text-[10px] text-neutral-500 dark:text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
            {countFiles(n)} files
          </span>
        </div>
        {open && visibleChildren.length > 0 && (
          <div>
            {visibleChildren.map((child, i) => (
              <VsTreeNode
                key={i}
                node={child}
                depth={depth + 1}
                defaultOpen={searchQuery ? true : depth < 1}
                searchQuery={searchQuery}
                selectedPath={selectedPath}
                onSelectFile={onSelectFile}
                pathSoFar={nodePath}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // File node
  const isTextBadge = fileInfo && fileInfo.icon.length <= 4 && !fileInfo.icon.startsWith('📄');
  return (
    <div
      className={`group flex items-center gap-0 select-none rounded-sm cursor-pointer transition-colors duration-75
        ${isSelected ? 'bg-[#094771] hover:bg-[#094771]' : nameMatch && searchQuery ? 'bg-[#1f3a5f] hover:bg-[#2a2d2e]' : 'hover:bg-[#2a2d2e]'}`}
      style={{ paddingLeft: depth * 16 }}
      onClick={() => onSelectFile(n, nodePath)}
    >
      <span className="w-5 h-6 flex-shrink-0" />
      <span className="w-5 h-6 flex items-center justify-center flex-shrink-0">
        {isTextBadge ? (
          <span className="text-[8px] font-bold rounded-sm px-0.5 leading-none"
            style={{ color: fileInfo.color, border: `1px solid ${fileInfo.color}` }}>
            {fileInfo.icon}
          </span>
        ) : (
          <span className="text-[11px]">{fileInfo?.icon ?? '📄'}</span>
        )}
      </span>
      <span className="text-[13px] font-normal leading-6 ml-1 truncate" style={{ color: isSelected ? '#ffffff' : '#cccccc' }}>
        {n.name}
      </span>
      {n.size != null && n.size > 0 && (
        <span className="ml-auto mr-2 text-[10px] text-neutral-500 dark:text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">
          {formatBytes(n.size)}
        </span>
      )}
    </div>
  );
}

// ── Syntax-highlighted content viewer ──────────────────
function FileContentViewer({ node, path }: { node: FsNode | null; path: string }) {
  const [copied, setCopied] = useState(false);

  if (!node) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#1e1e1e] text-neutral-500 dark:text-neutral-400 select-none">
        <FolderOpenIcon className="w-12 h-12 text-neutral-600 dark:text-neutral-400 mb-3" />
        <p className="text-[13px]">Select a file to view its contents</p>
        <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">Click any file in the explorer</p>
        <div className="mt-4 flex items-center gap-1.5 text-[11px] text-purple-500/70 bg-purple-500/5 border border-purple-500/20 rounded-lg px-3 py-2">
          <SparklesIcon className="w-3.5 h-3.5 flex-shrink-0" />
          AI insights will appear below the editor
        </div>
      </div>
    );
  }

  const fileInfo = getFileIcon(node.name);

  const handleCopy = () => {
    if (node.content) {
      navigator.clipboard.writeText(node.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Breadcrumb path segments
  const segments = path.replace(/\/$/, '').split('/').filter(Boolean);

  return (
    <div className="flex-1 flex flex-col bg-[#1e1e1e] overflow-hidden min-w-0">
      {/* Editor tab bar */}
      <div className="bg-[#252526] border-b border-[#3c3c3c] flex items-center overflow-x-auto flex-shrink-0">
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#1e1e1e] border-r border-[#3c3c3c] border-t-2 min-w-0"
          style={{ borderTopColor: fileInfo?.color ?? '#007acc' }}>
          {fileInfo && fileInfo.icon.length <= 4 ? (
            <span className="text-[8px] font-bold rounded-sm px-0.5 leading-none flex-shrink-0"
              style={{ color: fileInfo.color, border: `1px solid ${fileInfo.color}` }}>
              {fileInfo.icon}
            </span>
          ) : (
            <span className="text-[10px] flex-shrink-0">{fileInfo?.icon ?? '📄'}</span>
          )}
          <span className="text-[12px] text-[#cccccc] truncate max-w-[200px]">{node.name}</span>
        </div>
      </div>

      {/* Breadcrumb */}
      <div className="bg-[#1e1e1e] border-b border-[#3c3c3c] px-3 py-1 flex items-center gap-1 flex-shrink-0 overflow-x-auto">
        {segments.map((seg, i) => (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRightSmIcon className="w-3 h-3 text-neutral-600 dark:text-neutral-400 flex-shrink-0" />}
            <span className={`text-[11px] font-mono truncate ${i === segments.length - 1 ? 'text-[#cccccc]' : 'text-neutral-500 dark:text-neutral-400'}`}>
              {seg}
            </span>
          </span>
        ))}
      </div>

      {/* Content area */}
      {node.content ? (
        <div className="flex-1 overflow-auto relative">
          {/* Copy button */}
          <button
            onClick={handleCopy}
            className="absolute top-2 right-3 z-10 text-[11px] text-neutral-400 dark:text-neutral-500 hover:text-neutral-200 bg-[#2d2d2d] hover:bg-[#3c3c3c] border border-[#4c4c4c] rounded px-2 py-0.5 transition-colors"
          >
            {copied ? '✓ Copied' : 'Copy'}
          </button>
          {/* Line numbers + code */}
          <div className="flex font-mono text-[12px] leading-5">
            {/* Line numbers */}
            <div className="text-right text-neutral-600 dark:text-neutral-400 select-none px-3 pt-3 pb-3 bg-[#1e1e1e] border-r border-[#3c3c3c] flex-shrink-0"
              style={{ minWidth: '3rem' }}>
              {node.content.split('\n').map((_, i) => (
                <div key={i} className="leading-5">{i + 1}</div>
              ))}
            </div>
            {/* Code */}
            <pre className="flex-1 text-[#d4d4d4] px-4 pt-3 pb-3 overflow-x-auto whitespace-pre">
              {node.content}
            </pre>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-neutral-500 dark:text-neutral-400">
          <CodeBracketIcon className="w-10 h-10 text-neutral-600 dark:text-neutral-400 mb-3" />
          <p className="text-[13px]">Binary or non-text file</p>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-1">{formatBytes(node.size)}</p>
        </div>
      )}

      {/* Status bar */}
      <div className="bg-[#007acc] px-4 py-0.5 flex items-center gap-4 flex-shrink-0">
        <span className="text-[11px] text-white/80 font-mono">{node.name}</span>
        {node.content && (
          <>
            <span className="text-[11px] text-white/60 font-mono">
              {node.content.split('\n').length} lines
            </span>
            <span className="text-[11px] text-white/60 font-mono">
              {formatBytes(node.size)}
            </span>
          </>
        )}
        <span className="ml-auto text-[11px] text-white/60 font-mono">
          {getFileIcon(node.name).icon}
        </span>
      </div>
    </div>
  );
}

// ─── File Insight Panel ───────────────────────────────────────────────────────

interface FileInsight {
  what_it_does: string;
  key_responsibilities: string[];
  what_needs_to_change: string[];
  complexity: 'low' | 'medium' | 'high';
}

function FileInsightPanel({
  reportId,
  node,
  path,
}: {
  reportId: string;
  node: FsNode;
  path: string;
}) {
  const [insight, setInsight] = useState<FileInsight | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevPathRef = useRef('');

  useEffect(() => {
    if (!node.content || path === prevPathRef.current) return;
    prevPathRef.current = path;
    setInsight(null);
    setError(null);
    setLoading(true);

    api
      .getFileInsight(reportId, path, node.content)
      .then((data) => {
        setInsight(data);
      })
      .catch((err) => {
        setError(err?.response?.data?.detail ?? 'Failed to load insight.');
      })
      .finally(() => setLoading(false));
  }, [reportId, node, path]);

  const complexityColor = {
    low: 'text-emerald-400 bg-emerald-400/10 border-emerald-400/30',
    medium: 'text-yellow-400 bg-yellow-400/10 border-yellow-400/30',
    high: 'text-red-400 bg-red-400/10 border-red-400/30',
  };

  if (!node.content) return null;

  return (
    <div className="border-t border-[#3c3c3c] bg-[#1a1a2e] text-[13px]">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-2 bg-[#252540] border-b border-[#3c3c3c]">
        <SparklesIcon className="w-4 h-4 text-purple-400 flex-shrink-0" />
        <span className="text-[12px] font-semibold text-purple-300 tracking-wide uppercase">
          AI File Insight
        </span>
        <span className="ml-1 text-[11px] text-neutral-500 dark:text-neutral-400 font-mono truncate max-w-[300px]">{path}</span>
        {insight && (
          <span className={`ml-auto text-[10px] font-bold uppercase rounded border px-1.5 py-0.5 ${complexityColor[insight.complexity]}`}>
            {insight.complexity} complexity
          </span>
        )}
      </div>

      {/* Body */}
      <div className="p-4">
        {loading && (
          <div className="flex items-center gap-3 text-neutral-400 dark:text-neutral-500">
            <svg className="animate-spin w-4 h-4 text-purple-400" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            <span className="text-[12px]">Analysing file with AI…</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 text-red-400 text-[12px]">
            <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {insight && !loading && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: What it does */}
            <div>
              <p className="text-[11px] font-semibold text-purple-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <EyeIcon className="w-3.5 h-3.5" /> What this file does
              </p>
              <p className="text-[13px] text-neutral-200 leading-relaxed mb-3">
                {insight.what_it_does}
              </p>
              {insight.key_responsibilities.length > 0 && (
                <ul className="space-y-1">
                  {insight.key_responsibilities.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-[12px] text-neutral-300 dark:text-neutral-600">
                      <CheckCircleIcon className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0 mt-0.5" />
                      {r}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Right: What needs to change */}
            <div>
              <p className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <LightBulbIcon className="w-3.5 h-3.5" /> What needs to change
              </p>
              {insight.what_needs_to_change.length > 0 ? (
                <ul className="space-y-1.5">
                  {insight.what_needs_to_change.map((c, i) => (
                    <li key={i} className="flex items-start gap-2 text-[12px] text-neutral-300 dark:text-neutral-600">
                      <span className="flex-shrink-0 w-4 h-4 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-300 text-[9px] font-bold flex items-center justify-center mt-0.5">
                        {i + 1}
                      </span>
                      {c}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[12px] text-emerald-400 flex items-center gap-1.5">
                  <CheckCircleIcon className="w-4 h-4" />
                  No changes required — this file looks good!
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StructureTab({ report, reportId }: { report: Report; reportId: string }) {
  const folder = report.folder_structure as FsNode | null;
  const [searchQuery, setSearchQuery] = useState('');
  const [collapseKey, setCollapseKey] = useState(0);
  const [expandKey, setExpandKey] = useState(0);
  const [selectedFile, setSelectedFile] = useState<FsNode | null>(null);
  const [selectedPath, setSelectedPath] = useState('');
  if (!folder) return <EmptyState message="No folder structure data available." variant="nodata" />;

  const totalFiles = countFiles(folder);
  const totalDirs = countDirs(folder) - 1;
  const flat = flattenTree(folder);
  const fileNodes = flat.filter(f => typeof f.node !== 'string' && (f.node as FsNode).type === 'file');
  const extCounts: Record<string, number> = {};
  fileNodes.forEach(({ node }) => {
    const n = node as FsNode;
    const ext = n.name.split('.').pop()?.toLowerCase() ?? 'other';
    extCounts[ext] = (extCounts[ext] ?? 0) + 1;
  });
  const topExts = Object.entries(extCounts).sort((a, b) => b[1] - a[1]).slice(0, 8);

  const handleSelectFile = (node: FsNode, path: string) => {
    setSelectedFile(node);
    setSelectedPath(path);
  };

  return (
    <div className="space-y-5">
      {/* Stats bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Total Files', value: totalFiles, color: 'text-blue-400' },
          { label: 'Folders', value: totalDirs, color: 'text-[#dcb67a]' },
          { label: 'File Types', value: Object.keys(extCounts).length, color: 'text-purple-400' },
          { label: 'Root', value: folder.name, color: 'text-emerald-400' },
        ].map((s) => (
          <div key={s.label} className="bg-[#1e1e1e] rounded-lg p-3 border border-[#3c3c3c]">
            <p className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-widest mb-1">{s.label}</p>
            <p className={`text-lg font-bold font-mono ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Main VS Code panel — split pane */}
      <div className="rounded-xl border border-[#3c3c3c] overflow-hidden shadow-xl">
        {/* Title bar */}
        <div className="bg-[#3c3c3c] px-4 py-2 flex items-center gap-3 flex-shrink-0">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-[#ff5f57]" />
            <div className="w-3 h-3 rounded-full bg-[#febc2e]" />
            <div className="w-3 h-3 rounded-full bg-[#28c840]" />
          </div>
          <span className="text-xs text-neutral-300 dark:text-neutral-600 font-medium tracking-wide uppercase select-none">
            Explorer — {folder.name}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setExpandKey(k => k + 1)} title="Expand all"
              className="text-neutral-400 dark:text-neutral-500 hover:text-neutral-200 transition-colors">
              <ChevronUpDownIcon className="w-4 h-4" />
            </button>
            <button onClick={() => { setCollapseKey(k => k + 1); setSelectedFile(null); }} title="Collapse all"
              className="text-neutral-400 dark:text-neutral-500 hover:text-neutral-200 transition-colors text-xs font-mono">
              ⊟
            </button>
          </div>
        </div>

        {/* Split pane: sidebar + editor */}
        <div className="flex" style={{ height: 560 }}>
          {/* Left sidebar — file tree */}
          <div className="flex flex-col bg-[#252526] border-r border-[#3c3c3c] flex-shrink-0" style={{ width: 240 }}>
            {/* Search */}
            <div className="px-2 py-1.5 border-b border-[#3c3c3c] flex items-center gap-1.5">
              <MagnifyingGlassIcon className="w-3 h-3 text-neutral-500 dark:text-neutral-400 flex-shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search files…"
                className="flex-1 bg-transparent text-[11px] text-neutral-300 dark:text-neutral-600 placeholder-neutral-500 outline-none font-mono min-w-0"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} className="text-neutral-500 dark:text-neutral-400 hover:text-neutral-300 dark:text-neutral-600 text-xs flex-shrink-0">✕</button>
              )}
            </div>

            {/* Tree */}
            <div
              key={`${collapseKey}-${expandKey}-${searchQuery}`}
              className="flex-1 overflow-y-auto py-1"
            >
              {(folder.children ?? []).map((child, i) => (
                <VsTreeNode
                  key={`${i}-${collapseKey}-${expandKey}`}
                  node={child}
                  depth={0}
                  defaultOpen={expandKey > collapseKey || (collapseKey === 0 && expandKey === 0)}
                  searchQuery={searchQuery}
                  selectedPath={selectedPath}
                  onSelectFile={handleSelectFile}
                  pathSoFar={folder.name + '/'}
                />
              ))}
              {searchQuery && (folder.children ?? []).every((c) => {
                if (typeof c === 'string') return true;
                const n = c as FsNode;
                return n.type === 'file' && !n.name.toLowerCase().includes(searchQuery.toLowerCase());
              }) && (
                <p className="text-center text-[11px] text-neutral-500 dark:text-neutral-400 py-6 font-mono px-2">
                  No matches for "{searchQuery}"
                </p>
              )}
            </div>

            {/* Sidebar status */}
            <div className="px-2 py-1 border-t border-[#3c3c3c] bg-[#1e1e1e]">
              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 font-mono">{totalFiles} files · {totalDirs} folders</span>
            </div>
          </div>

          {/* Right — file content viewer */}
          <FileContentViewer node={selectedFile} path={selectedPath} />
        </div>

        {/* AI File Insight Panel — shown below editor when a text file is selected */}
        {selectedFile && selectedFile.content && (
          <FileInsightPanel
            reportId={reportId}
            node={selectedFile}
            path={selectedPath}
          />
        )}
      </div>

      {/* File-type breakdown */}
      {topExts.length > 0 && (
        <div className="card p-5">
          <h3 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 mb-4 flex items-center gap-2">
            <CodeBracketIcon className="w-4 h-4 text-primary-500" />
            File Type Breakdown
          </h3>
          <div className="space-y-2">
            {topExts.map(([ext, count]) => {
              const info = FILE_ICONS[ext];
              const pct = Math.round((count / totalFiles) * 100);
              return (
                <div key={ext} className="flex items-center gap-3">
                  {info ? (
                    <span className="text-[9px] font-bold rounded-sm px-1 w-10 text-center flex-shrink-0"
                      style={{ color: info.color, border: `1px solid ${info.color}` }}>
                      {info.icon}
                    </span>
                  ) : (
                    <span className="text-[11px] w-10 text-center flex-shrink-0 text-neutral-400 dark:text-neutral-500">.{ext}</span>
                  )}
                  <div className="flex-1 h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: info?.color ?? '#888' }} />
                  </div>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 w-8 text-right">{count}</span>
                  <span className="text-xs text-neutral-400 dark:text-neutral-500 w-8 text-right">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Architecture overview */}
      {report.tech_stack && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4 flex items-center gap-2">
            <CpuChipIcon className="w-5 h-5 text-primary-500" />
            Architecture Overview
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(() => {
              const ts = report.tech_stack as Record<string, unknown>;
              const arch = (ts.architecture_details || {}) as Record<string, unknown>;
              return [
                { label: 'Architecture Pattern', value: arch.pattern as string },
                { label: 'Communication', value: arch.communication as string },
                { label: 'Primary Language', value: ts.primary_language as string },
              ]
                .filter((i) => i.value)
                .map((item) => (
                  <div key={item.label} className="bg-neutral-50 rounded-xl p-4 border border-neutral-100">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-1 font-medium">{item.label}</div>
                    <div className="text-sm font-bold text-neutral-900 dark:text-neutral-100 capitalize">
                      {String(item.value).replace(/_/g, ' ')}
                    </div>
                  </div>
                ));
            })()}
          </div>
        </div>
      )}
    </div>
  );
}


// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Tech Stack
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function TechStackTab({ report }: { report: Report }) {
  const ts = report.tech_stack as Record<string, unknown> | null;
  if (!ts) return <EmptyState message="No tech stack data available." variant="nodata" />;

  const stack = (ts.tech_stack || {}) as Record<string, unknown>;
  const patterns = (ts.code_patterns || {}) as Record<string, unknown>;
  const depAnalysis = (ts.dependency_analysis || {}) as Record<string, unknown>;

  return (
    <div className="space-y-6">
      {Boolean(ts.primary_language) && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-3 flex items-center gap-2">
            <CpuChipIcon className="w-5 h-5 text-primary-500" />
            Primary Language
          </h3>
          <span className="inline-flex items-center px-4 py-2 bg-primary-50 text-primary-700 rounded-lg text-lg font-bold border border-primary-200">
            {String(ts.primary_language)}
          </span>
        </div>
      )}

      {Object.keys(stack).length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Technology Categories</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(stack).map(([category, items]) => (
              <div key={category} className="bg-neutral-50 rounded-xl p-4 border border-neutral-100">
                <h4 className="text-xs font-bold text-neutral-500 dark:text-neutral-400 mb-2.5 uppercase tracking-wider">
                  {category.replace(/_/g, ' ')}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {(Array.isArray(items) ? items : [String(items)]).map((item: unknown, i: number) => (
                    <span key={i} className="bg-white border border-neutral-200 text-neutral-700 dark:text-neutral-300 text-xs px-2.5 py-1.5 rounded-lg font-medium shadow-sm">
                      {String(item)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {Array.isArray(patterns.design_patterns_found) && (patterns.design_patterns_found as string[]).length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-3">Design Patterns Found</h3>
          <div className="flex flex-wrap gap-2">
            {(patterns.design_patterns_found as string[]).map((p, i) => (
              <span key={i} className="bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 text-xs px-3 py-1.5 rounded-lg font-semibold">
                {p}
              </span>
            ))}
          </div>
        </div>
      )}

      {Array.isArray(patterns.anti_patterns_found) && (patterns.anti_patterns_found as string[]).length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-3 flex items-center gap-2">
            <ExclamationTriangleIcon className="w-5 h-5 text-orange-500" />
            Anti-Patterns Found
          </h3>
          <div className="space-y-2">
            {(patterns.anti_patterns_found as string[]).map((p, i) => (
              <div key={i} className="flex items-start gap-2 text-sm text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/20 rounded-xl p-3 border border-orange-100">
                <ExclamationTriangleIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                {p}
              </div>
            ))}
          </div>
        </div>
      )}

      {Object.keys(depAnalysis).length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Dependency Analysis</h3>
          {depAnalysis.total_dependencies != null && (
            <div className="mb-4 inline-flex items-center gap-2 bg-primary-50 text-primary-700 px-4 py-2 rounded-xl border border-primary-200 font-medium text-sm">
              <strong>Total Dependencies:</strong> {String(depAnalysis.total_dependencies)}
            </div>
          )}
          <div className="space-y-3">
            {(['outdated_concerns', 'security_concerns', 'heavy_dependencies'] as const).map((key) => {
              const items = depAnalysis[key] as string[] | undefined;
              if (!items || !Array.isArray(items) || items.length === 0) return null;
              const labels: Record<string, string> = {
                outdated_concerns: 'Outdated Concerns',
                security_concerns: 'Security Concerns',
                heavy_dependencies: 'Heavy Dependencies',
              };
              const colors: Record<string, string> = {
                outdated_concerns: 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-100 dark:border-amber-800/50',
                security_concerns: 'bg-red-50 text-red-700 border-red-100',
                heavy_dependencies: 'bg-neutral-50 text-neutral-700 dark:text-neutral-300 border-neutral-100',
              };
              return (
                <div key={key}>
                  <h4 className="text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">{labels[key]}</h4>
                  <ul className="space-y-1">
                    {items.map((item, i) => (
                      <li key={i} className={`text-sm rounded-xl p-2.5 border ${colors[key]}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Security
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function SecurityTab({ report }: { report: Report }) {
  const sec = report.security_findings;
  if (!sec) return <EmptyState message="No security findings available." variant="security" />;

  const groupedVulns = (sec.vulnerabilities ?? []).reduce<Record<string, Vulnerability[]>>((acc, v) => {
    acc[v.severity] = acc[v.severity] || [];
    acc[v.severity].push(v);
    return acc;
  }, {});

  const vulns = sec.vulnerabilities ?? [];
  const secrets = sec.hardcoded_secrets ?? [];
  const authConcerns = sec.authentication_concerns ?? [];
  const dataConcerns = sec.data_handling_concerns ?? [];

  return (
    <div className="space-y-6">
      <div className="card p-6 flex items-center gap-8">
        <ScoreRing value={sec.score} label="Security Score" />
        <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {(['critical', 'high', 'medium', 'low'] as const).map((sev) => (
            <div key={sev} className="text-center bg-neutral-50 rounded-xl p-3">
              <div className={`text-2xl font-black ${sev === 'critical' ? 'text-red-600' : sev === 'high' ? 'text-orange-600' : sev === 'medium' ? 'text-amber-600' : 'text-emerald-600'}`}>
                {groupedVulns[sev]?.length ?? 0}
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 capitalize font-medium">{sev}</div>
            </div>
          ))}
        </div>
      </div>

      {vulns.length > 0 && (
        <div className="card overflow-hidden">
          <div className="p-6 border-b border-neutral-100">
            <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <ExclamationTriangleIcon className="w-5 h-5 text-red-500" />
              Vulnerabilities ({vulns.length})
            </h3>
          </div>
          <div className="divide-y divide-neutral-50 dark:divide-neutral-800">
            {vulns.map((v, i) => (
              <div key={i} className="p-5 hover:bg-neutral-50/50 dark:hover:bg-dark-hover/50 transition-colors">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${severityColor[v.severity]}`}>{v.severity.toUpperCase()}</span>
                    <span className="font-semibold text-neutral-900 dark:text-neutral-100">{v.type}</span>
                  </div>
                  <span className="text-xs text-neutral-400 dark:text-neutral-500 bg-neutral-50 px-2 py-1 rounded-md">{v.owasp_category}</span>
                </div>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-2">{v.description}</p>
                {v.recommendation && (
                  <div className="flex items-start gap-2 bg-blue-50 dark:bg-blue-900/20 rounded-xl p-3 border border-blue-100 dark:border-blue-800/50">
                    <LightBulbIcon className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-blue-800">{v.recommendation}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {secrets.length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4 flex items-center gap-2">
            <ExclamationTriangleIcon className="w-5 h-5 text-amber-500" />
            Hardcoded Secrets ({secrets.length})
          </h3>
          <div className="space-y-3">
            {secrets.map((s, i) => (
              <div key={i} className="flex items-center gap-4 bg-amber-50 dark:bg-amber-900/20 rounded-xl p-3 border border-amber-100 dark:border-amber-800/50">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-bold border ${severityColor[s.severity] || 'bg-amber-100 text-amber-800 border-amber-200'}`}>{s.severity}</span>
                <div className="flex-1">
                  <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{s.type}</span>
                  <span className="text-sm text-neutral-500 dark:text-neutral-400 ml-3">in <code className="text-xs bg-white px-1.5 py-0.5 rounded border border-neutral-200">{s.file}</code></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {(authConcerns.length > 0 || dataConcerns.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {authConcerns.length > 0 && (
            <div className="card p-6">
              <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 mb-3 uppercase tracking-wider">Authentication Concerns</h4>
              <ul className="space-y-2">
                {authConcerns.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                    <ExclamationTriangleIcon className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {dataConcerns.length > 0 && (
            <div className="card p-6">
              <h4 className="text-sm font-bold text-neutral-900 dark:text-neutral-100 mb-3 uppercase tracking-wider">Data Handling Concerns</h4>
              <ul className="space-y-2">
                {dataConcerns.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                    <ExclamationTriangleIcon className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Code Quality
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function QualityTab({ report }: { report: Report }) {
  const cq = report.code_quality;
  if (!cq) return <EmptyState message="No code quality data available." variant="nodata" />;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Quality Score', value: String(Math.round(cq.score)), color: scoreColor(cq.score) },
          { label: 'Maintainability', value: cq.maintainability, color: 'text-neutral-900 dark:text-neutral-100' },
          { label: 'Readability', value: cq.readability, color: 'text-neutral-900 dark:text-neutral-100' },
          { label: 'Documentation', value: cq.documentation_level, color: 'text-neutral-900 dark:text-neutral-100' },
        ].map((item) => (
          <div key={item.label} className="card p-5">
            <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-1 font-medium uppercase tracking-wide">{item.label}</div>
            <div className={`text-lg font-semibold capitalize ${item.color}`}>{item.value}</div>
          </div>
        ))}
      </div>

      {(cq.code_smells ?? []).length > 0 ? (
        <div className="card overflow-hidden">
          <div className="p-6 border-b border-neutral-100">
            <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <ExclamationTriangleIcon className="w-5 h-5 text-amber-500" />
              Code Smells ({(cq.code_smells ?? []).length})
            </h3>
          </div>
          <div className="divide-y divide-neutral-50 dark:divide-neutral-800">
            {(cq.code_smells ?? []).map((smell, i) => (
              <div key={i} className="p-5 hover:bg-neutral-50/50 dark:hover:bg-dark-hover/50 transition-colors">
                <div className="flex items-center gap-3 mb-2">
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${severityColor[smell.severity] || 'bg-amber-100 text-amber-800 border-amber-200'}`}>{smell.severity}</span>
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">{smell.type}</span>
                  {smell.location && <span className="text-xs text-neutral-400 dark:text-neutral-500 ml-auto font-mono bg-neutral-50 px-2 py-0.5 rounded">{smell.location}</span>}
                </div>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">{smell.description}</p>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="card p-10 flex flex-col items-center text-center">
          <IllustrationSuccess className="w-32 h-32 mb-4" />
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">No Code Smells Detected</h3>
          <p className="text-neutral-500 dark:text-neutral-400 mt-1">Your codebase looks clean. Great job!</p>
        </div>
      )}
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Performance
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function PerformanceTab({ report }: { report: Report }) {
  const pa = report.performance_analysis as Record<string, unknown> | null;
  if (!pa) return <EmptyState message="No performance analysis data available." variant="nodata" />;

  const perfInner = (pa.performance as Record<string, unknown>) ?? {};
  const score = (perfInner.score as number) ?? (pa.score as number) ?? null;
  const bottlenecks = (perfInner.bottlenecks as Array<Record<string, string>>) ?? [];
  const optimizations = (perfInner.optimization_opportunities as string[]) ?? [];
  const resourceConcerns = (perfInner.resource_usage_concerns as string[]) ?? [];
  const scalability = (pa.scalability as Record<string, string>) ?? {};
  const scalEntries = Object.entries(scalability);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card p-6 flex flex-col items-center justify-center">
          <ScoreRing value={score} label="Performance Score" size={140} />
        </div>
        <div className="card p-6 md:col-span-2">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Quick Summary</h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            {[
              { label: 'Bottlenecks', value: bottlenecks.length, color: bottlenecks.length > 0 ? 'text-red-600' : 'text-emerald-600' },
              { label: 'Optimizations', value: optimizations.length, color: 'text-amber-600' },
              { label: 'Resource Concerns', value: resourceConcerns.length, color: resourceConcerns.length > 0 ? 'text-orange-600' : 'text-emerald-600' },
            ].map((item) => (
              <div key={item.label} className="bg-neutral-50 rounded-xl p-4">
                <div className={`text-3xl font-black ${item.color}`}>{item.value}</div>
                <div className="text-xs text-neutral-500 dark:text-neutral-400 font-medium mt-1">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {bottlenecks.length > 0 ? (
        <div className="card overflow-hidden">
          <div className="p-6 border-b border-neutral-100">
            <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <ExclamationTriangleIcon className="w-5 h-5 text-amber-500" />
              Performance Bottlenecks ({bottlenecks.length})
            </h3>
          </div>
          <div className="divide-y divide-neutral-50 dark:divide-neutral-800">
            {bottlenecks.map((b, i) => (
              <div key={i} className="p-5 hover:bg-neutral-50/50 dark:hover:bg-dark-hover/50 transition-colors">
                <div className="flex items-center gap-3 mb-2">
                  <span className="font-semibold text-neutral-900 dark:text-neutral-100">{b.type ?? 'Unknown'}</span>
                  {b.location && <span className="text-xs text-neutral-400 dark:text-neutral-500 font-mono bg-neutral-50 px-2 py-0.5 rounded">{b.location}</span>}
                </div>
                <p className="text-sm text-neutral-600 dark:text-neutral-400 mb-2"><strong>Impact:</strong> {b.impact ?? 'N/A'}</p>
                {b.recommendation && (
                  <div className="flex items-start gap-2 bg-blue-50 dark:bg-blue-900/20 rounded-xl p-3 border border-blue-100 dark:border-blue-800/50">
                    <LightBulbIcon className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    <p className="text-sm text-blue-800">{b.recommendation}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="card p-10 flex flex-col items-center text-center">
          <IllustrationSuccess className="w-32 h-32 mb-4" />
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100">No Major Bottlenecks</h3>
          <p className="text-neutral-500 dark:text-neutral-400 mt-1">No significant performance bottlenecks detected.</p>
        </div>
      )}

      {optimizations.length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4 flex items-center gap-2">
            <LightBulbIcon className="w-5 h-5 text-primary-500" />
            Optimization Opportunities
          </h3>
          <ul className="space-y-2">
            {optimizations.map((o, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                <LightBulbIcon className="w-4 h-4 text-primary-500 mt-0.5 flex-shrink-0" />
                {o}
              </li>
            ))}
          </ul>
        </div>
      )}

      {resourceConcerns.length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4 flex items-center gap-2">
            <ExclamationTriangleIcon className="w-5 h-5 text-orange-500" />
            Resource Usage Concerns
          </h3>
          <ul className="space-y-2">
            {resourceConcerns.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-orange-700 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/20 rounded-xl p-3 border border-orange-100">
                <ExclamationTriangleIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                {r}
              </li>
            ))}
          </ul>
        </div>
      )}

      {scalEntries.length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Scalability Assessment</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scalEntries.map(([key, value]) => {
              const isGood = value === 'ready' || value === 'present' || value === 'stateless';
              const isMixed = value === 'partial' || value === 'mixed';
              return (
                <div key={key} className={`rounded-xl p-4 border ${isGood ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20' : isMixed ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20' : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20'}`}>
                  <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-1 font-medium">{key.replace(/_/g, ' ')}</div>
                  <div className={`text-sm font-bold capitalize ${isGood ? 'text-emerald-700' : isMixed ? 'text-amber-700' : 'text-neutral-700 dark:text-neutral-300'}`}>
                    {value.replace(/_/g, ' ')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Cloud Readiness
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function CloudTab({ report }: { report: Report }) {
  const cloud = report.cloud_readiness as Record<string, unknown> | null;
  if (!cloud) return <EmptyState message="No cloud readiness data available." variant="nodata" />;

  const crInner = (cloud.cloud_readiness as Record<string, unknown>) ?? cloud;
  const score = (crInner.score as number) ?? (cloud.score as number) ?? 0;
  const twelveFactor = (crInner.twelve_factor_compliance as Record<string, string>) ?? {};
  const twelveFactorEntries = Object.entries(twelveFactor);
  const container = (cloud.containerization as Record<string, unknown>) ?? {};
  const cicd = (cloud.ci_cd as Record<string, unknown>) ?? {};
  const blockers = (cloud.blockers as string[]) ?? [];
  const recommendations = (cloud.recommendations as string[]) ?? [];
  const factors = (cloud.factors as Array<{ name: string; status: string; description: string }>) ?? [];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card p-6 flex flex-col items-center justify-center">
          <ScoreRing value={score} label="Cloud Readiness" size={140} />
        </div>
        <div className="card p-6 md:col-span-2">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Cloud Migration Blockers</h3>
          {blockers.length > 0 ? (
            <ul className="space-y-3">
              {blockers.map((b, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-xl p-3 border border-red-100">
                  <ExclamationTriangleIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  {b}
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl p-3 border border-emerald-100 dark:border-emerald-800/50">
              <CheckCircleIcon className="w-4 h-4" />
              <span className="text-sm font-medium">No critical blockers found. Your app is cloud-compatible!</span>
            </div>
          )}
        </div>
      </div>

      {twelveFactorEntries.length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">12-Factor App Compliance</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {twelveFactorEntries.map(([factor, status]) => (
              <div key={factor} className={`rounded-xl p-3 border text-center ${status === 'pass' ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20' : status === 'partial' ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20' : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20'}`}>
                <div className="flex items-center justify-center gap-1 mb-1">
                  {status === 'pass' ? <CheckCircleIcon className="w-4 h-4 text-emerald-500" /> : <ExclamationTriangleIcon className={`w-4 h-4 ${status === 'partial' ? 'text-amber-500' : 'text-red-500'}`} />}
                  <span className={`text-xs font-bold uppercase ${status === 'pass' ? 'text-emerald-700' : status === 'partial' ? 'text-amber-700' : 'text-red-700'}`}>{status}</span>
                </div>
                <span className="text-xs text-neutral-600 dark:text-neutral-400 capitalize">{factor.replace(/_/g, ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {Object.keys(container).length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Containerization Readiness</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-neutral-50 rounded-xl p-4 border border-neutral-100">
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-1 font-medium">Feasibility</div>
              <div className="text-lg font-bold text-neutral-900 dark:text-neutral-100 capitalize">{String(container.feasibility ?? 'N/A').replace(/_/g, ' ')}</div>
            </div>
            <div className="bg-neutral-50 rounded-xl p-4 border border-neutral-100">
              <div className="text-xs text-neutral-500 dark:text-neutral-400 mb-1 font-medium">Dockerfile Present</div>
              <div className="text-lg font-bold">{container.dockerfile_exists ? <span className="text-emerald-600">✅ Yes</span> : <span className="text-red-600">❌ No</span>}</div>
            </div>
          </div>
          {Array.isArray(container.recommendations) && (container.recommendations as string[]).length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Recommendations</h4>
              <ul className="space-y-1">
                {(container.recommendations as string[]).map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                    <LightBulbIcon className="w-4 h-4 text-primary-500 mt-0.5 flex-shrink-0" />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {Object.keys(cicd).length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">CI/CD Assessment</h3>
          {cicd.current_setup != null && (
            <p className="text-sm text-neutral-700 dark:text-neutral-300 mb-3"><strong>Current Setup:</strong> {String(cicd.current_setup)}</p>
          )}
          {Array.isArray(cicd.gaps) && (cicd.gaps as string[]).length > 0 && (
            <div className="mb-3">
              <h4 className="text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Gaps</h4>
              <ul className="space-y-1">
                {(cicd.gaps as string[]).map((g, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-xl p-2.5 border border-red-100">
                    <ExclamationTriangleIcon className="w-4 h-4 mt-0.5 flex-shrink-0" />
                    {g}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {Array.isArray(cicd.recommendations) && (cicd.recommendations as string[]).length > 0 && (
            <div>
              <h4 className="text-sm font-bold text-neutral-700 dark:text-neutral-300 mb-2">Recommendations</h4>
              <ul className="space-y-1">
                {(cicd.recommendations as string[]).map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                    <LightBulbIcon className="w-4 h-4 text-primary-500 mt-0.5 flex-shrink-0" />
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {factors.length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Assessment Factors</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {factors.map((f, i) => (
              <div key={i} className={`rounded-xl p-4 border ${f.status === 'pass' ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20' : f.status === 'warning' ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20' : 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20'}`}>
                <div className="flex items-center gap-2 mb-1">
                  {f.status === 'pass' ? <CheckCircleIcon className="w-4 h-4 text-emerald-500" /> : <ExclamationTriangleIcon className={`w-4 h-4 ${f.status === 'warning' ? 'text-amber-500' : 'text-red-500'}`} />}
                  <span className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{f.name}</span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">{f.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {recommendations.length > 0 && (
        <div className="card p-6">
          <h3 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-4">Recommendations</h3>
          <ul className="space-y-2">
            {recommendations.map((r, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                <LightBulbIcon className="w-4 h-4 text-primary-500 mt-0.5 flex-shrink-0" />
                {r}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TAB: Recommendations
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function RecommendationsTab({ report }: { report: Report }) {
  const recs = report.recommendations;
  if (!recs || recs.length === 0) return <EmptyState message="No recommendations available." variant="default" />;

  const grouped = recs.reduce<Record<string, Recommendation[]>>((acc, r) => {
    acc[r.priority] = acc[r.priority] || [];
    acc[r.priority].push(r);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        {(['high', 'medium', 'low'] as const).map((p) => {
          const textColors = {
            high: 'text-red-600',
            medium: 'text-amber-600',
            low: 'text-emerald-600',
          };
          const barColors = {
            high: 'bg-red-500',
            medium: 'bg-amber-500',
            low: 'bg-emerald-500',
          };
          return (
            <motion.div
              key={p}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: p === 'high' ? 0 : p === 'medium' ? 0.1 : 0.2 }}
              className="relative overflow-hidden card p-5 text-center"
            >
              <div className={`h-1 ${barColors[p]} absolute top-0 left-0 right-0`} />
              <div className={`text-3xl font-bold ${textColors[p]}`}>
                {grouped[p]?.length ?? 0}
              </div>
              <div className="text-xs text-neutral-500 dark:text-neutral-400 capitalize font-semibold mt-1">{p} Priority</div>
            </motion.div>
          );
        })}
      </div>

      <div className="card overflow-hidden">
        <div className="divide-y divide-neutral-50 dark:divide-neutral-800">
          {recs.map((r, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.03 }}
              className="p-5 hover:bg-neutral-50/50 dark:hover:bg-dark-hover/50 transition-colors"
            >
              <div className="flex items-center gap-3 mb-2">
                <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold ${priorityColor[r.priority]}`}>{r.priority.toUpperCase()}</span>
                <span className="text-xs text-neutral-400 dark:text-neutral-500 bg-neutral-100 px-2.5 py-1 rounded-lg font-medium">{r.category}</span>
              </div>
              <p className="text-sm text-neutral-700 dark:text-neutral-300">{r.description}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Empty State — with Freepik-style SVG illustrations
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

type EmptyVariant = 'default' | 'error' | 'success' | 'nodata' | 'security';

function EmptyState({ message, variant = 'default' }: { message: string; variant?: EmptyVariant }) {
  const illustrations: Record<EmptyVariant, React.ReactNode> = {
    default: <IllustrationEmpty className="w-36 h-36" />,
    error: <IllustrationError className="w-36 h-36" />,
    success: <IllustrationSuccess className="w-36 h-36" />,
    nodata: <IllustrationNoData className="w-36 h-36" />,
    security: <IllustrationSecurity className="w-36 h-36" />,
  };

  return (
    <div className="card p-12 flex flex-col items-center text-center">
      <div className="mb-4">{illustrations[variant]}</div>
      <p className="text-neutral-500 dark:text-neutral-400 max-w-sm leading-relaxed">{message}</p>
    </div>
  );
}
