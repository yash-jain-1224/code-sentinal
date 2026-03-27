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
      colour: 'badge-success',
      icon: CheckCircleIcon,
      label: 'Completed',
    },
    in_progress: {
      colour: 'badge-info',
      icon: ArrowPathIcon,
      label: 'In Progress',
    },
    pending: {
      colour: 'badge-warning',
      icon: ClockIcon,
      label: 'Pending',
    },
    failed: {
      colour: 'badge-danger',
      icon: XCircleIcon,
      label: 'Failed',
    },
  };
  const cfg = map[status] ?? { colour: 'badge-gray', icon: ClockIcon, label: status };
  const Icon = cfg.icon;
  return (
    <span className={`badge ${cfg.colour} flex items-center gap-1`}>
      <Icon className={`w-3 h-3 ${status === 'in_progress' ? 'animate-spin' : ''}`} />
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
      className="card hover:shadow-sm transition-shadow overflow-hidden"
    >
      {/* Card header */}
      <div className="px-5 py-3 border-b border-neutral-100 dark:border-dark-border bg-neutral-50/50 dark:bg-dark-secondary/50 flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-neutral-100 dark:bg-dark-tertiary text-neutral-700 dark:text-neutral-300 flex items-center justify-center flex-shrink-0 mt-0.5">
            <RocketLaunchIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 text-xs leading-tight truncate">
              {TRANSFORMATION_LABELS[plan.transformation_type] ?? plan.transformation_type}
            </h3>
            <p className="text-xxs text-neutral-400 dark:text-neutral-500 mt-0.5 truncate">
              {CLOUD_LABELS[plan.target_cloud] ?? plan.target_cloud}
            </p>
          </div>
        </div>
        <StatusBadge status={plan.status} />
      </div>

      {/* Card body */}
      <div className="px-5 py-3.5 space-y-3">
        {/* Tags */}
        <div className="flex flex-wrap gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
              TRANSFORMATION_COLOURS[plan.transformation_type] ?? 'bg-neutral-100 text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <WrenchScrewdriverIcon className="w-3 h-3" />
            {TRANSFORMATION_LABELS[plan.transformation_type] ?? plan.transformation_type}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
              CLOUD_BADGE_COLOURS[plan.target_cloud] ?? 'bg-neutral-100 text-neutral-600 dark:text-neutral-400'
            }`}
          >
            <CloudIcon className="w-3 h-3" />
            {plan.target_cloud.toUpperCase()}
          </span>
        </div>

        {/* Stats */}
        {plan.status === 'completed' && (
          <div className="grid grid-cols-3 gap-2">
            <div className="text-center rounded-lg bg-neutral-50 dark:bg-dark-tertiary py-1.5 px-1">
              <p className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{stepCount}</p>
              <p className="text-xxs text-neutral-400 dark:text-neutral-500 uppercase tracking-wide">Steps</p>
            </div>
            <div className="text-center rounded-lg bg-neutral-50 dark:bg-dark-tertiary py-1.5 px-1">
              <p className="text-sm font-bold text-blue-700 dark:text-blue-400">{fileCount}</p>
              <p className="text-xxs text-neutral-400 dark:text-neutral-500 uppercase tracking-wide">Files</p>
            </div>
            <div className="text-center rounded-lg bg-neutral-50 dark:bg-dark-tertiary py-1.5 px-1">
              <p className="text-sm font-bold text-orange-700 dark:text-orange-400">{riskCount}</p>
              <p className="text-xxs text-neutral-400 dark:text-neutral-500 uppercase tracking-wide">Risks</p>
            </div>
          </div>
        )}

        {/* Executive overview snippet */}
        {hasExecutive && plan.executive_overview?.strategy_rationale && (
          <p className="text-xs text-neutral-500 dark:text-neutral-400 line-clamp-2 leading-relaxed">
            {plan.executive_overview.strategy_rationale}
          </p>
        )}

        {/* Timeline estimate */}
        {plan.timeline_estimate?.total_duration && (
          <div className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            <ClockIcon className="w-3.5 h-3.5 text-neutral-400 dark:text-neutral-500" />
            <span>
              Estimated duration:{' '}
              <strong className="text-neutral-700 dark:text-neutral-300">{plan.timeline_estimate.total_duration}</strong>
            </span>
          </div>
        )}

        {/* Dates */}
        <div className="flex flex-col gap-1 text-xs text-neutral-400 dark:text-neutral-500">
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
      <div className="px-5 py-2.5 border-t border-neutral-100 dark:border-dark-border bg-neutral-50/50 dark:bg-dark-secondary/50 flex items-center justify-between gap-3">
        {plan.status === 'completed' ? (
          <button
            onClick={() => onView(plan)}
            className="btn-primary flex items-center gap-1.5 text-xs py-1.5 px-3"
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
        <span className="text-xxs text-neutral-400 dark:text-neutral-500 font-mono truncate max-w-[100px]">
          {plan.id.slice(0, 8)}…
        </span>
      </div>
    </motion.div>
  );
}

// ─── Empty State ────────────────────────────────────────

function EmptyState({ onNewPlan }: { onNewPlan: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-4">
      <div className="w-16 h-16 rounded-2xl bg-neutral-50 dark:bg-dark-tertiary flex items-center justify-center">
        <RocketLaunchIcon className="w-8 h-8 text-neutral-300 dark:text-neutral-600" />
      </div>
      <div className="text-center">
        <h3 className="text-base font-semibold text-neutral-800 dark:text-neutral-200 mb-1">No modernization plans yet</h3>
        <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm">
          Start the wizard to generate your first AI-powered modernization plan for this project.
        </p>
      </div>
      <button
        onClick={onNewPlan}
        className="btn-primary flex items-center gap-1.5"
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
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(projectId ? `/projects/${projectId}` : '/projects')}
            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-dark-hover transition-colors"
            title="Back to project"
          >
            <ArrowLeftIcon className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <RocketLaunchIcon className="w-5 h-5 text-neutral-400 dark:text-neutral-500" />
              Modernization Plans
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {project ? project.name : 'Loading…'} — All generated plans
            </p>
          </div>
        </div>
        <button
          onClick={handleNewPlan}
          className="btn-primary flex items-center gap-1.5"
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
              className="bg-white rounded-2xl border border-neutral-100 shadow-sm animate-pulse overflow-hidden"
            >
              <div className="px-6 py-4 border-b border-neutral-100 bg-neutral-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-neutral-200" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 bg-neutral-200 rounded w-2/3" />
                    <div className="h-3 bg-neutral-200 rounded w-1/2" />
                  </div>
                </div>
              </div>
              <div className="px-6 py-4 space-y-3">
                <div className="h-3 bg-neutral-200 rounded w-full" />
                <div className="h-3 bg-neutral-200 rounded w-4/5" />
                <div className="h-3 bg-neutral-200 rounded w-3/4" />
              </div>
            </div>
          ))}
        </div>
      ) : plans.length === 0 ? (
        <EmptyState onNewPlan={handleNewPlan} />
      ) : (
        <>
          <p className="text-sm text-neutral-500 dark:text-neutral-400">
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
