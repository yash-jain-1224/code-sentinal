/**
 * Modernization Page — wizard-style page for transformation type selection
 * and triggering modernization planning.
 * Plans are viewed on the dedicated ModernizationPlanPage.
 */
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useProjectsStore } from '@/store';
import { api } from '@/services/api';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { useModernizationWebSocket } from '@/hooks';
import {
  ArrowLeftIcon,
  RocketLaunchIcon,
  CloudIcon,
  CpuChipIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ChevronRightIcon,
  ServerStackIcon,
  ArrowsRightLeftIcon,
  WrenchScrewdriverIcon,
  BoltIcon,
  DocumentTextIcon,
  ArrowUpIcon,
  ListBulletIcon,
  ExclamationTriangleIcon,
  EyeIcon,
} from '@heroicons/react/24/outline';
import type {
  TransformationType,
  CloudProvider,
  ModernizationPlan,
} from '@/types';

// ─── Constants ─────────────────────────────────────────

const TRANSFORMATION_OPTIONS: {
  value: TransformationType;
  label: string;
  description: string;
  icon: React.ElementType;
  effort: string;
  risk: string;
}[] = [
  {
    value: 'lift_and_shift',
    label: 'Lift & Shift',
    description:
      'Move the application as-is to the cloud with minimal changes. Fastest migration path with lowest risk.',
    icon: ArrowUpIcon,
    effort: 'Low',
    risk: 'Low',
  },
  {
    value: 'replatform',
    label: 'Replatform',
    description:
      'Make targeted optimizations during migration — swap databases, use managed services, but keep core architecture.',
    icon: ArrowsRightLeftIcon,
    effort: 'Medium',
    risk: 'Medium',
  },
  {
    value: 'refactor_microservices',
    label: 'Refactor to Microservices',
    description:
      'Decompose the monolith into independent microservices for scalability, resilience, and team autonomy.',
    icon: WrenchScrewdriverIcon,
    effort: 'High',
    risk: 'High',
  },
  {
    value: 'cloud_native',
    label: 'Cloud-Native Rebuild',
    description:
      'Rebuild using cloud-native patterns — serverless, event-driven, containers — for maximum cloud value.',
    icon: BoltIcon,
    effort: 'Very High',
    risk: 'Very High',
  },
];

const CLOUD_OPTIONS: {
  value: CloudProvider;
  label: string;
  badge: string;
}[] = [
  { value: 'azure', label: 'Microsoft Azure', badge: 'Azure' },
  { value: 'aws', label: 'Amazon Web Services', badge: 'AWS' },
  { value: 'gcp', label: 'Google Cloud Platform', badge: 'GCP' },
  { value: 'microsoft_ecosystem', label: 'Microsoft Ecosystem', badge: '.NET / M365' },
];

const WIZARD_STEPS = ['Select Strategy', 'Choose Cloud', 'Review & Launch'];

// ─── Status badge ──────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    completed: 'badge-success',
    in_progress: 'badge-info',
    pending: 'badge-warning',
    failed: 'badge-danger',
  };
  return (
    <span className={`badge ${map[status] || 'badge-gray'}`}>
      {status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
    </span>
  );
}

// ─── Main Component ────────────────────────────────────

export default function ModernizationPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { currentProject, fetchProject } = useProjectsStore();

  const [wizardStep, setWizardStep] = useState(0);
  const [selectedTransformation, setSelectedTransformation] =
    useState<TransformationType | null>(null);
  const [selectedCloud, setSelectedCloud] = useState<CloudProvider | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  // Existing plans fetched when project loads — used to warn about duplicates
  const [existingPlans, setExistingPlans] = useState<ModernizationPlan[]>([]);

  // Live WebSocket subscription — only active while generating
  useModernizationWebSocket({
    projectId,
    enabled: generating,
    onComplete: (payload) => {
      setGenerating(false);
      if (payload.status === 'completed' && payload.plan_id) {
        toast.success('Modernization plan is ready!');
        navigate(`/modernize/${projectId}/plan/${payload.plan_id}`);
      } else if (payload.status === 'failed') {
        const msg = payload.error_message || 'An unknown error occurred during plan generation.';
        setGenerationError(msg);
        toast.error('Modernization planning failed. See details below.');
      }
    },
  });

  useEffect(() => {
    if (projectId) {
      fetchProject(projectId);
      // Pre-fetch existing plans so we can show duplicate warnings in the wizard
      api.getModernizationPlans(projectId)
        .then((res) => setExistingPlans(res.plans))
        .catch(() => {/* non-critical */});
    }
  }, [projectId]);

  // Returns an existing non-failed plan for the currently selected combination, or null
  const existingPlanForSelection = existingPlans.find(
    (p) =>
      p.transformation_type === selectedTransformation &&
      p.target_cloud === selectedCloud &&
      p.status !== 'failed',
  ) ?? null;

  // Submit modernization request, then wait for WebSocket to report completion
  const handleSubmit = async () => {
    if (!projectId || !selectedTransformation || !selectedCloud) return;

    // If an identical non-failed plan already exists, navigate to it directly
    if (existingPlanForSelection) {
      navigate(`/modernize/${projectId}/plan/${existingPlanForSelection.id}`);
      return;
    }

    setIsSubmitting(true);
    setGenerationError(null);
    try {
      await api.triggerModernization({
        project_id: projectId,
        transformation_type: selectedTransformation,
        target_cloud: selectedCloud,
      });
      toast.success('Modernization plan generation started!');
      setWizardStep(0);
      setSelectedTransformation(null);
      setSelectedCloud(null);
      setIsSubmitting(false);
      setGenerating(true);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      // 409 — backend confirmed a duplicate exists; navigate to it
      if (err?.response?.status === 409 && detail?.plan_id) {
        toast(`A plan already exists for this combination — opening it.`, { icon: 'ℹ️' });
        navigate(`/modernize/${projectId}/plan/${detail.plan_id}`);
        setIsSubmitting(false);
        return;
      }
      toast.error(typeof detail === 'string' ? detail : detail?.message ?? 'Failed to start modernization');
      setIsSubmitting(false);
    }
  };

  // Navigate to existing plans list
  const handleViewPlans = () => {
    navigate(`/modernize/${projectId}/plans`);
  };

  const project = currentProject;

  // ─── Generating overlay ──────────────────────────────

  if (generating || generationError) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-5 px-4">
        {generationError ? (
          <>
            <div className="w-16 h-16 rounded-full bg-red-50 dark:bg-red-900/20 flex items-center justify-center">
              <ExclamationTriangleIcon className="w-8 h-8 text-red-500" />
            </div>
            <div className="text-center max-w-lg">
              <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-1.5">Plan Generation Failed</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">
                The AI was unable to generate a modernization plan. See the error details below and try again.
              </p>
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl p-3.5 text-left text-xs text-red-700 dark:text-red-400 font-mono break-words">
                {generationError}
              </div>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setGenerationError(null);
                  setWizardStep(0);
                  setSelectedTransformation(null);
                  setSelectedCloud(null);
                }}
                className="btn-primary flex items-center gap-2"
              >
                <ArrowPathIcon className="w-4 h-4" /> Try Again
              </button>
              <button
                onClick={() => navigate(projectId ? `/projects/${projectId}` : '/projects')}
                className="btn-secondary"
              >
                Back to Project
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="relative">
              <div className="w-16 h-16 rounded-full bg-neutral-50 dark:bg-dark-tertiary flex items-center justify-center">
                <RocketLaunchIcon className="w-8 h-8 text-neutral-900 dark:text-neutral-100" />
              </div>
              <div className="absolute inset-0 rounded-full border-4 border-neutral-200 dark:border-neutral-700 border-t-neutral-900 dark:border-t-neutral-100 animate-spin" />
            </div>
            <div className="text-center">
              <h2 className="text-lg font-bold text-neutral-900 dark:text-neutral-100 mb-1.5">Generating Your Plan…</h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 max-w-sm">
                AI is analysing your codebase and building a detailed migration plan.
                You'll be taken to the plan automatically when it's ready.
              </p>
            </div>
            <div className="flex flex-col items-center gap-1 text-xxs text-neutral-400 dark:text-neutral-500">
              <span className="flex items-center gap-1.5">
                <ArrowPathIcon className="w-3 h-3 animate-spin" />
                Analysing architecture &amp; dependencies…
              </span>
            </div>
          </>
        )}
      </div>
    );
  }

  // ─── Render ──────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(projectId ? `/projects/${projectId}` : '/projects')}
            className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-dark-hover transition-colors"
          >
            <ArrowLeftIcon className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
              <RocketLaunchIcon className="w-5 h-5 text-neutral-400 dark:text-neutral-500" />
              Modernization Planner
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {project ? project.name : 'Loading…'} — Plan your cloud migration strategy
            </p>
          </div>
        </div>
        {/* Link to existing plans */}
        <button
          onClick={handleViewPlans}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-dark-tertiary hover:bg-neutral-100 dark:hover:bg-dark-hover border border-neutral-200 dark:border-dark-border transition-colors"
        >
          <ListBulletIcon className="w-4 h-4" />
          View Existing Plans
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Wizard */}
        <div className="lg:col-span-2 space-y-6">
          {/* Wizard stepper */}
          <div className="card p-3.5">
            <nav className="flex items-center justify-between">
              {WIZARD_STEPS.map((stepLabel, idx) => (
                <div key={stepLabel} className="flex items-center flex-1">
                  <button
                    onClick={() => {
                      if (idx === 0) setWizardStep(0);
                      if (idx === 1 && selectedTransformation) setWizardStep(1);
                      if (idx === 2 && selectedTransformation && selectedCloud) setWizardStep(2);
                    }}
                    className="flex items-center gap-1.5 group"
                  >
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                        idx < wizardStep
                          ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                          : idx === wizardStep
                          ? 'bg-neutral-100 dark:bg-dark-tertiary text-neutral-700 dark:text-neutral-300 ring-2 ring-neutral-900 dark:ring-neutral-100'
                          : 'bg-neutral-100 dark:bg-dark-tertiary text-neutral-400 dark:text-neutral-500'
                      }`}
                    >
                      {idx < wizardStep ? '✓' : idx + 1}
                    </span>
                    <span
                      className={`text-xs font-medium hidden sm:block ${
                        idx <= wizardStep ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-400 dark:text-neutral-500'
                      }`}
                    >
                      {stepLabel}
                    </span>
                  </button>
                  {idx < WIZARD_STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-px mx-2.5 rounded ${
                        idx < wizardStep ? 'bg-neutral-900 dark:bg-neutral-100' : 'bg-neutral-200 dark:bg-dark-border'
                      }`}
                    />
                  )}
                </div>
              ))}
            </nav>
          </div>

          {/* Step content */}
          <AnimatePresence mode="wait">
            {wizardStep === 0 && (
              <motion.div
                key="step-0"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-4"
              >
                <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  Choose Transformation Strategy
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Select the modernization approach that best fits your timeline, budget, and goals.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {TRANSFORMATION_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const isSelected = selectedTransformation === opt.value;
                    // Show "existing" badge if ANY non-failed plan uses this transformation
                    const hasExisting = existingPlans.some(
                      (p) => p.transformation_type === opt.value && p.status !== 'failed',
                    );
                    return (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedTransformation(opt.value)}
                        className={`relative text-left p-4 rounded-xl border-2 transition-all duration-150 hover:shadow-sm ${
                          isSelected
                            ? 'border-neutral-900 dark:border-neutral-100 bg-neutral-50 dark:bg-dark-tertiary shadow-sm'
                            : 'border-neutral-200 dark:border-dark-border bg-white dark:bg-dark-card hover:border-neutral-300 dark:hover:border-neutral-600'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute top-2.5 right-2.5">
                            <CheckCircleIcon className="w-5 h-5 text-neutral-900 dark:text-neutral-100" />
                          </div>
                        )}
                        {!isSelected && hasExisting && (
                          <div className="absolute top-3 right-3">
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200">
                              Plan exists
                            </span>
                          </div>
                        )}
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2.5 ${
                            isSelected
                              ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                              : 'bg-neutral-100 dark:bg-dark-tertiary text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm mb-0.5">{opt.label}</h3>
                        <p className="text-xxs text-neutral-500 dark:text-neutral-400 mb-2.5 leading-relaxed">
                          {opt.description}
                        </p>
                        <div className="flex gap-2">
                          <span className="text-xxs px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-dark-tertiary text-neutral-600 dark:text-neutral-400">
                            Effort: <strong>{opt.effort}</strong>
                          </span>
                          <span className="text-xxs px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-dark-tertiary text-neutral-600 dark:text-neutral-400">
                            Risk: <strong>{opt.risk}</strong>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    disabled={!selectedTransformation}
                    onClick={() => setWizardStep(1)}
                    className="btn-primary flex items-center gap-2 disabled:opacity-40"
                  >
                    Continue
                    <ChevronRightIcon className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {wizardStep === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-4"
              >
                <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                  Choose Target Cloud Provider
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Select the cloud platform you want to target for this modernization.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {CLOUD_OPTIONS.map((opt) => {
                    const isSelected = selectedCloud === opt.value;
                    // Warn if this specific combination already has a non-failed plan
                    const hasExisting = existingPlans.some(
                      (p) =>
                        p.transformation_type === selectedTransformation &&
                        p.target_cloud === opt.value &&
                        p.status !== 'failed',
                    );
                    return (
                      <button
                        key={opt.value}
                        onClick={() => setSelectedCloud(opt.value)}
                        className={`relative text-left p-4 rounded-xl border-2 transition-all duration-150 hover:shadow-sm ${
                          isSelected
                            ? 'border-neutral-900 dark:border-neutral-100 bg-neutral-50 dark:bg-dark-tertiary shadow-sm'
                            : 'border-neutral-200 dark:border-dark-border bg-white dark:bg-dark-card hover:border-neutral-300 dark:hover:border-neutral-600'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute top-2.5 right-2.5">
                            <CheckCircleIcon className="w-5 h-5 text-neutral-900 dark:text-neutral-100" />
                          </div>
                        )}
                        {!isSelected && hasExisting && (
                          <div className="absolute top-3 right-3">
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-200">
                              Plan exists
                            </span>
                          </div>
                        )}
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center mb-2.5 ${
                            isSelected
                              ? 'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900'
                              : 'bg-neutral-100 dark:bg-dark-tertiary text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          <CloudIcon className="w-4 h-4" />
                        </div>
                        <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm">{opt.label}</h3>
                        <span
                          className={`mt-1.5 inline-block text-xxs px-1.5 py-0.5 rounded font-medium ${
                            isSelected
                              ? 'bg-neutral-200 dark:bg-dark-border text-neutral-800 dark:text-neutral-200'
                              : 'bg-neutral-100 dark:bg-dark-tertiary text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-between pt-2">
                  <button
                    onClick={() => setWizardStep(0)}
                    className="btn-secondary flex items-center gap-2"
                  >
                    <ArrowLeftIcon className="w-4 h-4" />
                    Back
                  </button>
                  <button
                    disabled={!selectedCloud}
                    onClick={() => setWizardStep(2)}
                    className="btn-primary flex items-center gap-2 disabled:opacity-40"
                  >
                    Continue
                    <ChevronRightIcon className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {wizardStep === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-4"
              >
                <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">Review & Launch</h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  Confirm your selections and start the modernization planning.
                </p>

                <div className="card p-5 space-y-4">
                  {/* Summary row */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <p className="text-xxs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mb-0.5">
                        Project
                      </p>
                      <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm">{project?.name || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xxs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mb-0.5">
                        Strategy
                      </p>
                      <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm">
                        {TRANSFORMATION_OPTIONS.find((o) => o.value === selectedTransformation)?.label || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xxs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mb-0.5">
                        Target Cloud
                      </p>
                      <p className="font-semibold text-neutral-900 dark:text-neutral-100 text-sm">
                        {CLOUD_OPTIONS.find((o) => o.value === selectedCloud)?.label || '—'}
                      </p>
                    </div>
                  </div>

                  {/* Existing plan warning */}
                  {existingPlanForSelection && (
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 p-4 flex gap-3">
                      <ExclamationTriangleIcon className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
                      <div className="text-sm text-amber-800">
                        <p className="font-medium mb-1">A plan already exists for this combination</p>
                        <p className="text-amber-700 text-xs">
                          Status: <strong>{existingPlanForSelection.status.replace(/_/g, ' ')}</strong>.
                          Clicking the button below will open the existing plan.
                          To regenerate, first delete the existing plan from the plans list.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Info box */}
                  <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 p-4 flex gap-3">
                    <CpuChipIcon className="w-5 h-5 text-blue-500 flex-shrink-0 mt-0.5" />
                    <div className="text-sm text-blue-800">
                      <p className="font-medium mb-1">What happens next?</p>
                      <ul className="list-disc list-inside space-y-0.5 text-blue-700 text-xs">
                        <li>AI analyses your codebase architecture and dependencies</li>
                        <li>Generates step-by-step migration plan with file-level changes</li>
                        <li>Maps current services to target cloud equivalents</li>
                        <li>Identifies risks, security practices, and mitigation strategies</li>
                        <li>Estimates timeline, cost, and team requirements</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between pt-2">
                  <button
                    onClick={() => setWizardStep(1)}
                    className="btn-secondary flex items-center gap-2"
                  >
                    <ArrowLeftIcon className="w-4 h-4" />
                    Back
                  </button>
                  <button
                    disabled={isSubmitting}
                    onClick={handleSubmit}
                    className="btn-primary flex items-center gap-2 disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <ArrowPathIcon className="w-4 h-4 animate-spin" />
                        Starting…
                      </>
                    ) : existingPlanForSelection ? (
                      <>
                        <EyeIcon className="w-4 h-4" />
                        View Existing Plan
                      </>
                    ) : (
                      <>
                        <RocketLaunchIcon className="w-4 h-4" />
                        Launch Modernization
                      </>
                    )}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Project info sidebar */}
        <div className="space-y-5">
          {/* Project summary */}
          <div className="card p-4">
            <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 mb-3 flex items-center gap-1.5 text-sm">
              <ServerStackIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
              Project Summary
            </h3>
            {project ? (
              <dl className="space-y-2.5 text-sm">
                <div>
                  <dt className="text-neutral-400 dark:text-neutral-500 text-xxs font-medium uppercase">Status</dt>
                  <dd className="mt-0.5">
                    <StatusBadge status={project.status} />
                  </dd>
                </div>
                {project.languages_detected && project.languages_detected.length > 0 && (
                  <div>
                    <dt className="text-neutral-400 dark:text-neutral-500 text-xxs font-medium uppercase">Languages</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">
                      {project.languages_detected.map((l) => (
                        <span key={l} className="px-1.5 py-0.5 bg-neutral-50 dark:bg-dark-tertiary rounded text-xxs text-neutral-600 dark:text-neutral-400">
                          {l}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                {project.frameworks_detected && project.frameworks_detected.length > 0 && (
                  <div>
                    <dt className="text-neutral-400 dark:text-neutral-500 text-xxs font-medium uppercase">Frameworks</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">
                      {project.frameworks_detected.map((f) => (
                        <span key={f} className="px-1.5 py-0.5 bg-neutral-50 dark:bg-dark-tertiary rounded text-xxs text-neutral-600 dark:text-neutral-400">
                          {f}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-neutral-100 dark:border-dark-border">
                  <div className="text-center">
                    <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                      {project.code_quality_score ? Math.round(project.code_quality_score) : '—'}
                    </p>
                    <p className="text-xxs text-neutral-400 uppercase">Quality</p>
                  </div>
                  <div className="text-center">
                    <p className="text-base font-bold text-blue-600 dark:text-blue-400">
                      {project.security_score ? Math.round(project.security_score) : '—'}
                    </p>
                    <p className="text-xxs text-neutral-400 uppercase">Security</p>
                  </div>
                  <div className="text-center">
                    <p className="text-base font-bold text-purple-600 dark:text-purple-400">
                      {project.cloud_readiness_score ? Math.round(project.cloud_readiness_score) : '—'}
                    </p>
                    <p className="text-xxs text-neutral-400 uppercase">Cloud</p>
                  </div>
                </div>
              </dl>
            ) : (
              <div className="animate-pulse space-y-3">
                <div className="h-4 bg-neutral-200 rounded w-2/3" />
                <div className="h-4 bg-neutral-200 rounded w-1/2" />
                <div className="h-4 bg-neutral-200 rounded w-3/4" />
              </div>
            )}
          </div>

          {/* Strategy guide */}
          <div className="card p-4">
            <h3 className="font-semibold text-neutral-900 dark:text-neutral-100 mb-2.5 flex items-center gap-1.5 text-sm">
              <DocumentTextIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
              Strategy Guide
            </h3>
            <div className="space-y-2 text-xxs text-neutral-600 dark:text-neutral-400">
              <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-800/50">
                <p className="font-semibold text-emerald-800 dark:text-emerald-400 mb-0.5">Lift & Shift</p>
                <p className="text-emerald-700 dark:text-emerald-300">Best for: Quick wins, legacy apps, minimal disruption.</p>
              </div>
              <div className="p-2.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50">
                <p className="font-semibold text-blue-800 dark:text-blue-400 mb-0.5">Replatform</p>
                <p className="text-blue-700 dark:text-blue-300">Best for: Balanced approach, use managed services, reduce ops burden.</p>
              </div>
              <div className="p-2.5 rounded-lg bg-purple-50 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/50">
                <p className="font-semibold text-purple-800 dark:text-purple-400 mb-0.5">Microservices</p>
                <p className="text-purple-700 dark:text-purple-300">Best for: Large monoliths, scalability needs, autonomous teams.</p>
              </div>
              <div className="p-2.5 rounded-lg bg-orange-50 dark:bg-orange-900/20 border border-orange-100 dark:border-orange-800/50">
                <p className="font-semibold text-orange-800 dark:text-orange-400 mb-0.5">Cloud-Native</p>
                <p className="text-orange-700 dark:text-orange-300">Best for: Greenfield rebuilds, maximum cloud value, modern stacks.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
