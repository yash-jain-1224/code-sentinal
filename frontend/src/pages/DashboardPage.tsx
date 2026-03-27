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
  const color = score >= 70 ? 'text-green-500' : score >= 40 ? 'text-yellow-500' : 'text-red-500';
  const bgColor = score >= 70 ? 'bg-green-50' : score >= 40 ? 'bg-yellow-50' : 'bg-red-50';
  
  return (
    <div className={`card p-5 ${bgColor}`}>
      <div className="flex items-center gap-3 mb-3">
        <Icon className={`w-5 h-5 ${color}`} />
        <span className="text-sm font-medium text-gray-600">{label}</span>
      </div>
      <div className={`text-3xl font-bold ${color}`}>
        {value !== null ? Math.round(value) : '—'}
      </div>
      <div className="text-xs text-gray-500 mt-1">out of 100</div>
      <div className="mt-3 h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            score >= 70 ? 'bg-green-500' : score >= 40 ? 'bg-yellow-500' : 'bg-red-500'
          }`}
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
      className="hover:bg-gray-50 cursor-pointer transition-colors"
      onClick={() => navigate(`/projects/${project.id}`)}
    >
      <td className="px-4 py-3">
        <div className="font-medium text-gray-900">{project.name}</div>
        <div className="text-xs text-gray-500">{project.file_name || 'No file uploaded'}</div>
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={project.status} />
      </td>
      <td className="px-4 py-3 text-sm text-gray-600">
        {project.languages_detected?.slice(0, 3).join(', ') || '—'}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-4 text-sm">
          {project.code_quality_score !== null && (
            <span className={project.code_quality_score >= 70 ? 'text-green-600' : project.code_quality_score >= 40 ? 'text-yellow-600' : 'text-red-600'}>
              Q: {Math.round(project.code_quality_score)}
            </span>
          )}
          {project.security_score !== null && (
            <span className={project.security_score >= 70 ? 'text-green-600' : project.security_score >= 40 ? 'text-yellow-600' : 'text-red-600'}>
              S: {Math.round(project.security_score)}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-sm text-gray-500">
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
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-500 mt-1">Overview of your code analysis projects</p>
        </div>
        <button onClick={() => navigate('/upload')} className="btn-primary">
          + New Analysis
        </button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <FolderIcon className="w-5 h-5 text-primary-500" />
            <span className="text-sm font-medium text-gray-600">Total Projects</span>
          </div>
          <div className="text-3xl font-bold text-gray-900">{stats?.total_projects ?? 0}</div>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <CheckCircleIcon className="w-5 h-5 text-green-500" />
            <span className="text-sm font-medium text-gray-600">Completed</span>
          </div>
          <div className="text-3xl font-bold text-green-600">{stats?.projects_completed ?? 0}</div>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <ClockIcon className="w-5 h-5 text-yellow-500" />
            <span className="text-sm font-medium text-gray-600">In Progress</span>
          </div>
          <div className="text-3xl font-bold text-yellow-600">{stats?.projects_in_progress ?? 0}</div>
        </div>
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-2">
            <DocumentChartBarIcon className="w-5 h-5 text-purple-500" />
            <span className="text-sm font-medium text-gray-600">Reports</span>
          </div>
          <div className="text-3xl font-bold text-purple-600">{stats?.total_reports ?? 0}</div>
        </div>
      </div>

      {/* Average Scores */}
      {stats && (stats.avg_quality_score || stats.avg_security_score || stats.avg_cloud_readiness) && (
        <div className="mb-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Average Scores</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <ScoreGauge label="Code Quality" value={stats.avg_quality_score} icon={ChartBarIcon} />
            <ScoreGauge label="Security" value={stats.avg_security_score} icon={ShieldCheckIcon} />
            <ScoreGauge label="Cloud Readiness" value={stats.avg_cloud_readiness} icon={CloudIcon} />
          </div>
        </div>
      )}

      {/* Recent Projects */}
      <div className="card">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">Recent Projects</h2>
          <button onClick={() => navigate('/projects')} className="text-sm text-primary-600 hover:text-primary-700 font-medium">
            View All →
          </button>
        </div>
        
        {isLoading ? (
          <div className="p-8 text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent mx-auto" />
          </div>
        ) : projects.length === 0 ? (
          <div className="p-12 text-center">
            <FolderIcon className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">No projects yet</h3>
            <p className="text-gray-500 mb-4">Upload a ZIP file to get started with your first analysis</p>
            <button onClick={() => navigate('/upload')} className="btn-primary">
              Upload Code
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Project</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Languages</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Scores</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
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
