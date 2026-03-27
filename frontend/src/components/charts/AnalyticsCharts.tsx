/**
 * Analytics & Graph Visualization components using Recharts.
 * Provides interactive charts for code analysis insights.
 */
import { useMemo } from 'react';
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend,
  AreaChart, Area,
  Treemap,
} from 'recharts';
import { motion } from 'framer-motion';
import type { Report, Vulnerability, Recommendation } from '@/types';

// ─── Color palettes ──────────────────────────────────────

const PALETTE = {
  blue: '#3b82f6',
  indigo: '#6366f1',
  purple: '#8b5cf6',
  pink: '#ec4899',
  cyan: '#06b6d4',
  teal: '#14b8a6',
  green: '#10b981',
  lime: '#84cc16',
  yellow: '#f59e0b',
  orange: '#f97316',
  red: '#ef4444',
  slate: '#64748b',
};

const SEVERITY_COLORS: Record<string, string> = {
  critical: '#dc2626',
  high: '#ea580c',
  medium: '#f59e0b',
  low: '#10b981',
};

const PRIORITY_COLORS: Record<string, string> = {
  high: '#ef4444',
  medium: '#f59e0b',
  low: '#10b981',
};

const PIE_COLORS = [
  PALETTE.blue, PALETTE.purple, PALETTE.cyan, PALETTE.teal,
  PALETTE.green, PALETTE.orange, PALETTE.pink, PALETTE.indigo,
  PALETTE.lime, PALETTE.yellow, PALETTE.red, PALETTE.slate,
];

// ─── Custom Tooltip ──────────────────────────────────────

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-neutral-900 dark:bg-neutral-800 text-white rounded-lg px-3.5 py-2.5 shadow-lg border border-neutral-700/50">
      {label && <p className="text-xs text-neutral-400 mb-1 font-medium">{label}</p>}
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2 text-sm">
          <span className="w-1.5 h-1.5 rounded-full" style={{ background: p.color || p.fill }} />
          <span className="text-neutral-300">{p.name}:</span>
          <span className="font-semibold">{typeof p.value === 'number' ? p.value.toLocaleString() : p.value}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Score Overview Radar ────────────────────────────────

export function ScoreRadarChart({ report }: { report: Report }) {
  const data = useMemo(() => {
    const cr = report.cloud_readiness as Record<string, any> | null;
    const crInner = cr?.cloud_readiness ?? cr;
    const pa = report.performance_analysis as Record<string, any> | null;
    const perfInner = pa?.performance ?? pa;

    return [
      { metric: 'Code Quality', score: report.code_quality?.score ?? 0, fullMark: 100 },
      { metric: 'Security', score: report.security_findings?.score ?? 0, fullMark: 100 },
      { metric: 'Cloud Ready', score: crInner?.score ?? cr?.score ?? 0, fullMark: 100 },
      { metric: 'Performance', score: perfInner?.score ?? pa?.score ?? 0, fullMark: 100 },
      { metric: 'Maintainability', score: report.code_quality?.maintainability === 'good' ? 80 : report.code_quality?.maintainability === 'fair' ? 55 : 30, fullMark: 100 },
      { metric: 'Documentation', score: report.code_quality?.documentation_level === 'well_documented' ? 85 : report.code_quality?.documentation_level === 'moderate' ? 55 : 25, fullMark: 100 },
    ];
  }, [report]);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="w-full h-[340px]"
    >
      <ResponsiveContainer>
        <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
          <PolarGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <PolarAngleAxis
            dataKey="metric"
            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 500 }}
          />
          <PolarRadiusAxis
            angle={30}
            domain={[0, 100]}
            tick={{ fill: '#94a3b8', fontSize: 9 }}
            axisLine={false}
          />
          <Radar
            name="Score"
            dataKey="score"
            stroke={PALETTE.blue}
            fill={PALETTE.blue}
            fillOpacity={0.2}
            strokeWidth={2}
            dot={{ r: 4, fill: PALETTE.blue, strokeWidth: 0 }}
          />
          <Tooltip content={<CustomTooltip />} />
        </RadarChart>
      </ResponsiveContainer>
    </motion.div>
  );
}

// ─── Security Risk Distribution ──────────────────────────

export function SecurityDistributionChart({ report }: { report: Report }) {
  const data = useMemo(() => {
    const vulns = report.security_findings?.vulnerabilities ?? [];
    const counts: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    vulns.forEach((v) => { counts[v.severity] = (counts[v.severity] || 0) + 1; });
    return Object.entries(counts).map(([severity, count]) => ({
      name: severity.charAt(0).toUpperCase() + severity.slice(1),
      value: count,
      color: SEVERITY_COLORS[severity],
    }));
  }, [report]);

  const total = data.reduce((s, d) => s + d.value, 0);

  if (total === 0) {
    return (
      <div className="flex items-center justify-center h-[280px] text-neutral-400 dark:text-neutral-500 text-sm">
        <div className="text-center">
          <div className="text-4xl mb-2">🛡️</div>
          <p>No vulnerabilities detected</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="w-full h-[280px]"
    >
      <ResponsiveContainer>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={90}
            paddingAngle={4}
            dataKey="value"
            strokeWidth={0}
          >
            {data.map((entry, i) => (
              <Cell key={i} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend
            verticalAlign="bottom"
            iconType="circle"
            iconSize={8}
            formatter={(v: string) => <span className="text-xs text-neutral-600 dark:text-neutral-400 ml-1">{v}</span>}
          />
        </PieChart>
      </ResponsiveContainer>
    </motion.div>
  );
}

// ─── Tech Stack Distribution (Treemap) ───────────────────

export function TechStackTreemap({ report }: { report: Report }) {
  const data = useMemo(() => {
    const ts = report.tech_stack as Record<string, any> | null;
    if (!ts) return [];
    const stack = (ts.tech_stack || {}) as Record<string, any>;
    const items: { name: string; size: number; color: string }[] = [];
    let colorIdx = 0;

    Object.entries(stack).forEach(([category, techs]) => {
      const arr = Array.isArray(techs) ? techs : [String(techs)];
      arr.forEach((t: any) => {
        items.push({
          name: String(t),
          size: Math.max(20, Math.random() * 60 + 20), // visual weight
          color: PIE_COLORS[colorIdx % PIE_COLORS.length],
        });
        colorIdx++;
      });
    });
    return items;
  }, [report]);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[280px] text-neutral-400 dark:text-neutral-500 text-sm">
        No tech stack data
      </div>
    );
  }

  const CustomContent = ({ x, y, width, height, name, color }: any) => {
    if (width < 30 || height < 20) return null;
    return (
      <g>
        <rect x={x} y={y} width={width} height={height} rx={6} fill={color} fillOpacity={0.85} stroke="#fff" strokeWidth={2} />
        {width > 50 && height > 25 && (
          <text x={x + width / 2} y={y + height / 2} textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize={Math.min(12, width / 6)} fontWeight={600}>
            {String(name).length > width / 8 ? String(name).slice(0, Math.floor(width / 8)) + '…' : name}
          </text>
        )}
      </g>
    );
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full h-[280px]">
      <ResponsiveContainer>
        <Treemap
          data={data}
          dataKey="size"
          aspectRatio={4 / 3}
          stroke="#fff"
          content={<CustomContent />}
        >
          <Tooltip content={<CustomTooltip />} />
        </Treemap>
      </ResponsiveContainer>
    </motion.div>
  );
}

// ─── Code Quality Breakdown Bar Chart ────────────────────

export function CodeQualityBreakdownChart({ report }: { report: Report }) {
  const data = useMemo(() => {
    const cq = report.code_quality;
    if (!cq) return [];

    const smells = cq.code_smells ?? [];
    const smellsBySev: Record<string, number> = {};
    smells.forEach((s) => {
      const sev = s.severity || 'unknown';
      smellsBySev[sev] = (smellsBySev[sev] || 0) + 1;
    });

    return [
      { name: 'Quality Score', value: cq.score, color: PALETTE.blue },
      {
        name: 'Maintainability',
        value: cq.maintainability === 'good' ? 85 : cq.maintainability === 'fair' ? 55 : 25,
        color: PALETTE.green,
      },
      {
        name: 'Readability',
        value: cq.readability === 'good' ? 85 : cq.readability === 'fair' ? 55 : 25,
        color: PALETTE.cyan,
      },
      {
        name: 'Documentation',
        value: cq.documentation_level === 'well_documented' ? 85 : cq.documentation_level === 'moderate' ? 55 : 25,
        color: PALETTE.purple,
      },
    ];
  }, [report]);

  if (data.length === 0) return null;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full h-[280px]">
      <ResponsiveContainer>
        <BarChart data={data} barCategoryGap="24%">
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {data.map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </motion.div>
  );
}

// ─── Recommendations Priority Breakdown ──────────────────

export function RecommendationsPriorityChart({ report }: { report: Report }) {
  const data = useMemo(() => {
    const recs = report.recommendations ?? [];
    const counts: Record<string, number> = { high: 0, medium: 0, low: 0 };
    recs.forEach((r) => { counts[r.priority] = (counts[r.priority] || 0) + 1; });
    return Object.entries(counts)
      .filter(([, v]) => v > 0)
      .map(([priority, count]) => ({
        name: priority.charAt(0).toUpperCase() + priority.slice(1),
        value: count,
        color: PRIORITY_COLORS[priority],
      }));
  }, [report]);

  if (data.length === 0) return null;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full h-[250px]">
      <ResponsiveContainer>
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            outerRadius={80}
            paddingAngle={3}
            dataKey="value"
            strokeWidth={0}
            label={({ name, value }: any) => `${name}: ${value}`}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={d.color} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
        </PieChart>
      </ResponsiveContainer>
    </motion.div>
  );
}

// ─── Code Complexity Heatmap (simulated as bar) ──────────

export function ComplexityHeatmap({ report }: { report: Report }) {
  const data = useMemo(() => {
    const ts = report.tech_stack as Record<string, any> | null;
    if (!ts) return [];
    const patterns = (ts.code_patterns || {}) as Record<string, any>;
    const antiPatterns = patterns.anti_patterns_found ?? [];
    const designPatterns = patterns.design_patterns_found ?? [];
    const smells = report.code_quality?.code_smells ?? [];

    // Build complexity areas
    const areas = [
      { name: 'Design Patterns', positive: designPatterns.length, negative: 0 },
      { name: 'Anti-Patterns', positive: 0, negative: antiPatterns.length },
      { name: 'Code Smells', positive: 0, negative: smells.length },
      { name: 'Security Issues', positive: 0, negative: (report.security_findings?.vulnerabilities ?? []).length },
    ];

    return areas;
  }, [report]);

  if (data.every((d) => d.positive === 0 && d.negative === 0)) return null;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full h-[260px]">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" barCategoryGap="20%">
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
          <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis dataKey="name" type="category" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} width={110} />
          <Tooltip content={<CustomTooltip />} />
          <Bar dataKey="positive" name="Positive" fill={PALETTE.green} radius={[0, 4, 4, 0]} maxBarSize={20} stackId="a" />
          <Bar dataKey="negative" name="Issues" fill={PALETTE.red} radius={[0, 4, 4, 0]} maxBarSize={20} stackId="a" />
          <Legend iconType="circle" iconSize={8} formatter={(v: string) => <span className="text-xs text-neutral-600 dark:text-neutral-400 ml-1">{v}</span>} />
        </BarChart>
      </ResponsiveContainer>
    </motion.div>
  );
}

// ─── Performance Metrics Area Chart ──────────────────────

export function PerformanceMetricsChart({ report }: { report: Report }) {
  const data = useMemo(() => {
    const pa = report.performance_analysis as Record<string, any> | null;
    if (!pa) return [];
    const perfInner = pa.performance ?? {};
    const score = perfInner.score ?? pa.score ?? 0;
    const bottlenecks = (perfInner.bottlenecks ?? []).length;
    const optimizations = (perfInner.optimization_opportunities ?? []).length;
    const resources = (perfInner.resource_usage_concerns ?? []).length;

    // Simulated performance dimensions
    return [
      { name: 'Score', value: score },
      { name: 'Efficiency', value: Math.max(0, 100 - bottlenecks * 15) },
      { name: 'Optimization', value: Math.max(0, 100 - optimizations * 10) },
      { name: 'Resources', value: Math.max(0, 100 - resources * 12) },
    ];
  }, [report]);

  if (data.length === 0) return null;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full h-[260px]">
      <ResponsiveContainer>
        <AreaChart data={data}>
          <defs>
            <linearGradient id="perfGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={PALETTE.indigo} stopOpacity={0.3} />
              <stop offset="100%" stopColor={PALETTE.indigo} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip content={<CustomTooltip />} />
          <Area
            type="monotone"
            dataKey="value"
            name="Score"
            stroke={PALETTE.indigo}
            strokeWidth={2.5}
            fill="url(#perfGrad)"
            dot={{ r: 5, fill: PALETTE.indigo, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </motion.div>
  );
}
