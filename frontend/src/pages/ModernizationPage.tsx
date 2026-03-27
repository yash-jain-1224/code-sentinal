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
    completed: 'bg-green-100 text-green-700',
    in_progress: 'bg-blue-100 text-blue-700',
    pending: 'bg-yellow-100 text-yellow-700',
    failed: 'bg-red-100 text-red-700',
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
        map[status] || 'bg-gray-100 text-gray-700'
      }`}
    >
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
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-6 px-4">
        {generationError ? (
          <>
            <div className="w-20 h-20 rounded-full bg-red-100 flex items-center justify-center">
              <ExclamationTriangleIcon className="w-10 h-10 text-red-600" />
            </div>
            <div className="text-center max-w-lg">
              <h2 className="text-xl font-bold text-gray-900 mb-2">Plan Generation Failed</h2>
              <p className="text-sm text-gray-500 mb-4">
                The AI was unable to generate a modernization plan. See the error details below and try again.
              </p>
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-left text-sm text-red-700 font-mono break-words">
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
              <div className="w-20 h-20 rounded-full bg-primary-100 flex items-center justify-center">
                <RocketLaunchIcon className="w-10 h-10 text-primary-600" />
              </div>
              <div className="absolute inset-0 rounded-full border-4 border-primary-300 border-t-primary-600 animate-spin" />
            </div>
            <div className="text-center">
              <h2 className="text-xl font-bold text-gray-900 mb-2">Generating Your Plan…</h2>
              <p className="text-sm text-gray-500 max-w-sm">
                AI is analysing your codebase and building a detailed migration plan.
                You'll be taken to the plan automatically when it's ready.
              </p>
            </div>
            <div className="flex flex-col items-center gap-1.5 text-xs text-gray-400">
              <span className="flex items-center gap-1.5">
                <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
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
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate(projectId ? `/projects/${projectId}` : '/projects')}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
          >
            <ArrowLeftIcon className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <RocketLaunchIcon className="w-7 h-7 text-primary-600" />
              Modernization Planner
            </h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {project ? project.name : 'Loading…'} — Plan your cloud migration strategy
            </p>
          </div>
        </div>
        {/* Link to existing plans */}
        <button
          onClick={handleViewPlans}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-primary-700 bg-primary-50 hover:bg-primary-100 border border-primary-200 transition-colors"
        >
          <ListBulletIcon className="w-4 h-4" />
          View Existing Plans
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Wizard */}
        <div className="lg:col-span-2 space-y-6">
          {/* Wizard stepper */}
          <div className="card p-4">
            <nav className="flex items-center justify-between">
              {WIZARD_STEPS.map((stepLabel, idx) => (
                <div key={stepLabel} className="flex items-center flex-1">
                  <button
                    onClick={() => {
                      if (idx === 0) setWizardStep(0);
                      if (idx === 1 && selectedTransformation) setWizardStep(1);
                      if (idx === 2 && selectedTransformation && selectedCloud) setWizardStep(2);
                    }}
                    className="flex items-center gap-2 group"
                  >
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                        idx < wizardStep
                          ? 'bg-primary-600 text-white'
                          : idx === wizardStep
                          ? 'bg-primary-100 text-primary-700 ring-2 ring-primary-500'
                          : 'bg-gray-100 text-gray-400'
                      }`}
                    >
                      {idx < wizardStep ? '✓' : idx + 1}
                    </span>
                    <span
                      className={`text-sm font-medium hidden sm:block ${
                        idx <= wizardStep ? 'text-gray-900' : 'text-gray-400'
                      }`}
                    >
                      {stepLabel}
                    </span>
                  </button>
                  {idx < WIZARD_STEPS.length - 1 && (
                    <div
                      className={`flex-1 h-0.5 mx-3 rounded ${
                        idx < wizardStep ? 'bg-primary-500' : 'bg-gray-200'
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
                <h2 className="text-lg font-semibold text-gray-900">
                  Choose Transformation Strategy
                </h2>
                <p className="text-sm text-gray-500">
                  Select the modernization approach that best fits your timeline, budget, and goals.
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                        className={`relative text-left p-5 rounded-xl border-2 transition-all duration-200 hover:shadow-md ${
                          isSelected
                            ? 'border-primary-500 bg-primary-50 shadow-md'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute top-3 right-3">
                            <CheckCircleIcon className="w-6 h-6 text-primary-600" />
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
                          className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${
                            isSelected
                              ? 'bg-primary-100 text-primary-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <h3 className="font-semibold text-gray-900 mb-1">{opt.label}</h3>
                        <p className="text-xs text-gray-500 mb-3 leading-relaxed">
                          {opt.description}
                        </p>
                        <div className="flex gap-3">
                          <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                            Effort: <strong>{opt.effort}</strong>
                          </span>
                          <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">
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
                <h2 className="text-lg font-semibold text-gray-900">
                  Choose Target Cloud Provider
                </h2>
                <p className="text-sm text-gray-500">
                  Select the cloud platform you want to target for this modernization.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                        className={`relative text-left p-5 rounded-xl border-2 transition-all duration-200 hover:shadow-md ${
                          isSelected
                            ? 'border-primary-500 bg-primary-50 shadow-md'
                            : 'border-gray-200 bg-white hover:border-gray-300'
                        }`}
                      >
                        {isSelected && (
                          <div className="absolute top-3 right-3">
                            <CheckCircleIcon className="w-6 h-6 text-primary-600" />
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
                          className={`w-10 h-10 rounded-lg flex items-center justify-center mb-3 ${
                            isSelected
                              ? 'bg-primary-100 text-primary-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          <CloudIcon className="w-5 h-5" />
                        </div>
                        <h3 className="font-semibold text-gray-900">{opt.label}</h3>
                        <span
                          className={`mt-2 inline-block text-xs px-2 py-0.5 rounded font-medium ${
                            isSelected
                              ? 'bg-primary-200 text-primary-800'
                              : 'bg-gray-100 text-gray-500'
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
                <h2 className="text-lg font-semibold text-gray-900">Review & Launch</h2>
                <p className="text-sm text-gray-500">
                  Confirm your selections and start the modernization planning.
                </p>

                <div className="card p-6 space-y-5">
                  {/* Summary row */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
                        Project
                      </p>
                      <p className="font-semibold text-gray-900">{project?.name || '—'}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
                        Strategy
                      </p>
                      <p className="font-semibold text-gray-900">
                        {TRANSFORMATION_OPTIONS.find((o) => o.value === selectedTransformation)?.label || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
                        Target Cloud
                      </p>
                      <p className="font-semibold text-gray-900">
                        {CLOUD_OPTIONS.find((o) => o.value === selectedCloud)?.label || '—'}
                      </p>
                    </div>
                  </div>

                  {/* Existing plan warning */}
                  {existingPlanForSelection && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 flex gap-3">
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
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-4 flex gap-3">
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
          <div className="card p-5">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <ServerStackIcon className="w-5 h-5 text-gray-400" />
              Project Summary
            </h3>
            {project ? (
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-gray-400 text-xs font-medium uppercase">Status</dt>
                  <dd className="mt-0.5">
                    <StatusBadge status={project.status} />
                  </dd>
                </div>
                {project.languages_detected && project.languages_detected.length > 0 && (
                  <div>
                    <dt className="text-gray-400 text-xs font-medium uppercase">Languages</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">
                      {project.languages_detected.map((l) => (
                        <span key={l} className="px-2 py-0.5 bg-gray-100 rounded text-xs text-gray-600">
                          {l}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                {project.frameworks_detected && project.frameworks_detected.length > 0 && (
                  <div>
                    <dt className="text-gray-400 text-xs font-medium uppercase">Frameworks</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">
                      {project.frameworks_detected.map((f) => (
                        <span key={f} className="px-2 py-0.5 bg-gray-100 rounded text-xs text-gray-600">
                          {f}
                        </span>
                      ))}
                    </dd>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-gray-100">
                  <div className="text-center">
                    <p className="text-lg font-bold text-green-600">
                      {project.code_quality_score ? Math.round(project.code_quality_score) : '—'}
                    </p>
                    <p className="text-[10px] text-gray-400 uppercase">Quality</p>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-bold text-blue-600">
                      {project.security_score ? Math.round(project.security_score) : '—'}
                    </p>
                    <p className="text-[10px] text-gray-400 uppercase">Security</p>
                  </div>
                  <div className="text-center">
                    <p className="text-lg font-bold text-purple-600">
                      {project.cloud_readiness_score ? Math.round(project.cloud_readiness_score) : '—'}
                    </p>
                    <p className="text-[10px] text-gray-400 uppercase">Cloud</p>
                  </div>
                </div>
              </dl>
            ) : (
              <div className="animate-pulse space-y-3">
                <div className="h-4 bg-gray-200 rounded w-2/3" />
                <div className="h-4 bg-gray-200 rounded w-1/2" />
                <div className="h-4 bg-gray-200 rounded w-3/4" />
              </div>
            )}
          </div>

          {/* Strategy guide */}
          <div className="card p-5">
            <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <DocumentTextIcon className="w-5 h-5 text-gray-400" />
              Strategy Guide
            </h3>
            <div className="space-y-3 text-xs text-gray-600">
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                <p className="font-semibold text-emerald-800 mb-1">Lift & Shift</p>
                <p className="text-emerald-700">Best for: Quick wins, legacy apps, minimal disruption.</p>
              </div>
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-100">
                <p className="font-semibold text-blue-800 mb-1">Replatform</p>
                <p className="text-blue-700">Best for: Balanced approach, use managed services, reduce ops burden.</p>
              </div>
              <div className="p-3 rounded-lg bg-purple-50 border border-purple-100">
                <p className="font-semibold text-purple-800 mb-1">Microservices</p>
                <p className="text-purple-700">Best for: Large monoliths, scalability needs, autonomous teams.</p>
              </div>
              <div className="p-3 rounded-lg bg-orange-50 border border-orange-100">
                <p className="font-semibold text-orange-800 mb-1">Cloud-Native</p>
                <p className="text-orange-700">Best for: Greenfield rebuilds, maximum cloud value, modern stacks.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
