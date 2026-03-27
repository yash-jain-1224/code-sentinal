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
    critical: 'bg-red-100 text-red-700 border-red-200',
    high: 'bg-orange-100 text-orange-700 border-orange-200',
    medium: 'bg-yellow-100 text-yellow-700 border-yellow-200',
    low: 'bg-green-100 text-green-700 border-green-200',
  };
  return map[(impact || 'medium').toLowerCase()] ?? 'bg-neutral-100 text-neutral-600 dark:text-neutral-400 border-neutral-200';
}

function complexityColour(c: string) {
  const map: Record<string, string> = {
    high: 'bg-red-100 text-red-700',
    medium: 'bg-yellow-100 text-yellow-700',
    low: 'bg-green-100 text-green-700',
  };
  return map[(c || 'medium').toLowerCase()] ?? 'bg-neutral-100 text-neutral-600 dark:text-neutral-400';
}

function priorityColour(p: string) {
  const map: Record<string, string> = {
    critical: 'bg-red-100 text-red-700',
    high: 'bg-orange-100 text-orange-700',
    medium: 'bg-yellow-100 text-yellow-700',
    low: 'bg-green-100 text-green-700',
  };
  return map[(p || 'medium').toLowerCase()] ?? 'bg-neutral-100 text-neutral-600 dark:text-neutral-400';
}

function actionColour(a: string) {
  const map: Record<string, string> = {
    modify: 'bg-blue-100 text-blue-700',
    create: 'bg-green-100 text-green-700',
    delete: 'bg-red-100 text-red-700',
    rename: 'bg-yellow-100 text-yellow-700',
  };
  return map[(a || 'modify').toLowerCase()] ?? 'bg-neutral-100 text-neutral-600 dark:text-neutral-400';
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
      <div className="flex items-center justify-between px-5 py-3 border-b border-neutral-100 dark:border-dark-border bg-neutral-50/50 dark:bg-dark-secondary/50">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-neutral-100 dark:bg-dark-tertiary text-neutral-700 dark:text-neutral-300 flex items-center justify-center flex-shrink-0">
            <Icon className="w-3.5 h-3.5" />
          </div>
          <h2 className="text-sm font-bold text-neutral-900 dark:text-neutral-100">{title}</h2>
          {badge && (
            <span className="ml-1 px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-dark-tertiary text-neutral-700 dark:text-neutral-300 text-xxs font-semibold">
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
    <div className="border border-neutral-100 dark:border-dark-border rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-neutral-50 dark:bg-dark-secondary hover:bg-neutral-100 dark:hover:bg-dark-hover transition-colors text-left"
      >
        <span className="font-medium text-xs text-neutral-800 dark:text-neutral-200">{title}</span>
        <ChevronDownIcon
          className={`w-4 h-4 text-neutral-400 dark:text-neutral-500 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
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
            <div className="px-4 pb-4 pt-3">{children}</div>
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
        <span className="text-xs text-neutral-400 dark:text-neutral-500 font-mono">{label || 'code'}</span>
        <button
          onClick={copy}
          className="text-xs text-neutral-400 dark:text-neutral-500 hover:text-white transition-colors"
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
        <ExclamationTriangleIcon className="w-12 h-12 text-red-400" />
        <p className="text-neutral-600 dark:text-neutral-400 font-medium">{error || 'Plan not found'}</p>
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
      <aside className="hidden xl:flex xl:flex-col w-48 flex-shrink-0 overflow-y-auto py-2">
        <p className="text-xxs font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider px-2 mb-2.5">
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
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xxs font-medium transition-colors ${
              activeSection === id
                ? 'bg-neutral-100 dark:bg-dark-tertiary text-neutral-900 dark:text-neutral-100'
                : 'text-neutral-400 dark:text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-dark-hover'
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
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate(`/modernize/${projectId}`)}
              className="p-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-dark-hover transition-colors flex-shrink-0"
            >
              <ArrowLeftIcon className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-2 flex-wrap">
                <RocketLaunchIcon className="w-5 h-5 text-neutral-400 dark:text-neutral-500" />
                Modernization Plan
              </h1>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {transformLabel}
                <span className="mx-1.5 text-neutral-300 dark:text-neutral-600">→</span>
                {cloudLabel}
              </p>
            </div>
          </div>
          {plan.status === 'completed' && (
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => handleDownload('docx')}
                disabled={downloading !== null}
                className="btn-secondary inline-flex items-center gap-1.5 text-xs py-1.5 px-3 disabled:opacity-50"
              >
                {downloading === 'docx' ? (
                  <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="w-3.5 h-3.5" />
                )}
                DOCX
              </button>
              <button
                onClick={() => handleDownload('pdf')}
                disabled={downloading !== null}
                className="btn-primary inline-flex items-center gap-1.5 text-xs py-1.5 px-3 disabled:opacity-50"
              >
                {downloading === 'pdf' ? (
                  <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowDownTrayIcon className="w-3.5 h-3.5" />
                )}
                PDF
              </button>
            </div>
          )}
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {[
            { label: 'Migration Steps', value: stepCount, colour: 'text-neutral-900 dark:text-neutral-100', bg: 'bg-neutral-50 dark:bg-dark-tertiary border-neutral-100 dark:border-dark-border' },
            { label: 'Files to Change', value: fileCount, colour: 'text-blue-700 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/20 border-blue-100 dark:border-blue-800/50' },
            { label: 'Identified Risks', value: riskCount, colour: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-900/20 border-red-100 dark:border-red-800/50' },
          ].map((s) => (
            <div key={s.label} className={`rounded-xl border p-3 text-center ${s.bg}`}>
              <div className={`text-xl font-extrabold ${s.colour}`}>{s.value}</div>
              <div className="text-xxs text-neutral-500 dark:text-neutral-400 mt-0.5">{s.label}</div>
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
        <div className="rounded-xl bg-gradient-to-r from-primary-50 to-purple-50 border border-primary-100 p-4">
          <p className="text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">{ov.strategy_rationale}</p>
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="bg-neutral-50 border border-neutral-100 rounded-xl p-3 text-center">
          <p className="text-xs text-neutral-400 dark:text-neutral-500 uppercase tracking-wide mb-1">Strategy</p>
          <p className="font-bold text-neutral-800 dark:text-neutral-200">{transformLabel}</p>
        </div>
        <div className="bg-neutral-50 border border-neutral-100 rounded-xl p-3 text-center">
          <p className="text-xs text-neutral-400 dark:text-neutral-500 uppercase tracking-wide mb-1">Target Cloud</p>
          <p className="font-bold text-neutral-800 dark:text-neutral-200">{cloudLabel}</p>
        </div>
      </div>

      {/* Key challenges */}
      {ov?.key_challenges && ov.key_challenges.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2 flex items-center gap-2">
            <ExclamationTriangleIcon className="w-4 h-4 text-yellow-500" />
            Key Challenges
          </h3>
          <ul className="space-y-1.5">
            {ov.key_challenges.map((c, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-400">
                <span className="mt-0.5 flex-shrink-0 w-5 h-5 rounded-full bg-yellow-100 text-yellow-700 flex items-center justify-center text-xs font-bold">{i + 1}</span>
                {c}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Success criteria */}
      {ov?.success_criteria && ov.success_criteria.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2 flex items-center gap-2">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            Success Criteria
          </h3>
          <ul className="space-y-1.5">
            {ov.success_criteria.map((s, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-400">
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
    return <p className="text-sm text-neutral-400 dark:text-neutral-500">No migration steps available.</p>;
  }

  return (
    <div className="space-y-3">
      {steps.map((step, idx) => (
        <Collapsible
          key={idx}
          defaultOpen={idx === 0}
          title={
            <div className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-full bg-primary-600 text-white flex items-center justify-center text-xs font-bold flex-shrink-0">
                {step.step ?? idx + 1}
              </div>
              <div className="flex-1 min-w-0">
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">{step.title}</span>
                {step.phase && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[10px] font-semibold">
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
            <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">{step.description}</p>

            {/* Meta row */}
            <div className="flex flex-wrap gap-3 text-xs text-neutral-500 dark:text-neutral-400">
              {step.owner && (
                <span className="flex items-center gap-1">
                  <UserGroupIcon className="w-3.5 h-3.5" /> Owner: <strong>{step.owner}</strong>
                </span>
              )}
            </div>

            {/* Files involved */}
            {step.files_involved && step.files_involved.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">📁 Files Involved</p>
                <div className="flex flex-wrap gap-1.5">
                  {step.files_involved.map((f, i) => (
                    <code key={i} className="text-[10px] bg-neutral-100 px-2 py-0.5 rounded font-mono text-neutral-700 dark:text-neutral-300">
                      {f}
                    </code>
                  ))}
                </div>
              </div>
            )}

            {/* Sub-tasks */}
            {step.sub_tasks && step.sub_tasks.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-2">🔧 Sub-tasks</p>
                <div className="space-y-2.5 border-l-2 border-neutral-200 pl-3">
                  {step.sub_tasks.map((st, i) => (
                    <div key={i}>
                      <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">▸ {st.task}</p>
                      {st.command_or_code && (
                        <CodeBlock code={st.command_or_code} label="command / code" />
                      )}
                      {st.notes && (
                        <p className="text-xs text-neutral-400 dark:text-neutral-500 italic mt-1">💡 {st.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Acceptance criteria */}
            {step.acceptance_criteria && step.acceptance_criteria.length > 0 && (
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800/50 rounded-lg p-3">
                <p className="text-xs font-semibold text-green-700 mb-1.5">✅ Acceptance Criteria</p>
                <ul className="space-y-1">
                  {step.acceptance_criteria.map((c, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs text-green-800">
                      <CheckCircleIcon className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Step risks */}
            {step.risks && step.risks.length > 0 && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/50 rounded-lg p-3">
                <p className="text-xs font-semibold text-red-700 mb-1.5">⚠️ Step Risks</p>
                <ul className="space-y-1">
                  {step.risks.map((r, i) => (
                    <li key={i} className="text-xs text-red-700">• {r}</li>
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
              filter === a ? 'bg-primary-600 text-white' : 'bg-neutral-100 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-200'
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
              <code className="text-xs font-mono text-neutral-700 dark:text-neutral-300 truncate">{fc.file}</code>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-neutral-600 dark:text-neutral-400">{fc.reason}</p>
            {fc.specific_changes?.map((ch, ci) => (
              <div key={ci} className="border border-neutral-100 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${priorityColour(ch.priority)}`}>
                    {ch.priority.toUpperCase()}
                  </span>
                  <span className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">{ch.change_type}</span>
                </div>
                <p className="text-xs text-neutral-600 dark:text-neutral-400">{ch.description}</p>
                {(ch.before_hint || ch.after_hint) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ch.before_hint && (
                      <div>
                        <p className="text-[10px] font-bold text-red-500 mb-1">BEFORE</p>
                        <pre className="bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/50 text-red-800 dark:text-red-400 text-xs p-2 rounded overflow-x-auto font-mono whitespace-pre-wrap">
                          {ch.before_hint}
                        </pre>
                      </div>
                    )}
                    {ch.after_hint && (
                      <div>
                        <p className="text-[10px] font-bold text-green-500 mb-1">AFTER</p>
                        <pre className="bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800/50 text-green-800 dark:text-green-400 text-xs p-2 rounded overflow-x-auto font-mono whitespace-pre-wrap">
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
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-3 flex items-center gap-2">
            <ArrowsRightLeftIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
            Service Mapping
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-neutral-100 text-neutral-400 dark:text-neutral-500 uppercase tracking-wide">
                  <th className="text-left py-2 pr-3">Current</th>
                  <th className="text-left py-2 pr-3">Target</th>
                  <th className="text-left py-2 pr-3">Cloud Service</th>
                  <th className="text-left py-2 pr-3">Complexity</th>
                  <th className="text-left py-2 pr-3">Data Migration</th>
                  <th className="text-left py-2">Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50 dark:divide-neutral-800">
                {services.map((svc, idx) => (
                  <tr key={idx} className="hover:bg-neutral-50 dark:hover:bg-dark-hover">
                    <td className="py-2.5 pr-3">
                      <code className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 px-1.5 py-0.5 rounded">{svc.current}</code>
                    </td>
                    <td className="py-2.5 pr-3">
                      <code className="bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 px-1.5 py-0.5 rounded">{svc.target}</code>
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-primary-700 dark:text-primary-300">{svc.cloud_service}</td>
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
                    <td className="py-2.5 text-neutral-500 dark:text-neutral-400">
                      <div>{svc.rationale}</div>
                      {svc.config_changes && svc.config_changes.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-neutral-400 dark:text-neutral-500">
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
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-3 flex items-center gap-2">
            <BuildingOfficeIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
            Infrastructure as Code
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div className="bg-cyan-50 dark:bg-cyan-900/20 border border-cyan-100 dark:border-cyan-800/50 rounded-xl p-3">
              <p className="text-xs text-cyan-500 font-semibold mb-0.5">Recommended Tool</p>
              <p className="text-base font-bold text-cyan-800">{iac.tool}</p>
            </div>
            {iac.repository_structure && (
              <div className="bg-neutral-50 border border-neutral-100 rounded-xl p-3">
                <p className="text-xs text-neutral-400 dark:text-neutral-500 font-semibold mb-0.5">Repo Structure</p>
                <p className="text-xs text-neutral-700 dark:text-neutral-300">{iac.repository_structure}</p>
              </div>
            )}
          </div>
          {iac.key_resources && iac.key_resources.length > 0 && (
            <div className="mb-3">
              <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 mb-1.5">Key Resources to Provision</p>
              <ul className="flex flex-wrap gap-1.5">
                {iac.key_resources.map((r, i) => (
                  <li key={i} className="bg-neutral-100 text-neutral-700 dark:text-neutral-300 text-xs px-2 py-0.5 rounded">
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
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-3 flex items-center gap-2">
            <BoltIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
            CI/CD Pipeline
          </h3>
          <div className="bg-primary-50 border border-primary-100 rounded-xl p-3 mb-3 text-sm">
            <span className="font-semibold text-primary-700">Recommended Tool: </span>
            <span className="text-primary-800">{cicd.recommended_tool}</span>
          </div>
          {cicd.pipeline_stages && cicd.pipeline_stages.length > 0 && (
            <div className="space-y-2.5">
              {cicd.pipeline_stages.map((stage, idx) => (
                <div key={idx} className="border-l-4 border-primary-300 pl-3 bg-white rounded-r-lg py-2 pr-3">
                  <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{stage.stage}</p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">{stage.description}</p>
                  {stage.tools && stage.tools.length > 0 && (
                    <div className="flex gap-1 flex-wrap mt-1.5">
                      {stage.tools.map((t, ti) => (
                        <code key={ti} className="text-[10px] bg-neutral-100 px-1.5 py-0.5 rounded text-neutral-600 dark:text-neutral-400">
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
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-3 flex items-center gap-2">
            <CheckCircleIcon className="w-4 h-4 text-green-500" />
            Prerequisites
          </h3>
          <ul className="space-y-2">
            {prereqs.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-400 bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800/50 rounded-lg p-3">
                <span className="w-5 h-5 rounded-full bg-green-500 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                  {i + 1}
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-3 flex items-center gap-2">
          <DocumentTextIcon className="w-4 h-4 text-blue-400" />
          Assumptions
        </h3>
        <ul className="space-y-1.5">
          {assumptions.map((a, i) => (
            <li key={i} className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-400">
              <span className="text-blue-400 mt-0.5">•</span>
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
        <CheckCircleIcon className="w-10 h-10 text-green-400 mx-auto mb-2" />
        <p className="text-sm text-neutral-500 dark:text-neutral-400">No major risks identified.</p>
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
              <span className="font-semibold text-neutral-800 dark:text-neutral-200 flex-1">{risk.risk}</span>
              <div className="flex gap-1.5 flex-shrink-0">
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${impactColour(risk.impact)}`}>
                  IMPACT: {risk.impact?.toUpperCase()}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-neutral-100 text-neutral-500 dark:text-neutral-400">
                  PROB: {risk.probability?.toUpperCase()}
                </span>
                {risk.category && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-600 font-medium">
                    {risk.category}
                  </span>
                )}
              </div>
            </div>
          }
        >
          <div className="space-y-2.5">
            {risk.description && (
              <p className="text-sm text-neutral-600 dark:text-neutral-400">{risk.description}</p>
            )}
            <div className="bg-green-50 dark:bg-green-900/20 border border-green-100 dark:border-green-800/50 rounded-lg p-3">
              <p className="text-xs font-semibold text-green-700 mb-1">✅ Mitigation</p>
              <p className="text-sm text-green-800">{risk.mitigation}</p>
            </div>
            {risk.contingency && (
              <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-100 dark:border-yellow-800/50 rounded-lg p-3">
                <p className="text-xs font-semibold text-yellow-700 mb-1">🔄 Contingency</p>
                <p className="text-sm text-yellow-800">{risk.contingency}</p>
              </div>
            )}
            {risk.owner && (
              <p className="text-xs text-neutral-400 dark:text-neutral-500">
                👤 Owner: <strong className="text-neutral-600 dark:text-neutral-400">{risk.owner}</strong>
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
        <div className="bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/50 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-indigo-700 mb-1.5">Security Architecture Model</h3>
          <p className="text-sm text-indigo-800">{securityModel}</p>
        </div>
      )}
      {practices.map((group, gi) => (
        <Collapsible
          key={gi}
          defaultOpen={gi === 0}
          title={
            <span className="font-semibold text-neutral-800 dark:text-neutral-200">
              🔒 {group.category}
            </span>
          }
        >
          <ul className="space-y-1.5">
            {group.items.map((item, ii) => (
              <li key={ii} className="flex items-start gap-2 text-sm text-neutral-600 dark:text-neutral-400">
                <ShieldExclamationIcon className="w-4 h-4 text-indigo-400 flex-shrink-0 mt-0.5" />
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
    return <p className="text-sm text-neutral-400 dark:text-neutral-500">No testing strategy defined.</p>;
  }

  const groups = [
    { label: '🔬 Pre-Migration Tests', key: 'pre_migration' as const, colour: 'bg-blue-50 border-blue-100 text-blue-800' },
    { label: '🔄 During Migration Tests', key: 'during_migration' as const, colour: 'bg-yellow-50 border-yellow-100 text-yellow-800' },
    { label: '✅ Post-Migration Acceptance Tests', key: 'post_migration' as const, colour: 'bg-green-50 border-green-100 text-green-800' },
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
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-red-700 mb-2 flex items-center gap-1.5">
            <ArrowPathIcon className="w-4 h-4" /> Rollback Plan
          </h3>
          <p className="text-sm text-red-800">{testing.rollback_plan}</p>
        </div>
      )}
    </div>
  );
}

// ── 12. Team & Skills ────────────────────────────────────

function TeamSection({ team }: { team: ModernizationPlan['team_and_skills'] }) {
  if (!team) {
    return <p className="text-sm text-neutral-400 dark:text-neutral-500">No team information available.</p>;
  }

  return (
    <div className="space-y-4">
      {team.required_skills && team.required_skills.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2 flex items-center gap-2">
            <CpuChipIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
            Required Skills
          </h3>
          <div className="flex flex-wrap gap-2">
            {team.required_skills.map((s, i) => (
              <span key={i} className="px-3 py-1 bg-primary-50 text-primary-700 border border-primary-100 rounded-full text-xs font-medium">
                🎯 {s}
              </span>
            ))}
          </div>
        </div>
      )}

      {team.training_recommendations && team.training_recommendations.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2 flex items-center gap-2">
            <MapIcon className="w-4 h-4 text-neutral-400 dark:text-neutral-500" />
            Training Recommendations
          </h3>
          <ul className="space-y-1.5">
            {team.training_recommendations.map((t, i) => (
              <li key={i} className="text-sm text-neutral-600 dark:text-neutral-400 flex items-start gap-2">
                <span className="text-blue-400">📚</span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      )}

      {team.external_support && (
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/50 rounded-xl p-4">
          <h3 className="text-sm font-semibold text-blue-700 mb-1.5">🤝 External Support</h3>
          <p className="text-sm text-blue-800">{team.external_support}</p>
        </div>
      )}
    </div>
  );
}
