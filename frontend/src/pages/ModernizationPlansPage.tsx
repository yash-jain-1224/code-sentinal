/**
 * ModernizationPlansPage — Lists all existing modernization plans for a project.
 * Accessed via "View Existing Plans" from ModernizationPage.
 */
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProjectsStore } from '@/store';
import { api } from '@/services/api';
import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import {
  ArrowLeftIcon,
  RocketLaunchIcon,
  PlusIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  EyeIcon,
  CalendarDaysIcon,
  CloudIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import type { ModernizationPlan } from '@/types';

// ─── Constants ─────────────────────────────────────────

const TRANSFORMATION_LABELS: Record<string, string> = {
  lift_and_shift: 'Lift & Shift',
  replatform: 'Replatform',
  refactor_microservices: 'Refactor to Microservices',
  cloud_native: 'Cloud-Native Rebuild',
};

const CLOUD_LABELS: Record<string, string> = {
  azure: 'Microsoft Azure',
  aws: 'Amazon Web Services',
  gcp: 'Google Cloud Platform',
  microsoft_ecosystem: 'Microsoft Ecosystem (.NET / M365)',
};

const CLOUD_BADGE_COLOURS: Record<string, string> = {
  azure: 'bg-blue-100 text-blue-700',
  aws: 'bg-orange-100 text-orange-700',
  gcp: 'bg-green-100 text-green-700',
  microsoft_ecosystem: 'bg-indigo-100 text-indigo-700',
};

const TRANSFORMATION_COLOURS: Record<string, string> = {
  lift_and_shift: 'bg-emerald-100 text-emerald-700',
  replatform: 'bg-blue-100 text-blue-700',
  refactor_microservices: 'bg-purple-100 text-purple-700',
  cloud_native: 'bg-orange-100 text-orange-700',
};

// ─── Status Badge ───────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { colour: string; icon: React.ElementType; label: string }> = {
    completed: {
      colour: 'bg-green-100 text-green-700',
      icon: CheckCircleIcon,
      label: 'Completed',
    },
    in_progress: {
      colour: 'bg-blue-100 text-blue-700',
      icon: ArrowPathIcon,
      label: 'In Progress',
    },
    pending: {
      colour: 'bg-yellow-100 text-yellow-700',
      icon: ClockIcon,
      label: 'Pending',
    },
    failed: {
      colour: 'bg-red-100 text-red-700',
      icon: XCircleIcon,
      label: 'Failed',
    },
  };
  const cfg = map[status] ?? { colour: 'bg-gray-100 text-gray-700', icon: ClockIcon, label: status };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.colour}`}>
      <Icon className={`w-3.5 h-3.5 ${status === 'in_progress' ? 'animate-spin' : ''}`} />
      {cfg.label}
    </span>
  );
}

// ─── Plan Card ──────────────────────────────────────────

function PlanCard({
  plan,
  onView,
}: {
  plan: ModernizationPlan;
  onView: (plan: ModernizationPlan) => void;
}) {
  const createdAt = new Date(plan.created_at);
  const completedAt = plan.completed_at ? new Date(plan.completed_at) : null;

  const hasExecutive = !!plan.executive_overview;
  const stepCount = plan.migration_steps?.length ?? 0;
  const fileCount = plan.file_level_changes?.length ?? 0;
  const riskCount = plan.risks_and_mitigation?.length ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow overflow-hidden"
    >
      {/* Card header */}
      <div className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-white flex items-start justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary-100 text-primary-700 flex items-center justify-center flex-shrink-0 mt-0.5">
            <RocketLaunchIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-gray-900 text-sm leading-tight truncate">
              {TRANSFORMATION_LABELS[plan.transformation_type] ?? plan.transformation_type}
            </h3>
            <p className="text-xs text-gray-400 mt-0.5 truncate">
              {CLOUD_LABELS[plan.target_cloud] ?? plan.target_cloud}
            </p>
          </div>
        </div>
        <StatusBadge status={plan.status} />
      </div>

      {/* Card body */}
      <div className="px-6 py-4 space-y-4">
        {/* Tags */}
        <div className="flex flex-wrap gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
              TRANSFORMATION_COLOURS[plan.transformation_type] ?? 'bg-gray-100 text-gray-600'
            }`}
          >
            <WrenchScrewdriverIcon className="w-3 h-3" />
            {TRANSFORMATION_LABELS[plan.transformation_type] ?? plan.transformation_type}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
              CLOUD_BADGE_COLOURS[plan.target_cloud] ?? 'bg-gray-100 text-gray-600'
            }`}
          >
            <CloudIcon className="w-3 h-3" />
            {plan.target_cloud.toUpperCase()}
          </span>
        </div>

        {/* Stats */}
        {plan.status === 'completed' && (
          <div className="grid grid-cols-3 gap-3">
            <div className="text-center rounded-lg bg-gray-50 py-2 px-1">
              <p className="text-base font-bold text-primary-700">{stepCount}</p>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">Steps</p>
            </div>
            <div className="text-center rounded-lg bg-gray-50 py-2 px-1">
              <p className="text-base font-bold text-blue-700">{fileCount}</p>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">Files</p>
            </div>
            <div className="text-center rounded-lg bg-gray-50 py-2 px-1">
              <p className="text-base font-bold text-orange-700">{riskCount}</p>
              <p className="text-[10px] text-gray-400 uppercase tracking-wide">Risks</p>
            </div>
          </div>
        )}

        {/* Executive overview snippet */}
        {hasExecutive && plan.executive_overview?.strategy_rationale && (
          <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">
            {plan.executive_overview.strategy_rationale}
          </p>
        )}

        {/* Timeline estimate */}
        {plan.timeline_estimate?.total_duration && (
          <div className="flex items-center gap-1.5 text-xs text-gray-500">
            <ClockIcon className="w-3.5 h-3.5 text-gray-400" />
            <span>
              Estimated duration:{' '}
              <strong className="text-gray-700">{plan.timeline_estimate.total_duration}</strong>
            </span>
          </div>
        )}

        {/* Dates */}
        <div className="flex flex-col gap-1 text-xs text-gray-400">
          <div className="flex items-center gap-1.5">
            <CalendarDaysIcon className="w-3.5 h-3.5" />
            <span>Created {createdAt.toLocaleDateString()}</span>
          </div>
          {completedAt && (
            <div className="flex items-center gap-1.5">
              <CheckCircleIcon className="w-3.5 h-3.5 text-green-400" />
              <span>Completed {completedAt.toLocaleDateString()}</span>
            </div>
          )}
        </div>
      </div>

      {/* Card footer */}
      <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-3">
        {plan.status === 'completed' ? (
          <button
            onClick={() => onView(plan)}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-sm font-medium bg-primary-600 text-white hover:bg-primary-700 transition-colors"
          >
            <EyeIcon className="w-4 h-4" />
            View Full Plan
          </button>
        ) : plan.status === 'in_progress' || plan.status === 'pending' ? (
          <div className="flex items-center gap-1.5 text-xs text-blue-600">
            <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
            Generating…
          </div>
        ) : (
          <span className="text-xs text-red-500">Plan generation failed</span>
        )}
        <span className="text-[11px] text-gray-400 font-mono truncate max-w-[120px]">
          {plan.id.slice(0, 8)}…
        </span>
      </div>
    </motion.div>
  );
}

// ─── Empty State ────────────────────────────────────────

function EmptyState({ onNewPlan }: { onNewPlan: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-5">
      <div className="w-20 h-20 rounded-2xl bg-primary-50 flex items-center justify-center">
        <RocketLaunchIcon className="w-10 h-10 text-primary-400" />
      </div>
      <div className="text-center">
        <h3 className="text-lg font-semibold text-gray-800 mb-1">No modernization plans yet</h3>
        <p className="text-sm text-gray-500 max-w-sm">
          Start the wizard to generate your first AI-powered modernization plan for this project.
        </p>
      </div>
      <button
        onClick={onNewPlan}
        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 transition-colors shadow-sm"
      >
        <PlusIcon className="w-4 h-4" />
        Create First Plan
      </button>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────

export default function ModernizationPlansPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { currentProject, fetchProject } = useProjectsStore();

  const [plans, setPlans] = useState<ModernizationPlan[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch project info + plans
  useEffect(() => {
    if (!projectId) return;
    fetchProject(projectId);
    api
      .getModernizationPlans(projectId)
      .then((res) => {
        setPlans(res.plans);
        setLoading(false);
      })
      .catch(() => {
        toast.error('Failed to load modernization plans');
        setLoading(false);
      });
  }, [projectId]);

  const handleView = (plan: ModernizationPlan) => {
    navigate(`/modernize/${projectId}/plan/${plan.id}`);
  };

  const handleNewPlan = () => {
    navigate(`/modernize/${projectId}`);
  };

  const project = currentProject;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(projectId ? `/projects/${projectId}` : '/projects')}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
            title="Back to project"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <RocketLaunchIcon className="w-7 h-7 text-primary-600" />
              Modernization Plans
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {project ? project.name : 'Loading…'} — All generated plans
            </p>
          </div>
        </div>
        <button
          onClick={handleNewPlan}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 transition-colors shadow-sm"
        >
          <PlusIcon className="w-4 h-4" />
          New Plan
        </button>
      </div>

      {/* Content */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-gray-100 shadow-sm animate-pulse overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-gray-100 bg-gray-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gray-200" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-gray-200 rounded w-2/3" />
                    <div className="h-3 bg-gray-200 rounded w-1/2" />
                  </div>
                </div>
              </div>
              <div className="px-6 py-4 space-y-3">
                <div className="h-3 bg-gray-200 rounded w-full" />
                <div className="h-3 bg-gray-200 rounded w-4/5" />
                <div className="h-3 bg-gray-200 rounded w-3/4" />
              </div>
            </div>
          ))}
        </div>
      ) : plans.length === 0 ? (
        <EmptyState onNewPlan={handleNewPlan} />
      ) : (
        <>
          <p className="text-sm text-gray-500">
            {plans.length} plan{plans.length !== 1 ? 's' : ''} found
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} onView={handleView} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
