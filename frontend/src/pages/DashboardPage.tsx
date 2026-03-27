/**
 * Dashboard page — enterprise-grade, high-density, Stripe/Linear/Vercel-inspired.
 *
 * Layout inspired by Quantico analytics dashboard:
 *   • Row 1 — 4 KPI stat cards (full-width)
 *   • Row 2 — Analysis Activity bar chart (2/3) + Status Donut (1/3)
 *   • Row 3 — Score Gauges (3 cards) spanning left 2/3, right 1/3 split for
 *             Quality Distribution + Top Languages (horizontal bars)
 *   • Row 4 — Recent Activity timeline inside card on the right
 *   • Row 5 — Recent Projects table (full-width)
 *
 * Uses recharts (already installed) for bar chart + pie/donut.
 * NO business-logic or API changes.
 */
import { useEffect, useRef, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProjectsStore } from '@/store';
import {
  FolderIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentChartBarIcon,
  ChartBarIcon,
  ShieldCheckIcon,
  CloudIcon,
  BoltIcon,
  DocumentTextIcon,
  CodeBracketIcon,
  EyeIcon,
  ArrowPathIcon,
  PlayIcon,
  ArrowUpTrayIcon,
  CheckIcon,
  XMarkIcon,
  QueueListIcon,
  SparklesIcon,
  RocketLaunchIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ArrowsRightLeftIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline';
import type { Project } from '@/types';

/* ═══════════════════════════════════════════════════════════════════════════
   Helpers
   ═══════════════════════════════════════════════════════════════════════════ */

function relativeTime(dateStr: string): string {
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  const diffMs = now - then;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function scoreColor(score: number | null) {
  if (score === null) return 'text-neutral-300 dark:text-neutral-600';
  if (score >= 70) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 40) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

function scoreBg(score: number | null) {
  if (score === null) return 'bg-neutral-200 dark:bg-neutral-700';
  if (score >= 70) return 'bg-emerald-500';
  if (score >= 40) return 'bg-amber-500';
  return 'bg-red-500';
}

function scoreLabel(score: number | null): string {
  if (score === null) return '—';
  if (score >= 70) return 'High';
  if (score >= 40) return 'Medium';
  return 'Low';
}

/* ═══════════════════════════════════════════════════════════════════════════
   KPI Card (Top Row)
   ═══════════════════════════════════════════════════════════════════════════ */

function KpiCard({
  icon: Icon,
  iconColor,
  label,
  value,
  sub,
  trend,
  trendUp,
  isLoading,
}: {
  icon: React.ElementType;
  iconColor?: string;
  label: string;
  value: number | string;
  sub?: string;
  trend?: string;
  trendUp?: boolean;
  isLoading?: boolean;
}) {
  if (isLoading) {
    return (
      <div className="card px-4 py-3 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg skeleton flex-shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="h-2.5 w-16 skeleton rounded" />
          <div className="h-5 w-10 skeleton rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="card px-4 py-3 flex items-center gap-3 group hover:shadow-sm transition-shadow duration-150">
      <div className="w-9 h-9 rounded-lg bg-neutral-50 dark:bg-neutral-800/60 flex items-center justify-center flex-shrink-0 border border-neutral-100 dark:border-neutral-700/50">
        <Icon className={`w-4 h-4 ${iconColor ?? 'text-neutral-500 dark:text-neutral-400'}`} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xxs font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider leading-none mb-1">{label}</p>
        <div className="flex items-baseline gap-2">
          <span className="text-xl font-bold text-neutral-900 dark:text-white leading-none">{value}</span>
          {sub && (
            <span className="text-xxs text-neutral-400 dark:text-neutral-500 truncate">{sub}</span>
          )}
          {trend && (
            <span className={`text-xxs font-semibold ${trendUp ? 'text-emerald-500' : 'text-red-500'}`}>
              {trendUp ? '↑' : '↓'} {trend}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Capabilities Card
   ═══════════════════════════════════════════════════════════════════════════ */

const CAPABILITIES = [
  {
    icon: ChartBarIcon,
    color: 'text-emerald-500',
    bg: 'bg-emerald-50 dark:bg-emerald-900/20',
    title: 'Code Quality Analysis',
    description: 'Deep static analysis of code smells, maintainability, readability, and technical debt across your entire codebase.',
  },
  {
    icon: ShieldCheckIcon,
    color: 'text-blue-500',
    bg: 'bg-blue-50 dark:bg-blue-900/20',
    title: 'Security Assessment',
    description: 'Automated detection of vulnerabilities, secret leakage, insecure patterns, and OWASP Top 10 risks.',
  },
  {
    icon: CloudIcon,
    color: 'text-violet-500',
    bg: 'bg-violet-50 dark:bg-violet-900/20',
    title: 'Cloud Readiness',
    description: 'Evaluate containerisation maturity, 12-factor compliance, and Azure/AWS/GCP migration readiness.',
  },
  {
    icon: BoltIcon,
    color: 'text-amber-500',
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    title: 'Performance & Scalability',
    description: 'Identify bottlenecks, N+1 queries, blocking I/O, and horizontal scaling blockers before they hit production.',
  },
  {
    icon: CodeBracketIcon,
    color: 'text-pink-500',
    bg: 'bg-pink-50 dark:bg-pink-900/20',
    title: 'Tech Stack Detection',
    description: 'Automatically fingerprint languages, frameworks, and dependency versions with risk and freshness indicators.',
  },
  {
    icon: DocumentChartBarIcon,
    color: 'text-teal-500',
    bg: 'bg-teal-50 dark:bg-teal-900/20',
    title: 'Executive Reports',
    description: 'Generate boardroom-ready PDF/Docx reports with prioritised findings and actionable recommendations.',
  },
];

function CapabilitiesCard() {
  return (
    <div className="card px-5 py-4">
      <p className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5 mb-4">
        <SparklesIcon className="w-3.5 h-3.5 text-neutral-400" />
        Platform Capabilities
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {CAPABILITIES.map((cap) => (
          <div key={cap.title} className="flex gap-3 p-3 rounded-lg border border-neutral-100 dark:border-neutral-800/60 hover:border-neutral-200 dark:hover:border-neutral-700/60 hover:shadow-sm transition-all duration-150">
            <div className={`w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 ${cap.bg}`}>
              <cap.icon className={`w-3.5 h-3.5 ${cap.color}`} />
            </div>
            <div className="min-w-0">
              <p className="text-xxs font-semibold text-neutral-800 dark:text-neutral-100 leading-tight mb-1">{cap.title}</p>
              <p className="text-xxs text-neutral-400 dark:text-neutral-500 leading-relaxed">{cap.description}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Score Gauge Card (Average Scores)
   ═══════════════════════════════════════════════════════════════════════════ */

function ScoreGauge({ label, value, icon: Icon, isLoading }: { label: string; value: number | null; icon: React.ElementType; isLoading?: boolean }) {
  const score = value ?? 0;
  const rounded = value !== null ? Math.round(value) : null;

  if (isLoading) {
    return (
      <div className="card px-4 py-3 space-y-2">
        <div className="flex items-center gap-2"><div className="w-3.5 h-3.5 skeleton rounded" /><div className="h-2.5 w-20 skeleton rounded" /></div>
        <div className="h-5 w-12 skeleton rounded" />
        <div className="h-1.5 skeleton rounded-full" />
      </div>
    );
  }

  return (
    <div className="card px-4 py-3 group hover:shadow-sm transition-shadow duration-150">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <Icon className={`w-3.5 h-3.5 ${scoreColor(value)}`} />
          <span className="text-xxs font-medium text-neutral-500 dark:text-neutral-400 uppercase tracking-wider">{label}</span>
        </div>
        <span className={`text-xxs font-semibold px-1.5 py-0.5 rounded ${
          rounded !== null && rounded >= 70 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
            : rounded !== null && rounded >= 40 ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
              : rounded !== null ? 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                : 'bg-neutral-50 text-neutral-400 dark:bg-neutral-800 dark:text-neutral-500'
        }`}>{scoreLabel(value)}</span>
      </div>
      <div className="flex items-baseline gap-1.5 mb-2">
        <span className={`text-xl font-bold leading-none ${scoreColor(value)}`}>{rounded ?? '—'}</span>
        <span className="text-xxs text-neutral-400">/100</span>
      </div>
      <div className="h-1.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ease-out ${scoreBg(value)}`} style={{ width: `${Math.min(score, 100)}%` }} />
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Quality Distribution
   ═══════════════════════════════════════════════════════════════════════════ */

function ScoreDistribution({ projects, isLoading }: { projects: Project[]; isLoading: boolean }) {
  const { high, medium, low, unscored } = useMemo(() => {
    let high = 0, medium = 0, low = 0, unscored = 0;
    for (const p of projects) {
      const s = p.code_quality_score;
      if (s === null || s === undefined) unscored++;
      else if (s >= 70) high++;
      else if (s >= 40) medium++;
      else low++;
    }
    return { high, medium, low, unscored };
  }, [projects]);

  const scored = high + medium + low;
  const total = scored || 1;
  const segments = [
    { label: 'High (≥70)', count: high, pct: Math.round((high / total) * 100), color: 'bg-emerald-500', textColor: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Medium (40–69)', count: medium, pct: Math.round((medium / total) * 100), color: 'bg-amber-500', textColor: 'text-amber-600 dark:text-amber-400' },
    { label: 'Low (<40)', count: low, pct: Math.round((low / total) * 100), color: 'bg-red-500', textColor: 'text-red-600 dark:text-red-400' },
    { label: 'Not Scored', count: unscored, pct: 0, color: 'bg-neutral-300 dark:bg-neutral-600', textColor: 'text-neutral-500 dark:text-neutral-400' },
  ];

  if (isLoading) {
    return (
      <div className="card px-4 py-3 space-y-3">
        <div className="h-2.5 w-32 skeleton rounded" />
        <div className="h-2 skeleton rounded-full" />
        <div className="space-y-2">{[1, 2, 3, 4].map(i => <div key={i} className="h-2.5 w-24 skeleton rounded" />)}</div>
      </div>
    );
  }

}

/* ═══════════════════════════════════════════════════════════════════════════
   Top Languages — horizontal bar style (like "Customers Active" in ref)
   ═══════════════════════════════════════════════════════════════════════════ */

const LANG_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];

function TopLanguages({ projects, isLoading }: { projects: Project[]; isLoading: boolean }) {
  const langs = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of projects) {
      for (const l of (p.languages_detected ?? [])) {
        map.set(l, (map.get(l) ?? 0) + 1);
      }
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [projects]);

  const maxCount = langs.length > 0 ? langs[0][1] : 1;

  if (isLoading) {
    return (
      <div className="card px-4 py-4 space-y-2.5 h-full">
        <div className="h-2.5 w-28 skeleton rounded" />
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-2.5 w-16 skeleton rounded" />
            <div className="flex-1 h-3 skeleton rounded" />
            <div className="h-2.5 w-8 skeleton rounded" />
          </div>
        ))}
      </div>
    );
  }

  if (langs.length === 0) {
    return (
      <div className="card px-4 py-4 h-full">
        <p className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5">
          <CodeBracketIcon className="w-3.5 h-3.5 text-neutral-400" /> Top Languages
        </p>
        <p className="text-xxs text-neutral-400 mt-2">No language data yet</p>
      </div>
    );
  }

  return (
    <div className="card px-4 py-4 h-full flex flex-col">
      <p className="text-xs font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5 mb-3">
        <CodeBracketIcon className="w-3.5 h-3.5 text-neutral-400" /> Top Languages
      </p>
      <div className="flex-1 space-y-2.5">
        {langs.map(([lang, count], i) => {
          const pct = Math.round((count / maxCount) * 100);
          return (
            <div key={lang} className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 w-[110px] flex-shrink-0">
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: LANG_COLORS[i % LANG_COLORS.length] }} />
                <span className="text-xxs font-medium text-neutral-700 dark:text-neutral-200 truncate">{lang}</span>
              </div>
              <div className="flex-1 h-2.5 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: LANG_COLORS[i % LANG_COLORS.length] }} />
              </div>
              <span className="text-xxs font-semibold text-neutral-500 dark:text-neutral-400 tabular-nums w-8 text-right">{count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Activity Timeline
   ═══════════════════════════════════════════════════════════════════════════ */

interface TimelineEvent { id: string; icon: React.ElementType; iconColor: string; text: string; sub: string; time: string; sortKey: number }

function ActivityTimeline({ projects, isLoading }: { projects: Project[]; isLoading: boolean }) {
  const events = useMemo(() => {
    const ev: TimelineEvent[] = [];
    for (const p of projects.slice(0, 15)) {
      ev.push({ id: `${p.id}-created`, icon: ArrowUpTrayIcon, iconColor: 'text-neutral-500', text: p.name, sub: 'Project created', time: p.created_at, sortKey: new Date(p.created_at).getTime() });
      if (p.analysis_started_at) {
        ev.push({ id: `${p.id}-started`, icon: PlayIcon, iconColor: 'text-blue-500', text: p.name, sub: 'Analysis started', time: p.analysis_started_at, sortKey: new Date(p.analysis_started_at).getTime() });
      }
      if (p.status === 'completed' && p.analysis_completed_at) {
        ev.push({ id: `${p.id}-done`, icon: CheckIcon, iconColor: 'text-emerald-500', text: p.name, sub: 'Analysis completed', time: p.analysis_completed_at, sortKey: new Date(p.analysis_completed_at).getTime() });
      }
      if (p.status === 'failed') {
        ev.push({ id: `${p.id}-fail`, icon: XMarkIcon, iconColor: 'text-red-500', text: p.name, sub: 'Analysis failed', time: p.updated_at, sortKey: new Date(p.updated_at).getTime() });
      }
    }
    return ev.sort((a, b) => b.sortKey - a.sortKey).slice(0, 10);
  }, [projects]);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <div className="h-2.5 w-28 skeleton rounded" />
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="flex gap-2.5 items-start">
            <div className="w-5 h-5 skeleton rounded-full flex-shrink-0" />
            <div className="flex-1 space-y-1"><div className="h-2.5 w-32 skeleton rounded" /><div className="h-2 w-20 skeleton rounded" /></div>
          </div>
        ))}
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div>
        <p className="text-xxs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-2.5">Activity</p>
        <p className="text-xxs text-neutral-400">No activity yet</p>
      </div>
    );
  }

  return (
    <div>
      <p className="text-xxs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-3">Recent Activity</p>
      <div className="space-y-0">
        {events.map((ev, idx) => (
          <div key={ev.id} className="flex gap-2.5 items-start group relative">
            {idx < events.length - 1 && <div className="absolute left-[9px] top-5 w-px h-[calc(100%)] bg-neutral-100 dark:bg-neutral-800" />}
            <div className="w-[18px] h-[18px] rounded-full flex items-center justify-center flex-shrink-0 z-10 border border-neutral-100 dark:border-neutral-700/50 bg-white dark:bg-dark-card">
              <ev.icon className={`w-2.5 h-2.5 ${ev.iconColor}`} />
            </div>
            <div className="flex-1 min-w-0 pb-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xxs font-medium text-neutral-700 dark:text-neutral-200 truncate">{ev.text}</p>
                <span className="text-xxs text-neutral-400 dark:text-neutral-500 whitespace-nowrap flex-shrink-0">{relativeTime(ev.time)}</span>
              </div>
              <p className="text-xxs text-neutral-400 dark:text-neutral-500 leading-tight">{ev.sub}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Status Badge
   ═══════════════════════════════════════════════════════════════════════════ */

function StatusBadge({ status }: { status: string }) {
  const cfg: Record<string, { cls: string; dot: string }> = {
    completed:  { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-400 dark:border-emerald-800/40', dot: 'bg-emerald-500' },
    analyzing:  { cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800/40', dot: 'bg-blue-500' },
    processing: { cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800/40', dot: 'bg-blue-500 animate-pulse' },
    queued:     { cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800/40', dot: 'bg-amber-500' },
    uploaded:   { cls: 'bg-neutral-50 text-neutral-600 border-neutral-200 dark:bg-neutral-800/40 dark:text-neutral-400 dark:border-neutral-700/50', dot: 'bg-neutral-400' },
    created:    { cls: 'bg-neutral-50 text-neutral-600 border-neutral-200 dark:bg-neutral-800/40 dark:text-neutral-400 dark:border-neutral-700/50', dot: 'bg-neutral-400' },
    failed:     { cls: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800/40', dot: 'bg-red-500' },
  };
  const c = cfg[status] ?? cfg.created;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xxs font-medium border ${c.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${c.dot}`} />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Inline Mini Score Bar
   ═══════════════════════════════════════════════════════════════════════════ */

function InlineScoreBar({ score }: { score: number | null }) {
  if (score === null) return <span className="text-xxs text-neutral-300 dark:text-neutral-600">—</span>;
  const rounded = Math.round(score);
  return (
    <div className="flex items-center gap-1.5 min-w-[80px]">
      <span className={`text-xxs font-semibold tabular-nums w-5 text-right ${scoreColor(score)}`}>{rounded}</span>
      <div className="flex-1 h-1 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-500 ${scoreBg(score)}`} style={{ width: `${Math.min(rounded, 100)}%` }} />
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Project Row
   ═══════════════════════════════════════════════════════════════════════════ */

function ProjectRow({ project }: { project: Project }) {
  const navigate = useNavigate();
  const [hovered, setHovered] = useState(false);
  const FileIcon = (project.file_name?.endsWith('.zip')) ? FolderIcon : DocumentTextIcon;

  return (
    <tr
      className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/30 cursor-pointer transition-colors duration-100 group"
      onClick={() => navigate(`/projects/${project.id}`)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <td className="px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-neutral-50 dark:bg-neutral-800/60 flex items-center justify-center flex-shrink-0 border border-neutral-100 dark:border-neutral-700/50">
            <FileIcon className="w-3 h-3 text-neutral-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-neutral-900 dark:text-white truncate leading-tight">{project.name}</p>
            <p className="text-xxs text-neutral-400 truncate leading-tight">{project.file_name || '—'}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-2"><StatusBadge status={project.status} /></td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap gap-1">
          {(project.languages_detected ?? []).slice(0, 3).map(l => (
            <span key={l} className="text-xxs px-1.5 py-0.5 rounded bg-neutral-50 dark:bg-neutral-800/50 text-neutral-500 dark:text-neutral-400 border border-neutral-100 dark:border-neutral-700/50">{l}</span>
          ))}
          {!project.languages_detected?.length && <span className="text-xxs text-neutral-300 dark:text-neutral-600">—</span>}
        </div>
      </td>
      <td className="px-3 py-2">
        <div className="space-y-1">
          <InlineScoreBar score={project.code_quality_score} />
          <InlineScoreBar score={project.security_score} />
        </div>
      </td>
      <td className="px-3 py-2 text-xxs text-neutral-400 tabular-nums whitespace-nowrap">{relativeTime(project.created_at)}</td>
      <td className="px-2 py-2 w-[72px]">
        <div className={`flex items-center gap-1 transition-opacity duration-100 ${hovered ? 'opacity-100' : 'opacity-0'}`}>
          <button title="View" onClick={(e) => { e.stopPropagation(); navigate(`/projects/${project.id}`); }} className="w-6 h-6 flex items-center justify-center rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors">
            <EyeIcon className="w-3.5 h-3.5" />
          </button>
          <button title="Re-run" onClick={(e) => { e.stopPropagation(); }} className="w-6 h-6 flex items-center justify-center rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition-colors">
            <ArrowPathIcon className="w-3.5 h-3.5" />
          </button>
        </div>
      </td>
    </tr>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Modernize CTA Card
   ═══════════════════════════════════════════════════════════════════════════ */

const MODERNIZATION_APPROACHES = [
  {
    icon: ArrowUpIcon,
    color: 'text-sky-500',
    bg: 'bg-sky-50 dark:bg-sky-900/20',
    border: 'border-sky-100 dark:border-sky-800/40',
    label: 'Lift & Shift',
    effort: 'Low Effort',
    effortColor: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20',
    description: 'Move as-is to the cloud with minimal code changes. Rehost VMs or containers directly onto IaaS — fastest path to cloud with the lowest upfront risk.',
    tags: ['IaaS', 'VM Migration', 'Rehost'],
  },
  {
    icon: ArrowsRightLeftIcon,
    color: 'text-amber-500',
    bg: 'bg-amber-50 dark:bg-amber-900/20',
    border: 'border-amber-100 dark:border-amber-800/40',
    label: 'Replatform',
    effort: 'Medium Effort',
    effortColor: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20',
    description: 'Targeted optimisations with minimal code changes — swap self-managed databases for managed PaaS, adopt auto-scaling, and reduce operational overhead without a full rewrite.',
    tags: ['PaaS', 'Managed DB', 'Auto-scale'],
  },
  {
    icon: WrenchScrewdriverIcon,
    color: 'text-orange-500',
    bg: 'bg-orange-50 dark:bg-orange-900/20',
    border: 'border-orange-100 dark:border-orange-800/40',
    label: 'Refactor to Microservices',
    effort: 'High Effort',
    effortColor: 'text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-900/20',
    description: 'Decompose the monolith into independent, loosely-coupled microservices. Each service owns its data, deploys independently, and can scale horizontally without affecting others.',
    tags: ['Microservices', 'Kubernetes', 'API Gateway'],
  },
  {
    icon: BoltIcon,
    color: 'text-violet-500',
    bg: 'bg-violet-50 dark:bg-violet-900/20',
    border: 'border-violet-100 dark:border-violet-800/40',
    label: 'Cloud-Native Rebuild',
    effort: 'Very High Effort',
    effortColor: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-900/20',
    description: 'Rebuild from the ground up with serverless functions, event-driven messaging, container-first design, and Infrastructure-as-Code — unlocking maximum scalability and cost efficiency.',
    tags: ['Serverless', 'Event-driven', 'IaC'],
  },
];

function ModernizeCta() {
  return (
    <div className="card px-5 py-4 flex flex-col relative overflow-hidden">
      {/* gradient accent */}
      <div className="absolute inset-0 bg-gradient-to-br from-violet-500/5 via-transparent to-transparent pointer-events-none" />
      <div className="absolute top-0 right-0 w-28 h-28 bg-gradient-to-bl from-violet-500/10 to-transparent rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none" />

      <div className="relative flex flex-col h-full">
        {/* header */}
        <div className="flex items-center gap-2 mb-3">
          <div className="w-7 h-7 rounded-lg bg-violet-50 dark:bg-violet-900/30 flex items-center justify-center flex-shrink-0">
            <RocketLaunchIcon className="w-3.5 h-3.5 text-violet-500" />
          </div>
          <div>
            <p className="text-xs font-bold text-neutral-900 dark:text-white leading-tight">Modernize Your Code</p>
            <p className="text-xxs text-neutral-400 dark:text-neutral-500">4 AI-powered migration approaches</p>
          </div>
        </div>

        {/* approach tiles — expanded, non-clickable */}
        <div className="grid grid-cols-2 gap-2 flex-1">
          {MODERNIZATION_APPROACHES.map((a) => (
            <div key={a.label} className={`flex flex-col p-3 rounded-lg border ${a.border} bg-neutral-50/40 dark:bg-neutral-800/20`}>
              {/* icon + label row */}
              <div className="flex items-center gap-1.5 mb-2">
                <div className={`w-6 h-6 rounded-md flex items-center justify-center flex-shrink-0 ${a.bg}`}>
                  <a.icon className={`w-3.5 h-3.5 ${a.color}`} />
                </div>
                <span className="text-xxs font-bold text-neutral-800 dark:text-neutral-100 leading-tight">{a.label}</span>
              </div>
              {/* effort + timeline */}
              <div className="flex items-center gap-1.5 mb-2">
                <span className={`text-xxs font-semibold px-1.5 py-0.5 rounded ${a.effortColor}`}>{a.effort}</span>
                <span className="text-xxs text-neutral-400 dark:text-neutral-500">· {a.timeline}</span>
              </div>
              {/* description */}
              <p className="text-xxs text-neutral-500 dark:text-neutral-400 leading-relaxed mb-2">{a.description}</p>
              {/* tags */}
              <div className="flex flex-wrap gap-1 mt-auto">
                {a.tags.map(tag => (
                  <span key={tag} className="text-xxs px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700/60">{tag}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Table Skeleton
   ═══════════════════════════════════════════════════════════════════════════ */

function TableSkeleton() {
  return (
    <div className="divide-y divide-neutral-50 dark:divide-neutral-800/50">
      {[1, 2, 3, 4, 5].map(i => (
        <div key={i} className="px-3 py-2.5 flex items-center gap-3">
          <div className="w-6 h-6 skeleton rounded flex-shrink-0" />
          <div className="flex-1 space-y-1"><div className="h-2.5 w-32 skeleton rounded" /><div className="h-2 w-20 skeleton rounded" /></div>
          <div className="h-4 w-16 skeleton rounded-md" />
          <div className="h-2.5 w-12 skeleton rounded hidden sm:block" />
          <div className="h-2.5 w-16 skeleton rounded hidden md:block" />
          <div className="h-2.5 w-12 skeleton rounded hidden md:block" />
        </div>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Main Dashboard Page
   ═══════════════════════════════════════════════════════════════════════════ */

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
  }, []);

  const hasScores = stats && (stats.avg_quality_score !== null || stats.avg_security_score !== null || stats.avg_cloud_readiness !== null || stats.avg_performance_score !== null);
  const recentProjects = projects.slice(0, 10);

  return (
    <div className="animate-fade-in space-y-4">
      {/* ──── Header ──── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-neutral-900 dark:text-white leading-tight">Dashboard</h1>
          <p className="text-xxs text-neutral-400 dark:text-neutral-500 mt-0.5">Overview of your code analysis projects</p>
        </div>
        <button onClick={() => navigate('/upload')} className="btn-primary flex items-center gap-1.5 !py-1.5 !px-3 !text-xs">
          <ArrowUpTrayIcon className="w-3.5 h-3.5" />
          New Analysis
        </button>
      </div>

      {/* ════ Row 1 — KPI Cards ════ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard icon={FolderIcon} label="Total Projects" value={stats?.total_projects ?? 0}
          sub={projects.length > 0 ? `${projects.filter(p => { const d = new Date(p.created_at); const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7); return d >= weekAgo; }).length} this week` : undefined}
          isLoading={isLoading && !stats} />
        <KpiCard icon={CheckCircleIcon} iconColor="text-emerald-500" label="Completed" value={stats?.projects_completed ?? 0}
          sub={stats && stats.total_projects > 0 ? `${Math.round(((stats.projects_completed ?? 0) / stats.total_projects) * 100)}% rate` : undefined}
          isLoading={isLoading && !stats} />
        <KpiCard icon={ClockIcon} iconColor="text-amber-500" label="In Progress" value={stats?.projects_in_progress ?? 0} isLoading={isLoading && !stats} />
        <KpiCard icon={DocumentChartBarIcon} label="Reports" value={stats?.total_reports ?? 0} isLoading={isLoading && !stats} />
      </div>

      {/* ════ Row 2 — Capabilities ════ */}
      <CapabilitiesCard />

      {/* ════ Row 3 — Score Gauges + Quality Dist (left 2/3) | Languages + Activity (right 1/3) ════ */}
      <div className="grid grid-cols-1 gap-3">
        <div className="lg:col-span-2 space-y-3">
          {(hasScores || (isLoading && !stats)) && (
            <div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <ScoreGauge label="Code Quality" value={stats?.avg_quality_score ?? null} icon={ChartBarIcon} isLoading={isLoading && !stats} />
                <ScoreGauge label="Security" value={stats?.avg_security_score ?? null} icon={ShieldCheckIcon} isLoading={isLoading && !stats} />
                <ScoreGauge label="Cloud Readiness" value={stats?.avg_cloud_readiness ?? null} icon={CloudIcon} isLoading={isLoading && !stats} />
                <ScoreGauge label="Performance" value={stats?.avg_performance_score ?? null} icon={BoltIcon} isLoading={isLoading && !stats} />
              </div>
            </div>
          )}
          <ScoreDistribution projects={projects} isLoading={isLoading && !stats} />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <TopLanguages projects={projects} isLoading={isLoading && !stats} />
        <div className="card px-4 py-4">
          <ActivityTimeline projects={projects} isLoading={isLoading && !stats} />
        </div>
        <ModernizeCta />
      </div>

      {/* ════ Row 4 — Recent Projects Table ════ */}
      <div className="card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-neutral-100 dark:border-dark-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <QueueListIcon className="w-3.5 h-3.5 text-neutral-400" />
            <h2 className="text-xs font-semibold text-neutral-900 dark:text-white">Recent Projects</h2>
            <span className="text-xxs font-medium text-neutral-400 dark:text-neutral-500 tabular-nums">{projects.length}</span>
          </div>
          <button onClick={() => navigate('/projects')} className="text-xxs text-neutral-500 hover:text-neutral-900 dark:hover:text-white font-medium transition-colors">
            View All →
          </button>
        </div>

        {isLoading ? (
          <TableSkeleton />
        ) : projects.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <FolderIcon className="w-8 h-8 text-neutral-200 dark:text-neutral-700 mx-auto mb-2" />
            <h3 className="text-sm font-medium text-neutral-900 dark:text-white mb-1">No projects yet</h3>
            <p className="text-xxs text-neutral-400 mb-3">Upload a ZIP file to get started with your first analysis</p>
            <button onClick={() => navigate('/upload')} className="btn-primary !text-xs !py-1.5 !px-3">Upload Code</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-neutral-100 dark:border-dark-border bg-neutral-50/60 dark:bg-dark-tertiary/40 sticky top-0 z-10">
                  <th className="text-left px-3 py-2 text-xxs font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">Project</th>
                  <th className="text-left px-3 py-2 text-xxs font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">Status</th>
                  <th className="text-left px-3 py-2 text-xxs font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">Languages</th>
                  <th className="text-left px-3 py-2 text-xxs font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider w-[120px]">Scores</th>
                  <th className="text-left px-3 py-2 text-xxs font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">Created</th>
                  <th className="px-2 py-2 w-[72px]" />
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-50 dark:divide-neutral-800/50">
                {recentProjects.map((project) => <ProjectRow key={project.id} project={project} />)}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
