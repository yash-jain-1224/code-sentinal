/**
 * ModernizationPlanPage — Full-page, comprehensive view of a single modernization plan.
 * Rendered after "View Full Plan" is clicked from the ModernizationPage.
 *
 * Sections:
 *  1. Scope of Work / Executive Overview
 *  2. Migration Steps (with sub-tasks, commands, acceptance criteria)
 *  3. File-Level Changes (before/after diffs)
 *  4. Services to be Used (service mapping + IaC + CI/CD)
 *  5. Timeline & Milestones
 *  6. Estimates (costs, effort, team)
 *  7. Assumptions & Prerequisites
 *  8. Risks & Mitigation
 *  9. Security Practices
 * 10. Testing Strategy
 * 11. Target Architecture
 * 12. Team & Skills
 */
import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '@/services/api';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeftIcon,
  RocketLaunchIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ServerStackIcon,
  ArrowsRightLeftIcon,
  ShieldExclamationIcon,
  DocumentTextIcon,
  CommandLineIcon,
  UserGroupIcon,
  BeakerIcon,
  CloudIcon,
  CpuChipIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  SparklesIcon,
  FolderOpenIcon,
  BoltIcon,
  LightBulbIcon,
  MapIcon,
  BuildingOfficeIcon,
} from '@heroicons/react/24/outline';
import type {
  ModernizationPlan,
  MigrationStep,
  FileLevelChange,
  ServiceMapping,
  RiskMitigation,
  TimelinePhase,
  Milestone,
  CICDStage,
  CostBreakdownItem,
  SubTask,
  SpecificChange,
} from '@/types';
import { LoadingState } from '@/components/ui';
import ModernizationArchitectureDiagram from '@/components/charts/ModernizationArchitectureDiagram';

// ─── Constants ──────────────────────────────────────────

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
  microsoft_ecosystem: 'Microsoft Ecosystem',
};

// ─── Helpers ────────────────────────────────────────────

function impactColour(impact: string) {
  const map: Record<string, string> = {
    critical: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800',
    high: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/20 dark:text-orange-400 dark:border-orange-800',
    medium: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800',
    low: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800',
  };
  return map[(impact || 'medium').toLowerCase()] ?? 'bg-surface-100 text-surface-600 border-surface-200';
}

function complexityColour(c: string) {
  const map: Record<string, string> = {
    high: 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400',
    medium: 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400',
    low: 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400',
  };
  return map[(c || 'medium').toLowerCase()] ?? 'bg-surface-100 text-surface-600';
}

function priorityColour(p: string) {
  const map: Record<string, string> = {
    critical: 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400',
    high: 'bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400',
    medium: 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400',
    low: 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400',
  };
  return map[(p || 'medium').toLowerCase()] ?? 'bg-surface-100 text-surface-600';
}

function actionColour(a: string) {
  const map: Record<string, string> = {
    modify: 'bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400',
    create: 'bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400',
    delete: 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-400',
    rename: 'bg-amber-50 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400',
  };
  return map[(a || 'modify').toLowerCase()] ?? 'bg-surface-100 text-surface-600';
}

// ─── Section Wrapper ────────────────────────────────────

function Section({
  id,
  icon: Icon,
  title,
  children,
  badge,
}: {
  id: string;
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
  badge?: string;
}) {
  return (
    <motion.section
      id={id}
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.35 }}
      className="card overflow-hidden"
    >
      <div className="flex items-center justify-between px-5 py-3 border-b border-surface-200 bg-surface-50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-surface-200 text-surface-600 flex items-center justify-center flex-shrink-0">
            <Icon className="w-3.5 h-3.5" />
          </div>
          <h2 className="text-sm font-semibold text-surface-900">{title}</h2>
          {badge && (
            <span className="ml-1 px-2 py-0.5 rounded-full bg-surface-200 text-surface-600 text-xs font-semibold">
              {badge}
            </span>
          )}
        </div>
      </div>
      <div className="p-5">{children}</div>
    </motion.section>
  );
}

// ─── Collapsible Row ────────────────────────────────────

function Collapsible({
  title,
  children,
  defaultOpen = false,
  accent = 'primary',
}: {
  title: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  accent?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-surface-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-surface-50 hover:bg-surface-100 transition-colors text-left"
      >
        <span className="font-medium text-sm text-surface-900">{title}</span>
        <ChevronDownIcon
          className={`w-4 h-4 text-surface-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            <div className="px-3.5 pb-3.5 pt-2.5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ─── Code Block ─────────────────────────────────────────

function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="rounded-lg overflow-hidden border border-neutral-700 my-2">
      <div className="flex items-center justify-between bg-neutral-800 px-3 py-1.5">
        <span className="text-xs text-neutral-400 font-mono">{label || 'code'}</span>
        <button
          onClick={copy}
          className="text-xs text-neutral-400 hover:text-white transition-colors"
        >
          {copied ? '✓ Copied' : 'Copy'}
        </button>
      </div>
      <pre className="bg-neutral-900 text-green-300 text-xs p-3 overflow-x-auto whitespace-pre-wrap leading-relaxed font-mono">
        {code}
      </pre>
    </div>
  );
}

// ─── TOC ────────────────────────────────────────────────

const TOC_ITEMS = [
  { id: 'scope', label: 'Scope of Work', icon: SparklesIcon },
  { id: 'steps', label: 'Migration Steps', icon: ChevronRightIcon },
  { id: 'files', label: 'File-Level Changes', icon: FolderOpenIcon },
  { id: 'services', label: 'Services to be Used', icon: CloudIcon },
  { id: 'assumptions', label: 'Assumptions & Prerequisites', icon: DocumentTextIcon },
  { id: 'risks', label: 'Risks & Mitigation', icon: ExclamationTriangleIcon },
  { id: 'security', label: 'Security Practices', icon: ShieldExclamationIcon },
  { id: 'testing', label: 'Testing Strategy', icon: BeakerIcon },
  { id: 'architecture', label: 'Target Architecture', icon: ServerStackIcon },
  { id: 'team', label: 'Team & Skills', icon: UserGroupIcon },
];

// ─── Main Page ──────────────────────────────────────────

export default function ModernizationPlanPage() {
  const { projectId, planId } = useParams<{ projectId: string; planId: string }>();
  const navigate = useNavigate();

  const [plan, setPlan] = useState<ModernizationPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState('scope');

  useEffect(() => {
    if (!projectId || !planId) return;
    setLoading(true);
    api
      .getModernizationPlan(projectId, planId)
      .then((data) => {
        setPlan(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.response?.data?.detail || 'Failed to load modernization plan');
        setLoading(false);
      });
  }, [projectId, planId]);

  // Scroll spy — watch the scrollable content container, not window
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = contentRef.current;
    if (!container) return;
    const handler = () => {
      for (const item of [...TOC_ITEMS].reverse()) {
        const el = container.querySelector(`#${item.id}`) as HTMLElement | null;
        if (el && el.getBoundingClientRect().top < 140) {
          setActiveSection(item.id);
          break;
        }
      }
    };
    container.addEventListener('scroll', handler, { passive: true });
    return () => container.removeEventListener('scroll', handler);
  }, [loading]);

  const handleDownload = async (format: 'docx' | 'pdf') => {
    if (!projectId || !planId) return;
    setDownloading(format);
    try {
      const blob = await api.downloadModernizationPlan(projectId, planId, format);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Modernization_Plan.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success(`${format.toUpperCase()} downloaded!`);
    } catch {
      toast.error(`Failed to download ${format.toUpperCase()}`);
    } finally {
      setDownloading(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <LoadingState message="Loading modernization plan…" />
      </div>
    );
  }

  if (error || !plan) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4">
        <ExclamationTriangleIcon className="w-10 h-10 text-surface-300" />
        <p className="text-surface-600 font-medium">{error || 'Plan not found'}</p>
        <button onClick={() => navigate(-1)} className="btn-secondary">
          Go Back
        </button>
      </div>
    );
  }

  const transformLabel = TRANSFORMATION_LABELS[plan.transformation_type] ?? plan.transformation_type;
  const cloudLabel = CLOUD_LABELS[plan.target_cloud] ?? plan.target_cloud;
  const stepCount = plan.migration_steps?.length ?? 0;
  const fileCount = plan.file_level_changes?.length ?? 0;
  const riskCount = plan.risks_and_mitigation?.length ?? 0;

  return (
    <div className="flex overflow-hidden gap-6 relative" style={{ height: 'calc(100vh - 4rem)' }}>
      {/* ── Sticky sidebar TOC ── */}
      <aside className="hidden xl:flex xl:flex-col w-52 flex-shrink-0 overflow-y-auto py-2">
        <p className="text-xs font-medium text-surface-400 uppercase tracking-wider px-2 mb-2.5">
          Contents
        </p>
        {TOC_ITEMS.map(({ id, label, icon: Icon }) => (
          <a
            key={id}
            href={`#${id}`}
            onClick={(e) => {
              e.preventDefault();
              contentRef.current
                ?.querySelector(`#${id}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              activeSection === id
                ? 'bg-surface-100 text-surface-900'
                : 'text-surface-500 hover:text-surface-900 hover:bg-surface-50'
            }`}
          >
            <Icon className="w-3.5 h-3.5 flex-shrink-0" />
            {label}
          </a>
        ))}
      </aside>

      {/* ── Main content (scrolls independently) ── */}
      <div ref={contentRef} className="flex-1 min-w-0 overflow-y-auto">
        <div className="space-y-5 pb-16 pr-1">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/modernize/${projectId}`)}
              className="p-1.5 rounded-lg hover:bg-surface-100 transition-colors flex-shrink-0 text-surface-500 hover:text-surface-900"
            >
              <ArrowLeftIcon className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-2xl font-semibold text-surface-900">
                Modernization Plan
              </h1>
              <p className="text-sm text-surface-500 mt-0.5">
                {transformLabel}
                <span className="mx-1.5 text-surface-300">→</span>
                {cloudLabel}
              </p>
            </div>
          </div>
          {plan.status === 'completed' && (
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => handleDownload('docx')}
                disabled={downloading !== null}
                className="inline-flex items-center gap-1.5 btn-secondary disabled:opacity-50"
              >
                {downloading === 'docx' ? (
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="w-4 h-4" />
                )}
                DOCX
              </button>
              <button
                onClick={() => handleDownload('pdf')}
                disabled={downloading !== null}
                className="inline-flex items-center gap-1.5 btn-secondary disabled:opacity-50"
              >
                {downloading === 'pdf' ? (
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="w-4 h-4" />
                )}
                PDF
              </button>
            </div>
          )}
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {[
            { label: 'Migration Steps', value: stepCount },
            { label: 'Files to Change', value: fileCount },
            { label: 'Identified Risks', value: riskCount },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-surface-200 bg-surface-50 p-3 text-center">
              <div className="text-xl font-bold text-surface-900">{s.value}</div>
              <div className="text-xs text-surface-500 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* ── 1. Scope of Work ── */}
        <Section id="scope" icon={SparklesIcon} title="Scope of Work">
          <ScopeSection plan={plan} />
        </Section>

        {/* ── 2. Migration Steps ── */}
        <Section
          id="steps"
          icon={ChevronRightIcon}
          title="Migration Steps"
          badge={stepCount > 0 ? String(stepCount) : undefined}
        >
          <MigrationStepsSection steps={plan.migration_steps} />
        </Section>

        {/* ── 3. File-Level Changes ── */}
        {(plan.file_level_changes?.length ?? 0) > 0 && (
          <Section
            id="files"
            icon={FolderOpenIcon}
            title="File-Level Changes"
            badge={String(fileCount)}
          >
            <FileLevelSection changes={plan.file_level_changes!} />
          </Section>
        )}

        {/* ── 4. Services to be Used ── */}
        <Section id="services" icon={CloudIcon} title="Services to be Used">
          <ServicesSection
            services={plan.service_mapping}
            iac={plan.infrastructure_as_code}
            cicd={plan.ci_cd_pipeline}
          />
        </Section>

        {/* ── 7. Assumptions & Prerequisites ── */}
        <Section id="assumptions" icon={DocumentTextIcon} title="Assumptions & Prerequisites">
          <AssumptionsSection plan={plan} />
        </Section>

        {/* ── 8. Risks & Mitigation ── */}
        <Section
          id="risks"
          icon={ExclamationTriangleIcon}
          title="Risks & Mitigation"
          badge={riskCount > 0 ? String(riskCount) : undefined}
        >
          <RisksSection risks={plan.risks_and_mitigation} />
        </Section>

        {/* ── 9. Security Practices ── */}
        <Section id="security" icon={ShieldExclamationIcon} title="Security Practices">
          <SecuritySection plan={plan} />
        </Section>

        {/* ── 10. Testing Strategy ── */}
        <Section id="testing" icon={BeakerIcon} title="Testing Strategy">
          <TestingSection testing={plan.testing_strategy} />
        </Section>

        {/* ── 11. Target Architecture ── */}
        <Section id="architecture" icon={ServerStackIcon} title="Target Architecture">
          <ModernizationArchitectureDiagram plan={plan} />
        </Section>

        {/* ── 12. Team & Skills ── */}
        <Section id="team" icon={UserGroupIcon} title="Team & Skills">
          <TeamSection team={plan.team_and_skills} />
        </Section>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════
// Section Components
// ═══════════════════════════════════════════════════════

// ── 1. Scope ────────────────────────────────────────────

function ScopeSection({ plan }: { plan: ModernizationPlan }) {
  const ov = plan.executive_overview;
  const transformLabel = TRANSFORMATION_LABELS[plan.transformation_type] ?? plan.transformation_type;
  const cloudLabel = CLOUD_LABELS[plan.target_cloud] ?? plan.target_cloud;

  return (
    <div className="space-y-5">
      {/* Strategy rationale */}
      {ov?.strategy_rationale && (
        <div className="rounded-lg bg-surface-50 border border-surface-200 p-3">
          <p className="text-sm text-surface-700 leading-relaxed">{ov.strategy_rationale}</p>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="bg-surface-50 border border-surface-200 rounded-lg p-3 text-center">
          <p className="text-xs text-surface-400 uppercase tracking-wide mb-1">Strategy</p>
          <p className="font-semibold text-surface-900">{transformLabel}</p>
        </div>
        <div className="bg-surface-50 border border-surface-200 rounded-lg p-3 text-center">
          <p className="text-xs text-surface-400 uppercase tracking-wide mb-1">Target Cloud</p>
          <p className="font-semibold text-surface-900">{cloudLabel}</p>
        </div>
      </div>

      {/* Key challenges */}
      {ov?.key_challenges && ov.key_challenges.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-2 flex items-center gap-2">
            <ExclamationTriangleIcon className="w-4 h-4 text-amber-500" />
            Key Challenges
          </h3>
          <ul className="space-y-1.5">
            {ov.key_challenges.map((c, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-surface-600">
                <span className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full bg-surface-200 text-surface-600 flex items-center justify-center text-xs font-bold">{i + 1}</span>
                {c}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Success criteria */}
      {ov?.success_criteria && ov.success_criteria.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-2 flex items-center gap-2">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            Success Criteria
          </h3>
          <ul className="space-y-1.5">
            {ov.success_criteria.map((s, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-surface-600">
                <CheckCircleIcon className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                {s}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── 2. Migration Steps ──────────────────────────────────

function MigrationStepsSection({ steps }: { steps: MigrationStep[] | null }) {
  if (!steps || steps.length === 0) {
    return <p className="text-sm text-surface-400">No migration steps available.</p>;
  }

  return (
    <div className="space-y-3">
      {steps.map((step, idx) => (
        <Collapsible
          key={idx}
          defaultOpen={idx === 0}
          title={
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 rounded-full bg-surface-900 text-surface-0 flex items-center justify-center text-[10px] font-bold flex-shrink-0">
                {step.step ?? idx + 1}
              </div>
              <div className="flex-1 min-w-0">
                <span className="font-semibold text-surface-900">{step.title}</span>
                {step.phase && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-surface-100 text-surface-600 text-[10px] font-semibold">
                    {step.phase}
                  </span>
                )}
              </div>
              <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
              </div>
            </div>
          }
        >
          <div className="space-y-4">
            <p className="text-sm text-surface-600 leading-relaxed">{step.description}</p>

            {/* Meta row */}
            <div className="flex flex-wrap gap-3 text-xs text-surface-500">
              {step.owner && (
                <span className="flex items-center gap-1">
                  <UserGroupIcon className="w-3.5 h-3.5" /> Owner: <strong>{step.owner}</strong>
                </span>
              )}
            </div>

            {/* Files involved */}
            {step.files_involved && step.files_involved.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-surface-500 mb-1.5">📁 Files Involved</p>
                <div className="flex flex-wrap gap-1.5">
                  {step.files_involved.map((f, i) => (
                    <code key={i} className="text-[10px] bg-surface-100 px-2 py-0.5 rounded font-mono text-surface-700">
                      {f}
                    </code>
                  ))}
                </div>
              </div>
            )}

            {/* Sub-tasks */}
            {step.sub_tasks && step.sub_tasks.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-surface-500 mb-2">🔧 Sub-tasks</p>
                <div className="space-y-2.5 border-l-2 border-surface-200 pl-3">
                  {step.sub_tasks.map((st, i) => (
                    <div key={i}>
                      <p className="text-sm font-medium text-surface-700">▸ {st.task}</p>
                      {st.command_or_code && (
                        <CodeBlock code={st.command_or_code} label="command / code" />
                      )}
                      {st.notes && (
                        <p className="text-xs text-surface-400 italic mt-1">💡 {st.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Acceptance criteria */}
            {step.acceptance_criteria && step.acceptance_criteria.length > 0 && (
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3">
                <p className="text-xs font-semibold text-green-700 dark:text-green-400 mb-1.5">✅ Acceptance Criteria</p>
                <ul className="space-y-1">
                  {step.acceptance_criteria.map((c, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs text-green-800 dark:text-green-300">
                      <CheckCircleIcon className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Step risks */}
            {step.risks && step.risks.length > 0 && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
                <p className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1.5">⚠️ Step Risks</p>
                <ul className="space-y-1">
                  {step.risks.map((r, i) => (
                    <li key={i} className="text-xs text-red-700 dark:text-red-400">• {r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Collapsible>
      ))}
    </div>
  );
}

// ── 3. File-Level Changes ────────────────────────────────

function FileLevelSection({ changes }: { changes: FileLevelChange[] }) {
  const [filter, setFilter] = useState<string>('all');
  const actions = ['all', ...Array.from(new Set(changes.map((c) => c.action)))];
  const filtered = filter === 'all' ? changes : changes.filter((c) => c.action === filter);

  return (
    <div className="space-y-3">
      {/* Filter tabs */}
      <div className="flex gap-1 flex-wrap">
        {actions.map((a) => (
          <button
            key={a}
            onClick={() => setFilter(a)}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
              filter === a ? 'bg-surface-900 text-surface-0' : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
            }`}
          >
            {a.charAt(0).toUpperCase() + a.slice(1)}{' '}
            {a === 'all' ? `(${changes.length})` : `(${changes.filter((c) => c.action === a).length})`}
          </button>
        ))}
      </div>

      {filtered.map((fc, idx) => (
        <Collapsible
          key={idx}
          title={
            <div className="flex items-center gap-2 min-w-0">
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold flex-shrink-0 ${actionColour(fc.action)}`}>
                {fc.action.toUpperCase()}
              </span>
              <code className="text-xs font-mono text-surface-700 truncate">{fc.file}</code>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-surface-600">{fc.reason}</p>
            {fc.specific_changes?.map((ch, ci) => (
              <div key={ci} className="border border-surface-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${priorityColour(ch.priority)}`}>
                    {ch.priority.toUpperCase()}
                  </span>
                  <span className="text-xs font-semibold text-surface-700">{ch.change_type}</span>
                </div>
                <p className="text-xs text-surface-600">{ch.description}</p>
                {(ch.before_hint || ch.after_hint) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ch.before_hint && (
                      <div>
                        <p className="text-[10px] font-bold text-red-500 dark:text-red-400 mb-1">BEFORE</p>
                        <pre className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 text-xs p-2 rounded overflow-x-auto font-mono whitespace-pre-wrap">
                          {ch.before_hint}
                        </pre>
                      </div>
                    )}
                    {ch.after_hint && (
                      <div>
                        <p className="text-[10px] font-bold text-green-500 dark:text-green-400 mb-1">AFTER</p>
                        <pre className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-300 text-xs p-2 rounded overflow-x-auto font-mono whitespace-pre-wrap">
                          {ch.after_hint}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Collapsible>
      ))}
    </div>
  );
}

// ── 4. Services ─────────────────────────────────────────

function ServicesSection({
  services,
  iac,
  cicd,
}: {
  services: ServiceMapping[] | null;
  iac: ModernizationPlan['infrastructure_as_code'];
  cicd: ModernizationPlan['ci_cd_pipeline'];
}) {
  return (
    <div className="space-y-6">
      {/* Service Mapping */}
      {services && services.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-3 flex items-center gap-2">
            <ArrowsRightLeftIcon className="w-4 h-4 text-surface-400" />
            Service Mapping
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-surface-200 text-surface-400 uppercase tracking-wide">
                  <th className="text-left py-2 pr-3">Current</th>
                  <th className="text-left py-2 pr-3">Target</th>
                  <th className="text-left py-2 pr-3">Cloud Service</th>
                  <th className="text-left py-2 pr-3">Complexity</th>
                  <th className="text-left py-2 pr-3">Data Migration</th>
                  <th className="text-left py-2">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100">
                {services.map((svc, idx) => (
                  <tr key={idx} className="hover:bg-surface-50">
                    <td className="py-2.5 pr-3">
                      <code className="bg-surface-100 text-surface-700 px-1.5 py-0.5 rounded">{svc.current}</code>
                    </td>
                    <td className="py-2.5 pr-3">
                      <code className="bg-surface-100 text-surface-700 px-1.5 py-0.5 rounded">{svc.target}</code>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-surface-900">{svc.cloud_service}</td>
                    <td className="py-2.5 pr-3">
                      {svc.migration_complexity && (
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${complexityColour(svc.migration_complexity)}`}>
                          {svc.migration_complexity.toUpperCase()}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      {svc.data_migration_required !== undefined ? (
                        <span className={svc.data_migration_required ? 'text-red-500' : 'text-green-600'}>
                          {svc.data_migration_required ? '⚠️ Yes' : '✅ No'}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-2.5 text-surface-500">
                      <div>{svc.rationale}</div>
                      {svc.config_changes && svc.config_changes.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-surface-400">
                          {svc.config_changes.map((cc, ci) => (
                            <li key={ci}>• {cc}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* IaC */}
      {iac && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-3 flex items-center gap-2">
            <BuildingOfficeIcon className="w-4 h-4 text-surface-400" />
            Infrastructure as Code
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div className="bg-surface-50 border border-surface-200 rounded-lg p-3">
              <p className="text-xs text-surface-400 font-semibold mb-0.5">Recommended Tool</p>
              <p className="text-sm font-bold text-surface-900">{iac.tool}</p>
            </div>
            {iac.repository_structure && (
              <div className="bg-surface-50 border border-surface-200 rounded-lg p-3">
                <p className="text-xs text-surface-400 font-semibold mb-0.5">Repo Structure</p>
                <p className="text-xs text-surface-700">{iac.repository_structure}</p>
              </div>
            )}
          </div>
          {iac.key_resources && iac.key_resources.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-semibold text-surface-500 mb-1.5">Key Resources to Provision</p>
              <ul className="flex flex-wrap gap-1.5">
                {iac.key_resources.map((r, i) => (
                  <li key={i} className="bg-surface-100 text-surface-700 text-xs px-2 py-0.5 rounded">
                    {r}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {iac.sample_snippet && (
            <CodeBlock code={iac.sample_snippet} label={`${iac.tool} snippet`} />
          )}
        </div>
      )}

      {/* CI/CD */}
      {cicd && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-3 flex items-center gap-2">
            <BoltIcon className="w-4 h-4 text-surface-400" />
            CI/CD Pipeline
          </h3>
          <div className="bg-surface-50 border border-surface-200 rounded-lg p-3 mb-3 text-sm">
            <span className="font-semibold text-surface-900">Recommended Tool: </span>
            <span className="text-surface-700">{cicd.recommended_tool}</span>
          </div>
          {cicd.pipeline_stages && cicd.pipeline_stages.length > 0 && (
            <div className="space-y-2.5">
              {cicd.pipeline_stages.map((stage, idx) => (
                <div key={idx} className="border-l-2 border-surface-300 pl-3 bg-surface-0 rounded-r-lg py-2 pr-3">
                  <p className="text-sm font-semibold text-surface-900">{stage.stage}</p>
                  <p className="text-xs text-surface-500 mt-0.5">{stage.description}</p>
                  {stage.tools && stage.tools.length > 0 && (
                    <div className="flex gap-1 flex-wrap mt-1.5">
                      {stage.tools.map((t, ti) => (
                        <code key={ti} className="text-[10px] bg-surface-100 px-1.5 py-0.5 rounded text-surface-600">
                          {t}
                        </code>
                      ))}
                    </div>
                  )}
                  {stage.sample_config && (
                    <CodeBlock code={stage.sample_config} label="yaml" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── 7. Assumptions & Prerequisites ──────────────────────

function AssumptionsSection({ plan }: { plan: ModernizationPlan }) {
  const prereqs = plan.executive_overview?.prerequisites ?? [];
  const challenges = plan.executive_overview?.key_challenges ?? [];

  // Derive assumptions from challenges & service mappings as a best-effort
  const assumptions: string[] = [
    'The current codebase compiles/runs successfully in its existing environment.',
    'Source code and all configuration files are accessible and version-controlled.',
    'Required cloud credentials and subscription limits are available for the target environment.',
    'A staging environment will be provisioned for validation before production cutover.',
    'Team members have access to necessary tooling (CLI, IDE, VPN, etc.).',
  ];

  return (
    <div className="space-y-5">
      {prereqs.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-3 flex items-center gap-2">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            Prerequisites
          </h3>
          <ul className="space-y-2">
            {prereqs.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-surface-600 bg-surface-50 border border-surface-200 rounded-lg p-3">
                <span className="w-5 h-5 rounded-full bg-surface-900 text-surface-0 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                  {i + 1}
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-surface-900 mb-3 flex items-center gap-2">
          <DocumentTextIcon className="w-4 h-4 text-surface-400" />
          Assumptions
        </h3>
        <ul className="space-y-1.5">
          {assumptions.map((a, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-surface-600">
              <span className="text-surface-400 mt-0.5">•</span>
              {a}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// ── 8. Risks ────────────────────────────────────────────

function RisksSection({ risks }: { risks: RiskMitigation[] | null }) {
  if (!risks || risks.length === 0) {
    return (
      <div className="text-center py-6">
        <CheckCircleIcon className="w-8 h-8 text-green-500 mx-auto mb-2" />
        <p className="text-sm text-surface-500">No major risks identified.</p>
      </div>
    );
  }

  const catIcons: Record<string, string> = {
    Technical: '🔧', Operational: '⚙️', Organisational: '👥', Data: '🗄️', Security: '🔒',
  };

  return (
    <div className="space-y-3">
      {risks.map((risk, idx) => (
        <Collapsible
          key={idx}
          title={
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-base">{catIcons[risk.category ?? 'Technical'] ?? '⚠️'}</span>
              <span className="font-semibold text-surface-900 flex-1">{risk.risk}</span>
              <div className="flex gap-1.5 flex-shrink-0">
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${impactColour(risk.impact)}`}>
                  IMPACT: {risk.impact?.toUpperCase()}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-surface-100 text-surface-500">
                  PROB: {risk.probability?.toUpperCase()}
                </span>
                {risk.category && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface-100 text-surface-600 font-medium">
                    {risk.category}
                  </span>
                )}
              </div>
            </div>
          }
        >
          <div className="space-y-2.5">
            {risk.description && (
              <p className="text-sm text-surface-600">{risk.description}</p>
            )}
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg p-3">
              <p className="text-xs font-semibold text-green-700 dark:text-green-400 mb-1">✅ Mitigation</p>
              <p className="text-sm text-green-800 dark:text-green-300">{risk.mitigation}</p>
            </div>
            {risk.contingency && (
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">🔄 Contingency</p>
                <p className="text-sm text-amber-800 dark:text-amber-300">{risk.contingency}</p>
              </div>
            )}
            {risk.owner && (
              <p className="text-xs text-surface-400">
                👤 Owner: <strong className="text-surface-600">{risk.owner}</strong>
              </p>
            )}
          </div>
        </Collapsible>
      ))}
    </div>
  );
}

// ── 9. Security Practices ────────────────────────────────

function SecuritySection({ plan }: { plan: ModernizationPlan }) {
  const arch = plan.target_architecture;
  const securityModel = arch?.security_model;

  // Derive cloud-agnostic security practices from architecture
  const practices = [
    {
      category: 'Identity & Access Management',
      items: [
        'Use managed identities / workload identity federation — no service principal secrets in code.',
        'Apply least-privilege RBAC for all services and CI/CD pipelines.',
        'Rotate all credentials and secrets before cutover; use a secrets manager (Key Vault / AWS Secrets Manager / GCP Secret Manager).',
      ],
    },
    {
      category: 'Network Security',
      items: [
        'Deploy services within a private VNet / VPC — no public endpoints unless strictly required.',
        'Use Web Application Firewall (WAF) and DDoS protection in front of public-facing APIs.',
        'Enforce HTTPS / TLS 1.2+ everywhere; use managed certificates.',
        'Segment workloads with network security groups and private endpoints for databases.',
      ],
    },
    {
      category: 'Data Protection',
      items: [
        'Encrypt all data at rest (storage, databases) and in transit.',
        'Classify and tag sensitive data; enforce data-residency requirements.',
        'Enable soft-delete and point-in-time recovery for all databases and blob storage.',
      ],
    },
    {
      category: 'Supply Chain & Code Security',
      items: [
        'Scan container images and dependencies in CI/CD (e.g. Trivy, Dependabot, Snyk).',
        'Pin dependency versions; regularly update and audit third-party packages.',
        'Use signed commits and protected branches with mandatory PR reviews.',
      ],
    },
    {
      category: 'Observability & Incident Response',
      items: [
        'Centralise logs and metrics in a SIEM / monitoring platform.',
        'Set up alerts for anomalous access patterns, failed logins, and cost spikes.',
        'Define a documented incident response runbook before go-live.',
      ],
    },
    {
      category: 'Compliance & Governance',
      items: [
        'Tag all cloud resources with cost center, environment, and owner metadata.',
        'Enable cloud policy / compliance checks (Azure Policy, AWS Config, GCP OrgPolicy).',
        'Conduct a threat model review before production deployment.',
      ],
    },
  ];

  return (
    <div className="space-y-4">
      {securityModel && (
        <div className="bg-surface-50 border border-surface-200 rounded-lg p-3">
          <h3 className="text-sm font-semibold text-surface-900 mb-1.5">Security Architecture Model</h3>
          <p className="text-sm text-surface-700">{securityModel}</p>
        </div>
      )}
      {practices.map((group, gi) => (
        <Collapsible
          key={gi}
          defaultOpen={gi === 0}
          title={
            <span className="font-semibold text-surface-900">
              🔒 {group.category}
            </span>
          }
        >
          <ul className="space-y-1.5">
            {group.items.map((item, ii) => (
              <li key={ii} className="flex items-start gap-2 text-sm text-surface-600">
                <ShieldExclamationIcon className="w-4 h-4 text-surface-400 flex-shrink-0 mt-0.5" />
                {item}
              </li>
            ))}
          </ul>
        </Collapsible>
      ))}
    </div>
  );
}

// ── 10. Testing Strategy ─────────────────────────────────

function TestingSection({ testing }: { testing: ModernizationPlan['testing_strategy'] }) {
  if (!testing) {
    return <p className="text-sm text-surface-400">No testing strategy defined.</p>;
  }

  const groups = [
    { label: '🔬 Pre-Migration Tests', key: 'pre_migration' as const, colour: 'bg-surface-50 border-surface-200 text-surface-800' },
    { label: '🔄 During Migration Tests', key: 'during_migration' as const, colour: 'bg-surface-50 border-surface-200 text-surface-800' },
    { label: '✅ Post-Migration Acceptance Tests', key: 'post_migration' as const, colour: 'bg-surface-50 border-surface-200 text-surface-800' },
  ];

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const items = testing[g.key];
        if (!items || items.length === 0) return null;
        return (
          <div key={g.key} className={`rounded-xl border p-4 ${g.colour}`}>
            <h3 className="text-sm font-semibold mb-2">{g.label}</h3>
            <ul className="space-y-1">
              {items.map((item, i) => (
                <li key={i} className="text-xs flex items-start gap-1.5">
                  <span className="mt-0.5">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      {testing.rollback_plan && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3">
          <h3 className="text-sm font-semibold text-red-700 dark:text-red-400 mb-1.5 flex items-center gap-1.5">
            <ArrowPathIcon className="w-4 h-4" /> Rollback Plan
          </h3>
          <p className="text-sm text-red-800 dark:text-red-300">{testing.rollback_plan}</p>
        </div>
      )}
    </div>
  );
}

// ── 12. Team & Skills ────────────────────────────────────

function TeamSection({ team }: { team: ModernizationPlan['team_and_skills'] }) {
  if (!team) {
    return <p className="text-sm text-surface-400">No team information available.</p>;
  }

  return (
    <div className="space-y-4">
      {team.required_skills && team.required_skills.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-2 flex items-center gap-2">
            <CpuChipIcon className="w-4 h-4 text-surface-400" />
            Required Skills
          </h3>
          <div className="flex flex-wrap gap-2">
            {team.required_skills.map((s, i) => (
              <span key={i} className="px-2.5 py-0.5 bg-surface-100 text-surface-700 border border-surface-200 rounded-full text-xs font-medium">
                🎯 {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {team.training_recommendations && team.training_recommendations.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-surface-900 mb-2 flex items-center gap-2">
            <MapIcon className="w-4 h-4 text-surface-400" />
            Training Recommendations
          </h3>
          <ul className="space-y-1.5">
            {team.training_recommendations.map((t, i) => (
              <li key={i} className="text-sm text-surface-600 flex items-start gap-2">
                <span className="text-surface-400">📚</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      )}

      {team.external_support && (
        <div className="bg-surface-50 border border-surface-200 rounded-lg p-3">
          <h3 className="text-sm font-semibold text-surface-900 mb-1">🤝 External Support</h3>
          <p className="text-sm text-surface-600">{team.external_support}</p>
        </div>
      )}
    </div>
  );
}
