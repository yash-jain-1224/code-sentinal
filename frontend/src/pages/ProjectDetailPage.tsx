/**
 * Project detail page — analysis status, scores, reports, and actions
 */
import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useProjectsStore, useReportsStore, useAnalysisStore } from '@/store';
import { useAnalysisWebSocket, type WsConnectionState } from '@/hooks';
import { api } from '@/services/api';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  DocumentArrowDownIcon,
  DocumentChartBarIcon,
  RocketLaunchIcon,
  TrashIcon,
  ChartBarIcon,
  ShieldCheckIcon,
  CloudIcon,
  ClockIcon,
  CpuChipIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
  EyeIcon,
  SignalIcon,
  WifiIcon,
} from '@heroicons/react/24/outline';
import { ConfirmDialog, IllustrationError } from '@/components/ui';
import type { Project, Report, AnalysisStatus } from '@/types';

// ─── Helpers ───────────────────────────────────────────
function formatBytes(bytes: number | null) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleString();
}

// ─── Sub-components ────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    completed: 'badge-success',
    analyzing: 'badge-info',
    processing: 'badge-info',
    queued: 'badge-warning',
    uploaded: 'badge-gray',
    created: 'badge-gray',
    failed: 'badge-danger',
  };
  return (
    <span className={`badge ${map[status] || 'badge-gray'}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function ScoreCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: number | null;
  icon: React.ElementType;
}) {
  const s = value ?? 0;
  const color = s >= 70 ? 'text-emerald-600 dark:text-emerald-400' : s >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400';
  const bar = s >= 70 ? 'bg-emerald-500' : s >= 40 ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-2.5">
        <Icon className={`w-4 h-4 ${color}`} />
        <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">{label}</span>
      </div>
      <div className={`text-2xl font-bold ${color}`}>
        {value !== null ? Math.round(value) : '—'}
        <span className="text-xs font-normal text-neutral-400 dark:text-neutral-500 ml-1">/ 100</span>
      </div>
      <div className="mt-2.5 h-1.5 bg-neutral-100 dark:bg-dark-tertiary rounded-full overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${bar}`}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(s, 100)}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
}

function AnalysisProgress({
  status,
  connectionState = 'idle',
}: {
  status: AnalysisStatus | null;
  connectionState?: 'connecting' | 'live' | 'fallback' | 'idle';
}) {
  const steps = [
    'Extracting files',
    'Parsing code',
    'Analyzing quality',
    'Security scanning',
    'Cloud-readiness check',
    'LLM deep analysis',
    'Generating reports',
  ];

  const progress = status?.progress ?? 0;
  const hasRealData = status !== null && progress > 0;

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">Analysis Progress</h3>
        <AnimatePresence>
          {connectionState !== 'idle' && <LiveIndicator state={connectionState} />}
        </AnimatePresence>
      </div>

      <div className="mb-3">
        <div className="flex justify-between text-xs mb-1">
          <span className="text-neutral-500 dark:text-neutral-400">
            {status?.current_step ?? 'Connecting to analysis stream…'}
          </span>
          <span className="font-medium text-neutral-900 dark:text-neutral-100">
            {hasRealData ? `${Math.round(progress)}%` : '—'}
          </span>
        </div>
        <div className="h-2 bg-neutral-100 dark:bg-dark-tertiary rounded-full overflow-hidden relative">
          {/* Indeterminate shimmer while waiting for first WS message */}
          {!hasRealData && (
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-transparent via-primary-400 to-transparent"
              animate={{ x: ['-100%', '200%'] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
          {/* Live progress bar driven by WS */}
          {hasRealData && (
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-primary-500 to-primary-600"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
        {steps.map((step, i) => {
          const pct = ((i + 1) / steps.length) * 100;
          const done = progress >= pct;
          const active = progress >= (i / steps.length) * 100 && progress < pct && hasRealData;
          return (
            <div
              key={step}
              className={`flex items-center gap-1.5 text-xs rounded-lg px-2.5 py-1.5 transition-colors ${
                done
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
                  : active
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 animate-pulse'
                  : 'bg-neutral-50 text-neutral-400 dark:bg-dark-tertiary dark:text-neutral-500'
              }`}
            >
              {done ? (
                <CheckCircleIcon className="w-4 h-4 flex-shrink-0" />
              ) : active ? (
                <ArrowPathIcon className="w-4 h-4 flex-shrink-0 animate-spin" />
              ) : (
                <ClockIcon className="w-4 h-4 flex-shrink-0" />
              )}
              <span className="truncate">{step}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xxs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mb-0.5">{label}</dt>
      <dd className="text-sm text-neutral-900 dark:text-neutral-100">{value}</dd>
    </div>
  );
}

/** Small badge that shows the WebSocket / polling connection state. */
function LiveIndicator({ state }: { state: WsConnectionState }) {
  if (state === 'idle') return null;

  const configs = {
    connecting: {
      icon: <ArrowPathIcon className="w-3 h-3 animate-spin" />,
      label: 'Connecting…',
      cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800/50',
    },
    live: {
      icon: <SignalIcon className="w-3 h-3" />,
      label: 'Live',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800/50',
    },
    fallback: {
      icon: <WifiIcon className="w-3 h-3" />,
      label: 'Polling',
      cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800/50',
    },
  } as const;

  const c = configs[state];
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full border ${c.cls}`}
    >
      {c.icon}
      {c.label}
    </motion.span>
  );
}

function ReportPreviewModal({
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
      toast.error('Download failed');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-900/80 backdrop-blur-sm" onClick={onClose}>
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
            <p className="text-xs text-neutral-400 dark:text-neutral-500">report-{reportId.slice(0, 8)}….{format}</p>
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
          >
            <svg className="w-5 h-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-hidden" onClick={(e) => e.stopPropagation()}>
        {loading && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-white">
            <svg className="animate-spin w-8 h-8 text-neutral-400" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <p className="text-sm text-neutral-400">Loading {format.toUpperCase()} preview…</p>
          </div>
        )}
        {error && !loading && (
          <div className="h-full flex flex-col items-center justify-center gap-3">
            <p className="text-red-400 font-semibold">Preview failed</p>
            <p className="text-sm text-neutral-400">{error}</p>
          </div>
        )}
        {!loading && !error && format === 'pdf' && pdfUrl && (
          <iframe src={pdfUrl} className="w-full h-full border-0" title="PDF Preview" />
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

function ReportRow({ report }: { report: Report }) {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [preview, setPreview] = useState<'pdf' | 'docx' | null>(null);

  const handleDownload = async (format: 'pdf' | 'docx') => {
    setDownloading(format);
    try {
      const blob = await api.downloadReportBlob(report.id, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${report.title.replace(/\s+/g, '_')}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`${format.toUpperCase()} downloaded`);
    } catch {
      toast.error(`Failed to download ${format.toUpperCase()}`);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <>
      {preview && <ReportPreviewModal reportId={report.id} format={preview} onClose={() => setPreview(null)} />}
      <div className="flex items-center justify-between px-5 py-3 hover:bg-neutral-50 dark:hover:bg-dark-hover transition-colors gap-3">
        <Link to={`/reports/${report.id}`} className="flex items-center gap-2.5 flex-1 min-w-0">
          <DocumentChartBarIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500 flex-shrink-0" />
          <div className="min-w-0">
            <p className="font-medium text-neutral-900 dark:text-neutral-100 truncate text-sm">{report.title}</p>
            <p className="text-xxs text-neutral-400 dark:text-neutral-500 mt-0.5">
              {report.report_type} · v{report.version} · {new Date(report.created_at).toLocaleDateString()}
            </p>
          </div>
        </Link>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Link
            to={`/reports/${report.id}`}
            className="btn-secondary flex items-center gap-1.5 text-xs py-1.5 px-3"
          >
            <EyeIcon className="w-3.5 h-3.5" />
            View
          </Link>
          {/* PDF */}
          <button
            onClick={() => setPreview('pdf')}
            className="btn-secondary flex items-center gap-1.5 text-xs py-1.5 px-3"
          >
            <EyeIcon className="w-3.5 h-3.5" />
            PDF
          </button>
          <button
            onClick={() => handleDownload('pdf')}
            disabled={downloading !== null}
            className="btn-secondary flex items-center gap-1 text-xs py-1.5 px-2 disabled:opacity-50"
            title="Download PDF"
          >
            {downloading === 'pdf' ? (
              <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <DocumentArrowDownIcon className="w-3.5 h-3.5" />
            )}
          </button>
          {/* DOCX */}
          <button
            onClick={() => setPreview('docx')}
            className="btn-primary flex items-center gap-1.5 text-xs py-1.5 px-3"
          >
            <EyeIcon className="w-3.5 h-3.5" />
            DOCX
          </button>
          <button
            onClick={() => handleDownload('docx')}
            disabled={downloading !== null}
            className="btn-primary flex items-center gap-1 text-xs py-1.5 px-2 disabled:opacity-50"
            title="Download DOCX"
          >
            {downloading === 'docx' ? (
              <svg className="animate-spin w-3.5 h-3.5" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <DocumentArrowDownIcon className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>
    </>
  );
}

// ─── Main Component ────────────────────────────────────
export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const currentProject = useProjectsStore((s) => s.currentProject);
  const fetchProject = useProjectsStore((s) => s.fetchProject);
  const deleteProject = useProjectsStore((s) => s.deleteProject);
  const setCurrentProject = useProjectsStore((s) => s.setCurrentProject);
  const projectLoading = useProjectsStore((s) => s.isLoading);
  const reports = useReportsStore((s) => s.reports);
  const fetchReports = useReportsStore((s) => s.fetchReports);
  const reportsLoading = useReportsStore((s) => s.isLoading);

  const [actionLoading, setActionLoading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Determine if the project is in an active (polling-worthy) state
  const isActive =
    !!currentProject && ['queued', 'processing', 'analyzing'].includes(currentProject.status);

  // Live WebSocket / polling connection — only active when project is in flight
  const { status: analysisStatus, connectionState } = useAnalysisWebSocket({
    projectId: id,
    enabled: isActive,
    onComplete: () => {
      // Refresh project + reports when analysis finishes
      if (id) {
        fetchProject(id);
        fetchReports(id);
      }
    },
  });

  // Initial data fetch — re-runs only when `id` changes
  useEffect(() => {
    if (!id) return;
    fetchProject(id);
    fetchReports(id);
    return () => {
      setCurrentProject(null);
    };
  // Actions are stable Zustand refs — omit from deps intentionally
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleTriggerAnalysis = async () => {
    if (!id) return;
    setActionLoading(true);
    try {
      await useAnalysisStore.getState().triggerAnalysis(id);
      toast.success('Analysis started');
      await fetchProject(id);
    } catch {
      toast.error('Failed to trigger analysis');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    setDeleteLoading(true);
    try {
      await deleteProject(id);
      toast.success('Project deleted');
      setShowDeleteConfirm(false);
      navigate('/projects');
    } catch {
      toast.error('Failed to delete project');
    } finally {
      setDeleteLoading(false);
    }
  };

  if (projectLoading && !currentProject) {
    return (
      <div className="animate-fade-in">
        <div className="h-8 w-48 skeleton rounded mb-4" />
        <div className="h-4 w-96 skeleton rounded mb-8" />
        <div className="grid grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 skeleton rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (!currentProject) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <IllustrationError className="w-40 h-40 mb-4" />
        <h2 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mb-2">Project not found</h2>
        <p className="text-neutral-500 dark:text-neutral-400 mb-5 max-w-xs">This project may have been deleted or you don't have access to it.</p>
        <button onClick={() => navigate('/projects')} className="btn-primary">
          Back to Projects
        </button>
      </div>
    );
  }

  const p = currentProject;
  // isActive is already computed above (drives the WS hook)
  const isCompleted = p.status === 'completed';
  const isFailed = p.status === 'failed';
  const canAnalyze = ['uploaded', 'failed'].includes(p.status);

  return (
    <div className="animate-fade-in space-y-6">
      {/* Delete confirmation modal */}
      <ConfirmDialog
        open={showDeleteConfirm}
        title="Delete Project?"
        message="This will permanently delete the project and all associated reports and analysis data. This action cannot be undone."
        confirmLabel="Delete Project"
        cancelLabel="Keep Project"
        variant="danger"
        loading={deleteLoading}
        onConfirm={handleDelete}
        onCancel={() => { if (!deleteLoading) setShowDeleteConfirm(false); }}
      />

      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <button
            onClick={() => navigate('/projects')}
            className="flex items-center gap-1 text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 mb-2 transition-colors"
          >
            <ArrowLeftIcon className="w-3.5 h-3.5" /> Back to Projects
          </button>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100">{p.name}</h1>
            <StatusBadge status={p.status} />
            <AnimatePresence>
              {isActive && <LiveIndicator state={connectionState} />}
            </AnimatePresence>
          </div>
          {p.description && <p className="text-neutral-500 dark:text-neutral-400 mt-1 text-sm">{p.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          {canAnalyze && (
            <button
              onClick={handleTriggerAnalysis}
              disabled={actionLoading}
              className="btn-primary flex items-center gap-2 disabled:opacity-60"
            >
              {actionLoading ? (
                <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              ) : (
                <CpuChipIcon className="w-4 h-4" />
              )}
              {actionLoading ? 'Starting…' : isFailed ? 'Retry Analysis' : 'Start Analysis'}
            </button>
          )}
          {isCompleted && (
            <button
              onClick={() => navigate(`/modernize/${p.id}`)}
              className="btn-primary flex items-center gap-2"
            >
              <RocketLaunchIcon className="w-4 h-4" /> Modernize
            </button>
          )}
          <button
            onClick={() => setShowDeleteConfirm(true)}
            disabled={deleteLoading}
            className="btn-danger flex items-center gap-2 disabled:opacity-60"
          >
            {deleteLoading ? (
              <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <TrashIcon className="w-4 h-4" />
            )}
            {deleteLoading ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>

      {/* Error banner */}
      {isFailed && p.error_message && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl p-3.5 flex items-start gap-2.5">
          <ExclamationTriangleIcon className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
          <div>
            <h4 className="font-medium text-red-800 dark:text-red-400 text-sm">Analysis Failed</h4>
            <p className="text-xs text-red-600 dark:text-red-300 mt-0.5">{p.error_message}</p>
          </div>
        </div>
      )}

      {/* Analysis Progress — shown while project is in an active state */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
          >
            <AnalysisProgress
              status={analysisStatus}
              connectionState={connectionState}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Project Info */}
      <div className="card p-5">
        <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 mb-3">Project Information</h3>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <InfoItem label="File" value={p.file_name || '—'} />
          <InfoItem label="Size" value={formatBytes(p.file_size)} />
          <InfoItem label="Total Files" value={p.total_files ?? '—'} />
          <InfoItem label="Created" value={formatDate(p.created_at)} />
          <InfoItem
            label="Languages"
            value={
              p.languages_detected && p.languages_detected.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {p.languages_detected.map((l) => (
                    <span key={l} className="badge badge-info">
                      {l}
                    </span>
                  ))}
                </div>
              ) : (
                '—'
              )
            }
          />
          <InfoItem
            label="Frameworks"
            value={
              p.frameworks_detected && p.frameworks_detected.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {p.frameworks_detected.map((f) => (
                    <span key={f} className="badge badge-gray">
                      {f}
                    </span>
                  ))}
                </div>
              ) : (
                '—'
              )
            }
          />
          <InfoItem label="Analysis Started" value={formatDate(p.analysis_started_at)} />
          <InfoItem label="Analysis Completed" value={formatDate(p.analysis_completed_at)} />
        </dl>
      </div>

      {/* Scores */}
      {isCompleted && (
        <div>
          <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 mb-3">Analysis Scores</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <ScoreCard label="Code Quality" value={p.code_quality_score} icon={ChartBarIcon} />
            <ScoreCard label="Security" value={p.security_score} icon={ShieldCheckIcon} />
            <ScoreCard label="Cloud Readiness" value={p.cloud_readiness_score} icon={CloudIcon} />
          </div>
        </div>
      )}

      {/* Reports */}
      <div className="card">
        <div className="px-5 py-3 border-b border-neutral-100 dark:border-dark-border flex items-center justify-between">
          <h3 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">Reports</h3>
          {isCompleted && (
            <button
              onClick={handleTriggerAnalysis}
              disabled={actionLoading}
              className="text-xs text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200 font-medium flex items-center gap-1 transition-colors"
            >
              <ArrowPathIcon className="w-4 h-4" /> Re-run Analysis
            </button>
          )}
        </div>

        {reportsLoading ? (
          <div className="p-6 text-center">
            <div className="animate-spin rounded-full h-5 w-5 border-2 border-neutral-300 border-t-neutral-700 dark:border-neutral-600 dark:border-t-neutral-300 mx-auto" />
          </div>
        ) : reports.length === 0 ? (
          <div className="p-10 text-center">
            <DocumentChartBarIcon className="w-8 h-8 text-neutral-200 dark:text-neutral-600 mx-auto mb-2.5" />
            <p className="text-neutral-500 dark:text-neutral-400 text-sm">No reports generated yet</p>
            {canAnalyze && (
              <button onClick={handleTriggerAnalysis} className="btn-primary mt-4 text-sm">
                Start Analysis
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-dark-border">
            {/* Deduplicate — show one row per unique report title/type */}
            {Array.from(
              new Map(reports.map((r) => [r.report_type + r.title, r])).values()
            ).map((r) => (
              <ReportRow key={r.id} report={r} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
