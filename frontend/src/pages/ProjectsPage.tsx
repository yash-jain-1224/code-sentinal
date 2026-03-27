/**
 * Projects listing page — card layout
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectsStore } from '@/store';
import toast from 'react-hot-toast';
import {
  MagnifyingGlassIcon,
  FunnelIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { ConfirmDialog, IllustrationEmpty, LoadingState } from '@/components/ui';
import type { Project } from '@/types';

const STATUS_OPTIONS = [
  { value: '', label: 'All Status' },
  { value: 'created', label: 'Created' },
  { value: 'uploaded', label: 'Uploaded' },
  { value: 'analyzing', label: 'Analyzing' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
];

function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { cls: string; dot: string }> = {
    completed:  { cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200', dot: 'bg-emerald-500' },
    analyzing:  { cls: 'bg-blue-50 text-blue-700 border border-blue-200',          dot: 'bg-blue-500 animate-pulse' },
    processing: { cls: 'bg-blue-50 text-blue-700 border border-blue-200',          dot: 'bg-blue-500 animate-pulse' },
    queued:     { cls: 'bg-amber-50 text-amber-700 border border-amber-200',       dot: 'bg-amber-500' },
    uploaded:   { cls: 'bg-slate-100 text-slate-500 border border-slate-200',      dot: 'bg-slate-400' },
    created:    { cls: 'bg-slate-100 text-slate-500 border border-slate-200',      dot: 'bg-slate-400' },
    failed:     { cls: 'bg-red-50 text-red-600 border border-red-200',             dot: 'bg-red-500' },
  };
  const { cls, dot } = config[status] ?? config.created;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium ${cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function ScoreMetric({ score, label }: { score: number; label: string }) {
  const color = score >= 70 ? 'text-slate-800' : score >= 40 ? 'text-amber-600' : 'text-red-500';
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className={`text-xl font-bold tabular-nums ${color}`}>{Math.round(score)}</span>
      <span className="text-[10px] font-medium text-slate-400 uppercase tracking-wider">{label}</span>
    </div>
  );
}

function ProjectAvatar({ name }: { name: string }) {
  const initials = name.slice(0, 2).toUpperCase();
  return (
    <div className="w-10 h-10 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-bold text-slate-500 shrink-0 select-none">
      {initials}
    </div>
  );
}

function ProjectCard({
  project,
  formatSize,
  onOpen,
  onDelete,
}: {
  project: Project;
  formatSize: (b: number | null) => string;
  onOpen: () => void;
  onDelete: (e: React.MouseEvent) => void;
}) {
  const hasScores =
    project.status === 'completed' &&
    (project.code_quality_score !== null ||
      project.security_score !== null ||
      project.cloud_readiness_score !== null);

  return (
    <div
      onClick={onOpen}
      className="bg-white rounded-xl border border-slate-200 shadow-none hover:shadow-md hover:border-slate-300 transition-all duration-150 cursor-pointer group flex flex-col"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <ProjectAvatar name={project.name} />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 truncate leading-snug group-hover:text-blue-600 transition-colors">
              {project.name}
            </h3>
            <p className="text-xs text-slate-400 truncate mt-0.5 max-w-[160px]">
              {project.file_name || 'No file uploaded'}
            </p>
          </div>
        </div>
        <StatusBadge status={project.status} />
      </div>

      {/* Scores row — only for completed */}
      {hasScores ? (
        <div className="flex items-center divide-x divide-slate-100 border-t border-slate-100 mx-0">
          {project.code_quality_score !== null && (
            <div className="flex-1 py-4 flex justify-center">
              <ScoreMetric score={project.code_quality_score} label="Quality" />
            </div>
          )}
          {project.security_score !== null && (
            <div className="flex-1 py-4 flex justify-center">
              <ScoreMetric score={project.security_score} label="Security" />
            </div>
          )}
          {project.cloud_readiness_score !== null && (
            <div className="flex-1 py-4 flex justify-center">
              <ScoreMetric score={project.cloud_readiness_score} label="Cloud" />
            </div>
          )}
        </div>
      ) : (
        <div className="border-t border-slate-100 mx-0 py-4 px-5 flex items-center gap-1.5 min-h-[56px]">
          {project.file_size ? (
            <span className="text-xs text-slate-400">{formatSize(project.file_size)}</span>
          ) : (
            <span className="text-xs text-slate-300 italic">No data yet</span>
          )}
        </div>
      )}

      {/* Meta + footer */}
      <div className="border-t border-slate-100 px-5 py-3 flex items-center justify-between gap-3 mt-auto">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {hasScores && project.file_size && (
            <span className="text-xs text-slate-400">{formatSize(project.file_size)}</span>
          )}
          {project.total_files ? (
            <span className="text-xs text-slate-400">{project.total_files} files</span>
          ) : null}
          {project.languages_detected && project.languages_detected.length > 0 &&
            project.languages_detected.slice(0, 2).map((lang) => (
              <span key={lang} className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-slate-600 border border-slate-200">
                {lang}
              </span>
            ))
          }
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[11px] text-slate-400 mr-1">
            {new Date(project.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </span>
          <button
            onClick={(e) => { e.stopPropagation(); onOpen(); }}
            className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
          >
            View
          </button>
          <button
            onClick={onDelete}
            className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-100 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
            title="Delete project"
          >
            <TrashIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ProjectsPage() {
  const projects = useProjectsStore((s) => s.projects);
  const total = useProjectsStore((s) => s.total);
  const isLoading = useProjectsStore((s) => s.isLoading);
  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const deleteProject = useProjectsStore((s) => s.deleteProject);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const navigate = useNavigate();

  // Confirmation modal state
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    fetchProjects(page, search || undefined, statusFilter || undefined);
  // fetchProjects is a stable Zustand action ref — omit from deps intentionally
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, statusFilter]);

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setConfirmId(id);
  };

  const handleConfirmDelete = async () => {
    if (!confirmId) return;
    const id = confirmId;
    setDeletingId(id);
    try {
      await deleteProject(id);
      toast.success('Project deleted');
      setConfirmId(null);
    } catch {
      toast.error('Failed to delete project');
    } finally {
      setDeletingId(null);
      setConfirmId(null);
    }
  };

  const formatSize = (bytes: number | null) => {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="animate-fade-in">
      <ConfirmDialog
        open={confirmId !== null}
        title="Delete Project?"
        message="This will permanently delete the project and all associated reports and analysis data. This action cannot be undone."
        confirmLabel="Delete Project"
        cancelLabel="Keep Project"
        variant="danger"
        loading={deletingId !== null}
        onConfirm={handleConfirmDelete}
        onCancel={() => { if (!deletingId) setConfirmId(null); }}
      />

      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Projects</h1>
          <p className="text-slate-500 mt-2">{total} total project{total !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={() => navigate('/upload')} className="btn-primary shadow-md shadow-primary-500/20 hover:shadow-lg hover:shadow-primary-500/30 transition-all duration-300">
          + New Project
        </button>
      </div>

      {/* Filters */}
      <div className="flex gap-4 mb-8">
        <div className="relative flex-1 max-w-md">
          <MagnifyingGlassIcon className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search projects by name..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="input pl-11 bg-white border-slate-200/80 shadow-sm focus:border-primary-400 focus:ring-primary-400/20 transition-all placeholder:text-slate-400 h-11"
          />
        </div>
        <div className="relative w-48">
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            className="input w-full bg-white border-slate-200/80 shadow-sm focus:border-primary-400 focus:ring-primary-400/20 appearance-none h-11 pl-4 pr-10 text-slate-700 font-medium"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <FunnelIcon className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* Projects Grid */}
      {isLoading ? (
        <LoadingState message="Loading projects…" />
      ) : projects.length === 0 ? (
        <div className="bg-white rounded-2xl p-16 flex flex-col items-center text-center border border-slate-200/60 shadow-sm">
          <IllustrationEmpty className="w-44 h-44 mb-6" />
          <h3 className="text-xl font-bold text-slate-900 mb-2">No projects found</h3>
          <p className="text-slate-500 mb-6 max-w-sm text-sm">
            {search || statusFilter ? 'Try adjusting your filters or search query.' : 'Upload a ZIP file to create your first project.'}
          </p>
          {!search && !statusFilter && (
            <button onClick={() => navigate('/upload')} className="btn-primary shadow-md shadow-primary-500/20">Upload Code</button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              formatSize={formatSize}
              onOpen={() => navigate(`/projects/${project.id}`)}
              onDelete={(e) => handleDelete(e, project.id.toString())}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > 20 && (
        <div className="flex items-center justify-center gap-2 mt-8">
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page === 1}
            className="btn-secondary text-sm"
          >
            Previous
          </button>
          <span className="text-sm text-slate-600">
            Page {page} of {Math.ceil(total / 20)}
          </span>
          <button
            onClick={() => setPage(page + 1)}
            disabled={page * 20 >= total}
            className="btn-secondary text-sm"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
