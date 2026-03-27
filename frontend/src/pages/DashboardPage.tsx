/**
 * Dashboard page with stats overview and recent projects
 */
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectsStore } from '@/store';
import {
  FolderIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  DocumentChartBarIcon,
  ChartBarIcon,
  ShieldCheckIcon,
  CloudIcon,
} from '@heroicons/react/24/outline';
import type { DashboardStats, Project } from '@/types';

function ScoreGauge({ label, value, icon: Icon }: { label: string; value: number | null; icon: React.ElementType }) {
  const score = value ?? 0;
  const color = score >= 70 ? 'text-green-600 dark:text-green-400' : score >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400';
  const bar = score >= 70 ? 'bg-green-500' : score >= 40 ? 'bg-amber-500' : 'bg-red-500';
  
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 mb-2">
        <Icon className={`w-4 h-4 ${color}`} />
        <span className="text-sm font-medium text-surface-500">{label}</span>
      </div>
      <div className={`text-2xl font-bold ${color}`}>
        {value !== null ? Math.round(value) : '—'}
      </div>
      <div className="text-xs text-surface-400 mt-0.5">out of 100</div>
      <div className="mt-2.5 h-1.5 bg-surface-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${bar}`}
          style={{ width: `${Math.min(score, 100)}%` }}
        />
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    completed: 'badge-success',
    analyzing: 'badge-info',
    processing: 'badge-info',
    queued: 'badge-warning',
    uploaded: 'badge-gray',
    created: 'badge-gray',
    failed: 'badge-danger',
  };

  return (
    <span className={`badge ${styles[status] || 'badge-gray'}`}>
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

function ProjectRow({ project }: { project: Project }) {
  const navigate = useNavigate();

  return (
    <tr
      className="hover:bg-surface-100 cursor-pointer transition-colors duration-150"
      onClick={() => navigate(`/projects/${project.id}`)}
    >
      <td className="px-4 py-2.5">
        <div className="font-medium text-surface-900">{project.name}</div>
        <div className="text-xs text-surface-400">{project.file_name || 'No file uploaded'}</div>
      </td>
      <td className="px-4 py-2.5">
        <StatusBadge status={project.status} />
      </td>
      <td className="px-4 py-2.5 text-sm text-surface-500">
        {project.languages_detected?.slice(0, 3).join(', ') || '—'}
      </td>
      <td className="px-4 py-2.5">
        <div className="flex items-center gap-3 text-sm">
          {project.code_quality_score !== null && (
            <span className={project.code_quality_score >= 70 ? 'text-green-600 dark:text-green-400' : project.code_quality_score >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}>
              Q: {Math.round(project.code_quality_score)}
            </span>
          )}
          {project.security_score !== null && (
            <span className={project.security_score >= 70 ? 'text-green-600 dark:text-green-400' : project.security_score >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}>
              S: {Math.round(project.security_score)}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-2.5 text-sm text-surface-400">
        {new Date(project.created_at).toLocaleDateString()}
      </td>
    </tr>
  );
}

export default function DashboardPage() {
  const projects = useProjectsStore((s) => s.projects);
  const stats = useProjectsStore((s) => s.stats);
  const isLoading = useProjectsStore((s) => s.isLoading);
  const fetchProjects = useProjectsStore((s) => s.fetchProjects);
  const fetchStats = useProjectsStore((s) => s.fetchStats);
  const navigate = useNavigate();
  const fetched = useRef(false);

  useEffect(() => {
    if (fetched.current) return;
    fetched.current = true;
    fetchProjects();
    fetchStats();
  }, []); // actions are stable Zustand refs

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-surface-900">Dashboard</h1>
          <p className="text-surface-500 mt-0.5">Overview of your code analysis projects</p>
        </div>
        <button onClick={() => navigate('/upload')} className="btn-primary">
          + New Analysis
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <FolderIcon className="w-4 h-4 text-surface-500" />
            <span className="text-sm font-medium text-surface-500">Total Projects</span>
          </div>
          <div className="text-2xl font-bold text-surface-900">{stats?.total_projects ?? 0}</div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            <span className="text-sm font-medium text-surface-500">Completed</span>
          </div>
          <div className="text-2xl font-bold text-green-600 dark:text-green-400">{stats?.projects_completed ?? 0}</div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <ClockIcon className="w-4 h-4 text-amber-500" />
            <span className="text-sm font-medium text-surface-500">In Progress</span>
          </div>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{stats?.projects_in_progress ?? 0}</div>
        </div>
        <div className="card p-4">
          <div className="flex items-center gap-2 mb-1.5">
            <DocumentChartBarIcon className="w-4 h-4 text-surface-500" />
            <span className="text-sm font-medium text-surface-500">Reports</span>
          </div>
          <div className="text-2xl font-bold text-surface-900">{stats?.total_reports ?? 0}</div>
        </div>
      </div>

      {/* Average Scores */}
      {stats && (stats.avg_quality_score || stats.avg_security_score || stats.avg_cloud_readiness) && (
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-surface-900 mb-3">Average Scores</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <ScoreGauge label="Code Quality" value={stats.avg_quality_score} icon={ChartBarIcon} />
            <ScoreGauge label="Security" value={stats.avg_security_score} icon={ShieldCheckIcon} />
            <ScoreGauge label="Cloud Readiness" value={stats.avg_cloud_readiness} icon={CloudIcon} />
          </div>
        </div>
      )}

      {/* Recent Projects */}
      <div className="card">
        <div className="px-5 py-3 border-b border-surface-200 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-surface-900">Recent Projects</h2>
          <button onClick={() => navigate('/projects')} className="text-sm text-surface-500 hover:text-surface-900 font-medium transition-colors">
            View All →
          </button>
        </div>
        
        {isLoading ? (
          <div className="p-6">
            <div className="space-y-3">
              {[1,2,3].map(i => <div key={i} className="h-10 skeleton rounded" />)}
            </div>
          </div>
        ) : projects.length === 0 ? (
          <div className="p-10 text-center">
            <FolderIcon className="w-10 h-10 text-surface-300 mx-auto mb-3" />
            <h3 className="text-lg font-medium text-surface-900 mb-1.5">No projects yet</h3>
            <p className="text-surface-500 mb-4 text-sm">Upload a ZIP file to get started with your first analysis</p>
            <button onClick={() => navigate('/upload')} className="btn-primary">
              Upload Code
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="sticky top-0 bg-surface-0">
                <tr className="border-b border-surface-200">
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-surface-400 uppercase tracking-wider">Project</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-surface-400 uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-surface-400 uppercase tracking-wider">Languages</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-surface-400 uppercase tracking-wider">Scores</th>
                  <th className="text-left px-4 py-2.5 text-xs font-medium text-surface-400 uppercase tracking-wider">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {projects.slice(0, 10).map((project) => (
                  <ProjectRow key={project.id} project={project} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
