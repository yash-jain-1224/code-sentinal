/**
 * ModernizationArchitectureDiagram — Interactive, AI-driven modernized architecture diagrams.
 *
 * Four views:
 *   1. Modernized Infrastructure   — Cloud-native infra (managed services, K8s, serverless, CDN, etc.)
 *   2. Data Flow Diagram (DFD)     — Request & data flow through the modernized system
 *   3. Network & Security (Mod.)   — Zero-trust, VNet/VPC, WAF, IAM, encryption
 *   4. Application Architecture    — Microservices, APIs, event-driven, managed data stores
 *
 * Features:
 *   - Re-uses ArchNode, SVG icon library, mkNode/mkEdge, NODE_COLORS from ArchitectureDiagram
 *   - Generates diagrams from ModernizationPlan target_architecture, service_mapping, etc.
 *   - Supports current → modernized comparison badges
 *   - Node detail panel, layer toggles, legend, fullscreen, minimap
 *   - Export-ready (presentation quality)
 *   - REAL official cloud-provider icons via CLOUD_ICONS registry
 */
import { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { CLOUD_ICONS } from './cloudIcons';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  ReactFlowProvider,
  Panel,
  BackgroundVariant,
  Handle,
  Position,
  MarkerType,
  getNodesBounds,
  getViewportForBounds,
  type Node,
  type Edge,
  type NodeTypes,
  type Connection,
} from '@xyflow/react';
import { toPng, toSvg } from 'html-to-image';
import '@xyflow/react/dist/style.css';
import { motion, AnimatePresence } from 'framer-motion';
import type {
  ModernizationPlan,
  ArchitectureComponent,
  ServiceMapping,
} from '@/types';

// ─────────────────────────────────────────────────────────
// SVG Icon Library — same as ArchitectureDiagram, inline
// ─────────────────────────────────────────────────────────

type IconKey =
  | 'internet' | 'user' | 'dns' | 'cdn' | 'lb' | 'waf' | 'gateway' | 'firewall'
  | 'vpc' | 'subnet' | 'vpn'
  | 'container' | 'kubernetes' | 'serverless' | 'vm'
  | 'frontend' | 'backend' | 'api' | 'microservice'
  | 'database' | 'cache' | 'storage' | 'queue' | 'event'
  | 'auth' | 'secret' | 'encryption'
  | 'monitor' | 'logs' | 'ci_cd'
  | 'azure_ad' | 'azure_app' | 'azure_func' | 'azure_aks' | 'azure_bus'
  | 'aws_ec2' | 'aws_lambda' | 'aws_s3' | 'aws_rds' | 'aws_elb'
  | 'gcp_gke' | 'gcp_run' | 'gcp_sql';

type SvgIconComp = React.FC<{ size?: number }>;

const SVG_ICONS: Record<IconKey, SvgIconComp> = {
  internet: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="#64748b" strokeWidth="1.5"/>
      <ellipse cx="12" cy="12" rx="4" ry="10" stroke="#64748b" strokeWidth="1.5"/>
      <line x1="2" y1="12" x2="22" y2="12" stroke="#64748b" strokeWidth="1.5"/>
    </svg>
  ),
  user: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="8" r="4" fill="#38bdf8" opacity=".9"/>
      <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" fill="#38bdf8" opacity=".7"/>
    </svg>
  ),
  dns: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="4" width="18" height="5" rx="2" fill="#94a3b8"/>
      <rect x="3" y="11" width="18" height="5" rx="2" fill="#64748b"/>
      <circle cx="19" cy="6.5" r="1" fill="#22c55e"/>
      <circle cx="19" cy="13.5" r="1" fill="#22c55e"/>
    </svg>
  ),
  cdn: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 3C7 3 3 6.7 3 11.3c0 2.3 1 4.4 2.6 5.9L12 21l6.4-3.8c1.6-1.5 2.6-3.6 2.6-5.9C21 6.7 17 3 12 3z" fill="#06b6d4" opacity=".8"/>
      <circle cx="12" cy="11" r="3" fill="white"/>
    </svg>
  ),
  lb: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="10" width="18" height="4" rx="2" fill="#22c55e"/>
      <line x1="7" y1="12" x2="7" y2="18" stroke="#22c55e" strokeWidth="2"/>
      <line x1="12" y1="12" x2="12" y2="18" stroke="#22c55e" strokeWidth="2"/>
      <line x1="17" y1="12" x2="17" y2="18" stroke="#22c55e" strokeWidth="2"/>
      <circle cx="7" cy="19" r="2" fill="#16a34a"/>
      <circle cx="12" cy="19" r="2" fill="#16a34a"/>
      <circle cx="17" cy="19" r="2" fill="#16a34a"/>
    </svg>
  ),
  waf: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 3L4 7v5c0 4.4 3.4 8.5 8 9.5 4.6-1 8-5.1 8-9.5V7L12 3z" fill="#ef4444" opacity=".8"/>
      <path d="M9 12l2 2 4-4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  gateway: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="6" width="18" height="12" rx="3" fill="#a855f7" opacity=".8"/>
      <path d="M8 12h8M14 9l3 3-3 3" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  firewall: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="18" height="18" rx="3" fill="#ef4444" opacity=".12" stroke="#ef4444" strokeWidth="1.5"/>
      <line x1="8" y1="3" x2="8" y2="21" stroke="#ef4444" strokeWidth="1.2"/>
      <line x1="13" y1="3" x2="13" y2="21" stroke="#ef4444" strokeWidth="1.2"/>
      <line x1="3" y1="9" x2="21" y2="9" stroke="#ef4444" strokeWidth="1.2"/>
      <line x1="3" y1="15" x2="21" y2="15" stroke="#ef4444" strokeWidth="1.2"/>
    </svg>
  ),
  vpc: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="4" stroke="#6b7280" strokeWidth="1.5" strokeDasharray="4 2" fill="#f9fafb"/>
      <rect x="5" y="5" width="6" height="6" rx="1" fill="#d1d5db"/>
      <rect x="13" y="5" width="6" height="6" rx="1" fill="#d1d5db"/>
      <rect x="5" y="13" width="6" height="6" rx="1" fill="#d1d5db"/>
    </svg>
  ),
  subnet: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="18" height="18" rx="3" stroke="#86efac" strokeWidth="1.5" strokeDasharray="3 2" fill="#f0fdf4"/>
      <circle cx="12" cy="12" r="4" fill="#4ade80" opacity=".6"/>
    </svg>
  ),
  vpn: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="#8b5cf6" strokeWidth="1.5"/>
      <path d="M3 12h18M12 3c-3 3-5 5-5 9s2 6 5 9M12 3c3 3 5 5 5 9s-2 6-5 9" stroke="#8b5cf6" strokeWidth="1.2"/>
      <rect x="9" y="9" width="6" height="6" rx="1" fill="#8b5cf6"/>
    </svg>
  ),
  container: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="8" width="18" height="12" rx="2" fill="#6366f1" opacity=".8"/>
      <rect x="6" y="11" width="4" height="6" rx="1" fill="white" opacity=".8"/>
      <rect x="11" y="11" width="4" height="6" rx="1" fill="white" opacity=".8"/>
      <path d="M3 8l9-4 9 4" stroke="#6366f1" strokeWidth="1.5" fill="none"/>
    </svg>
  ),
  kubernetes: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" fill="#326ce5" opacity=".12" stroke="#326ce5" strokeWidth="1.5"/>
      <circle cx="12" cy="12" r="3" fill="#326ce5"/>
      <line x1="12" y1="3" x2="12" y2="9" stroke="#326ce5" strokeWidth="1.5"/>
      <line x1="12" y1="15" x2="12" y2="21" stroke="#326ce5" strokeWidth="1.5"/>
      <line x1="3" y1="12" x2="9" y2="12" stroke="#326ce5" strokeWidth="1.5"/>
      <line x1="15" y1="12" x2="21" y2="12" stroke="#326ce5" strokeWidth="1.5"/>
    </svg>
  ),
  serverless: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="#f59e0b" stroke="#d97706" strokeWidth="1" strokeLinejoin="round"/>
    </svg>
  ),
  vm: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="4" width="18" height="13" rx="2" fill="#64748b" opacity=".8"/>
      <rect x="5" y="6" width="14" height="9" rx="1" fill="#1e293b"/>
      <line x1="8" y1="19" x2="16" y2="19" stroke="#64748b" strokeWidth="2"/>
    </svg>
  ),
  frontend: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="4" width="20" height="15" rx="2" fill="#3b82f6" opacity=".12" stroke="#3b82f6" strokeWidth="1.5"/>
      <path d="M8 11l-3 3 3 3M16 11l3 3-3 3M13 8l-2 8" stroke="#3b82f6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  backend: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="4" width="18" height="5" rx="2" fill="#8b5cf6" opacity=".8"/>
      <rect x="3" y="11" width="18" height="5" rx="2" fill="#8b5cf6" opacity=".6"/>
      <circle cx="17" cy="6.5" r="1.2" fill="white"/>
      <circle cx="19.5" cy="6.5" r="1.2" fill="white"/>
    </svg>
  ),
  api: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="7" width="18" height="10" rx="2" fill="#f97316" opacity=".12" stroke="#f97316" strokeWidth="1.5"/>
      <text x="12" y="15" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#f97316">API</text>
    </svg>
  ),
  microservice: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="3" width="8" height="8" rx="2" fill="#c084fc" opacity=".8"/>
      <rect x="13" y="3" width="8" height="8" rx="2" fill="#c084fc" opacity=".8"/>
      <rect x="8" y="13" width="8" height="8" rx="2" fill="#c084fc" opacity=".8"/>
      <line x1="11" y1="7" x2="13" y2="7" stroke="#9333ea" strokeWidth="1.5"/>
      <line x1="12" y1="11" x2="12" y2="13" stroke="#9333ea" strokeWidth="1.5"/>
    </svg>
  ),
  database: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <ellipse cx="12" cy="6" rx="8" ry="3" fill="#10b981" opacity=".8"/>
      <path d="M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6" fill="#10b981" opacity=".25" stroke="#10b981" strokeWidth="1.5"/>
      <line x1="4" y1="12" x2="20" y2="12" stroke="#10b981" strokeWidth="1.2"/>
    </svg>
  ),
  cache: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" fill="#fb923c" opacity=".12" stroke="#fb923c" strokeWidth="1.5"/>
      <path d="M12 6v6l4 2" stroke="#fb923c" strokeWidth="2" strokeLinecap="round"/>
      <circle cx="12" cy="12" r="2" fill="#fb923c"/>
    </svg>
  ),
  storage: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="5" width="18" height="14" rx="2" fill="#0ea5e9" opacity=".12" stroke="#0ea5e9" strokeWidth="1.5"/>
      <path d="M3 10h18" stroke="#0ea5e9" strokeWidth="1.2"/>
      <circle cx="7" cy="7.5" r="1" fill="#0ea5e9"/>
    </svg>
  ),
  queue: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="7" width="14" height="10" rx="2" fill="#eab308" opacity=".8"/>
      <path d="M16 10l5 2-5 2" stroke="#ca8a04" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  event: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="4" fill="#f59e0b"/>
      <circle cx="12" cy="12" r="7" stroke="#f59e0b" strokeWidth="1.2" strokeDasharray="3 2" fill="none"/>
      <circle cx="12" cy="12" r="10" stroke="#f59e0b" strokeWidth="0.8" strokeDasharray="2 3" fill="none" opacity=".5"/>
    </svg>
  ),
  auth: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 3L4 7v5c0 4.4 3.4 8.5 8 9.5 4.6-1 8-5.1 8-9.5V7L12 3z" fill="#f43f5e" opacity=".12" stroke="#f43f5e" strokeWidth="1.5"/>
      <circle cx="12" cy="10" r="2.5" fill="#f43f5e" opacity=".8"/>
      <path d="M9 16c0-1.7 1.3-3 3-3s3 1.3 3 3" stroke="#f43f5e" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),
  secret: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="6" y="11" width="12" height="10" rx="2" fill="#dc2626" opacity=".8"/>
      <path d="M9 11V7a3 3 0 0 1 6 0v4" stroke="#dc2626" strokeWidth="1.8" fill="none"/>
      <circle cx="12" cy="16" r="1.5" fill="white"/>
    </svg>
  ),
  encryption: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="5" y="5" width="14" height="14" rx="3" fill="#7c3aed" opacity=".12" stroke="#7c3aed" strokeWidth="1.5"/>
      <path d="M9 12l2 2 4-4" stroke="#7c3aed" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  monitor: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="4" width="20" height="13" rx="2" fill="#60a5fa" opacity=".12" stroke="#60a5fa" strokeWidth="1.5"/>
      <polyline points="5,14 8,10 11,12 14,8 19,11" stroke="#60a5fa" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
  logs: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="4" y="3" width="16" height="18" rx="2" fill="#94a3b8" opacity=".18" stroke="#94a3b8" strokeWidth="1.5"/>
      <line x1="8" y1="8" x2="16" y2="8" stroke="#64748b" strokeWidth="1.5"/>
      <line x1="8" y1="12" x2="16" y2="12" stroke="#64748b" strokeWidth="1.5"/>
      <line x1="8" y1="16" x2="13" y2="16" stroke="#64748b" strokeWidth="1.5"/>
    </svg>
  ),
  ci_cd: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="#4ade80" strokeWidth="1.5" fill="none"/>
      <path d="M8 12a4 4 0 1 1 4 4" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
      <path d="M9 8l-1 4H4" stroke="#4ade80" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </svg>
  ),
  azure_ad: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="4" fill="#0078d4"/>
      <text x="12" y="16" textAnchor="middle" fontSize="10" fontWeight="bold" fill="white">AD</text>
    </svg>
  ),
  azure_app: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="4" fill="#0078d4"/>
      <text x="12" y="14" textAnchor="middle" fontSize="8" fontWeight="bold" fill="white">App</text>
      <text x="12" y="20" textAnchor="middle" fontSize="5" fill="white" opacity=".85">Service</text>
    </svg>
  ),
  azure_func: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="4" fill="#f59e0b"/>
      <path d="M13 4L7 13h5l-1 7 6-9h-5l1-7z" fill="white"/>
    </svg>
  ),
  azure_aks: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="4" fill="#326ce5"/>
      <circle cx="12" cy="12" r="4" stroke="white" strokeWidth="1.5" fill="none"/>
      <circle cx="12" cy="12" r="1.5" fill="white"/>
      <line x1="12" y1="4" x2="12" y2="8" stroke="white" strokeWidth="1.5"/>
      <line x1="12" y1="16" x2="12" y2="20" stroke="white" strokeWidth="1.5"/>
      <line x1="4" y1="12" x2="8" y2="12" stroke="white" strokeWidth="1.5"/>
      <line x1="16" y1="12" x2="20" y2="12" stroke="white" strokeWidth="1.5"/>
    </svg>
  ),
  azure_bus: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="4" fill="#00bcf2"/>
      <rect x="5" y="8" width="6" height="8" rx="1" fill="white" opacity=".9"/>
      <rect x="13" y="8" width="6" height="8" rx="1" fill="white" opacity=".9"/>
      <path d="M11 12h2" stroke="white" strokeWidth="2"/>
    </svg>
  ),
  aws_ec2: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#ff9900"/>
      <rect x="6" y="6" width="12" height="12" rx="2" fill="white" opacity=".9"/>
      <rect x="8" y="8" width="8" height="8" rx="1" fill="#ff9900" opacity=".7"/>
    </svg>
  ),
  aws_lambda: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#ff9900"/>
      <text x="12" y="16" textAnchor="middle" fontSize="14" fill="white" fontWeight="bold">λ</text>
    </svg>
  ),
  aws_s3: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#3f8624"/>
      <ellipse cx="12" cy="8" rx="7" ry="3" fill="white" opacity=".9"/>
      <path d="M5 8v8c0 1.7 3.1 3 7 3s7-1.3 7-3V8" fill="white" opacity=".45"/>
    </svg>
  ),
  aws_rds: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#3f8624"/>
      <ellipse cx="12" cy="9" rx="6" ry="2.5" fill="white" opacity=".9"/>
      <path d="M6 9v6c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V9" fill="white" opacity=".45"/>
    </svg>
  ),
  aws_elb: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#e7157b"/>
      <rect x="5" y="9" width="14" height="6" rx="2" fill="white" opacity=".9"/>
    </svg>
  ),
  gcp_gke: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#4285f4"/>
      <circle cx="12" cy="12" r="4" stroke="white" strokeWidth="1.5" fill="none"/>
      <circle cx="12" cy="12" r="1.5" fill="white"/>
    </svg>
  ),
  gcp_run: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#4285f4"/>
      <path d="M9 8l7 4-7 4V8z" fill="white"/>
    </svg>
  ),
  gcp_sql: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="2" width="20" height="20" rx="3" fill="#34a853"/>
      <ellipse cx="12" cy="9" rx="6" ry="2.5" fill="white" opacity=".9"/>
      <path d="M6 9v6c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V9" fill="white" opacity=".45"/>
    </svg>
  ),
};

function SvgIcon({ name, size = 28 }: { name: IconKey; size?: number }) {
  const Comp = SVG_ICONS[name];
  return Comp ? <Comp size={size} /> : <span style={{ fontSize: size * 0.65 }}>⬛</span>;
}

// ─────────────────────────────────────────────────────────
// Real Cloud Icon resolver — maps (nodeType, cloud) → real icon URL
// ─────────────────────────────────────────────────────────

type CloudContext = 'aws' | 'azure' | 'gcp' | 'generic';

function resolveRealIcon(nodeType: string, cloud: CloudContext): string | null {
  if (cloud === 'aws') {
    const m: Record<string, string> = {
      kubernetes:   CLOUD_ICONS.aws.eks,
      serverless:   CLOUD_ICONS.aws.lambda,
      aws_lambda:   CLOUD_ICONS.aws.lambda,
      aws_ec2:      CLOUD_ICONS.aws.ec2,
      vm:           CLOUD_ICONS.aws.ec2,
      backend:      CLOUD_ICONS.aws.ec2,
      container:    CLOUD_ICONS.aws.ecs,
      aws_s3:       CLOUD_ICONS.aws.s3,
      storage:      CLOUD_ICONS.aws.s3,
      aws_rds:      CLOUD_ICONS.aws.rds,
      database:     CLOUD_ICONS.aws.rds,
      cache:        CLOUD_ICONS.aws.elasticache,
      queue:        CLOUD_ICONS.aws.sqs,
      event:        CLOUD_ICONS.aws.eventbridge,
      aws_elb:      CLOUD_ICONS.aws.elb,
      lb:           CLOUD_ICONS.aws.elb,
      cdn:          CLOUD_ICONS.aws.cloudfront,
      gateway:      CLOUD_ICONS.aws.apiGateway,
      api:          CLOUD_ICONS.aws.apiGateway,
      dns:          CLOUD_ICONS.aws.route53,
      vpc:          CLOUD_ICONS.aws.vpc,
      subnet:       CLOUD_ICONS.aws.vpc,
      waf:          CLOUD_ICONS.aws.waf,
      firewall:     CLOUD_ICONS.aws.waf,
      auth:         CLOUD_ICONS.aws.cognito,
      secret:       CLOUD_ICONS.aws.secretsManager,
      encryption:   CLOUD_ICONS.aws.secretsManager,
      microservice: CLOUD_ICONS.aws.fargate,
    };
    return m[nodeType] ?? null;
  }
  if (cloud === 'azure') {
    const m: Record<string, string> = {
      kubernetes:   CLOUD_ICONS.azure.aks,
      azure_aks:    CLOUD_ICONS.azure.aks,
      serverless:   CLOUD_ICONS.azure.functions,
      azure_func:   CLOUD_ICONS.azure.functions,
      vm:           CLOUD_ICONS.azure.vm,
      backend:      CLOUD_ICONS.azure.appService,
      frontend:     CLOUD_ICONS.azure.appService,
      azure_app:    CLOUD_ICONS.azure.appService,
      container:    CLOUD_ICONS.azure.containerInstances,
      microservice: CLOUD_ICONS.azure.containerInstances,
      database:     CLOUD_ICONS.azure.sqlDb,
      cache:        CLOUD_ICONS.azure.redis,
      storage:      CLOUD_ICONS.azure.storageAccount,
      lb:           CLOUD_ICONS.azure.loadBalancer,
      gateway:      CLOUD_ICONS.azure.appGateway,
      api:          CLOUD_ICONS.azure.appGateway,
      cdn:          CLOUD_ICONS.azure.frontDoor,
      waf:          CLOUD_ICONS.azure.frontDoor,
      firewall:     CLOUD_ICONS.azure.firewall,
      vpc:          CLOUD_ICONS.azure.vnet,
      vpn:          CLOUD_ICONS.azure.vnet,
      subnet:       CLOUD_ICONS.azure.vnet,
      auth:         CLOUD_ICONS.azure.mlStudio,
      azure_ad:     CLOUD_ICONS.azure.mlStudio,
      secret:       CLOUD_ICONS.azure.keyVault,
      encryption:   CLOUD_ICONS.azure.keyVault,
      monitor:      CLOUD_ICONS.azure.defenderCloud,
      azure_bus:    CLOUD_ICONS.azure.cosmosDb,
    };
    return m[nodeType] ?? null;
  }
  if (cloud === 'gcp') {
    const m: Record<string, string> = {
      kubernetes:   CLOUD_ICONS.gcp.gke,
      gcp_gke:      CLOUD_ICONS.gcp.gke,
      serverless:   CLOUD_ICONS.gcp.cloudRun,
      gcp_run:      CLOUD_ICONS.gcp.cloudRun,
      vm:           CLOUD_ICONS.gcp.computeEngine,
      backend:      CLOUD_ICONS.gcp.computeEngine,
      container:    CLOUD_ICONS.gcp.cloudRun,
      microservice: CLOUD_ICONS.gcp.cloudRun,
      database:     CLOUD_ICONS.gcp.cloudSql,
      gcp_sql:      CLOUD_ICONS.gcp.cloudSql,
      cache:        CLOUD_ICONS.gcp.alloyDb,
      storage:      CLOUD_ICONS.gcp.cloudStorage,
      queue:        CLOUD_ICONS.gcp.bigquery,
      monitor:      CLOUD_ICONS.gcp.vertexAi,
    };
    return m[nodeType] ?? null;
  }
  return null;
}

function CloudIcon({
  nodeType, iconKey, cloud, size = 30,
}: {
  nodeType: string; iconKey: IconKey; cloud: CloudContext; size?: number;
}) {
  const realSrc = resolveRealIcon(nodeType, cloud);
  if (realSrc) {
    return (
      <img
        src={realSrc}
        width={size}
        height={size}
        alt={nodeType}
        style={{ objectFit: 'contain', display: 'block' }}
        draggable={false}
      />
    );
  }
  return <SvgIcon name={iconKey} size={size} />;
}

// ─────────────────────────────────────────────────────────
// Node colour palette
// ─────────────────────────────────────────────────────────

const NODE_COLORS: Record<
  string,
  { bg: string; border: string; text: string; glow: string; category: string }
> = {
  user:         { bg: '#f0f9ff', border: '#38bdf8', text: '#0369a1', glow: '#7dd3fc',  category: 'client'  },
  internet:     { bg: '#f8fafc', border: '#94a3b8', text: '#334155', glow: '#cbd5e1',  category: 'network' },
  dns:          { bg: '#f8fafc', border: '#94a3b8', text: '#334155', glow: '#cbd5e1',  category: 'network' },
  cdn:          { bg: '#ecfeff', border: '#06b6d4', text: '#155e75', glow: '#67e8f9',  category: 'network' },
  lb:           { bg: '#f0fdf4', border: '#22c55e', text: '#14532d', glow: '#86efac',  category: 'network' },
  waf:          { bg: '#fef2f2', border: '#ef4444', text: '#991b1b', glow: '#fca5a5',  category: 'security'},
  gateway:      { bg: '#faf5ff', border: '#a855f7', text: '#6b21a8', glow: '#d8b4fe',  category: 'network' },
  firewall:     { bg: '#fef2f2', border: '#ef4444', text: '#991b1b', glow: '#fca5a5',  category: 'security'},
  vpc:          { bg: '#f8fafc', border: '#64748b', text: '#1e293b', glow: '#e2e8f0',  category: 'network' },
  subnet:       { bg: '#f0fdf4', border: '#86efac', text: '#166534', glow: '#bbf7d0',  category: 'network' },
  vpn:          { bg: '#fdf4ff', border: '#c084fc', text: '#6b21a8', glow: '#e9d5ff',  category: 'network' },
  container:    { bg: '#eef2ff', border: '#6366f1', text: '#3730a3', glow: '#a5b4fc',  category: 'compute' },
  kubernetes:   { bg: '#eff6ff', border: '#326ce5', text: '#1e40af', glow: '#93c5fd',  category: 'compute' },
  serverless:   { bg: '#fffbeb', border: '#f59e0b', text: '#92400e', glow: '#fcd34d',  category: 'compute' },
  vm:           { bg: '#f8fafc', border: '#64748b', text: '#1e293b', glow: '#e2e8f0',  category: 'compute' },
  frontend:     { bg: '#eff6ff', border: '#3b82f6', text: '#1d4ed8', glow: '#93c5fd',  category: 'app'     },
  backend:      { bg: '#f5f3ff', border: '#8b5cf6', text: '#6d28d9', glow: '#c4b5fd',  category: 'app'     },
  api:          { bg: '#fff7ed', border: '#f97316', text: '#c2410c', glow: '#fdba74',  category: 'app'     },
  microservice: { bg: '#fdf4ff', border: '#c084fc', text: '#7e22ce', glow: '#e9d5ff',  category: 'app'     },
  database:     { bg: '#ecfdf5', border: '#10b981', text: '#065f46', glow: '#6ee7b7',  category: 'data'    },
  cache:        { bg: '#fff7ed', border: '#fb923c', text: '#9a3412', glow: '#fed7aa',  category: 'data'    },
  storage:      { bg: '#f0f9ff', border: '#0ea5e9', text: '#0c4a6e', glow: '#7dd3fc',  category: 'data'    },
  queue:        { bg: '#fefce8', border: '#eab308', text: '#854d0e', glow: '#fde047',  category: 'data'    },
  event:        { bg: '#fffbeb', border: '#f59e0b', text: '#92400e', glow: '#fcd34d',  category: 'data'    },
  auth:         { bg: '#fff1f2', border: '#f43f5e', text: '#9f1239', glow: '#fda4af',  category: 'security'},
  secret:       { bg: '#fef2f2', border: '#dc2626', text: '#7f1d1d', glow: '#fca5a5',  category: 'security'},
  encryption:   { bg: '#faf5ff', border: '#7c3aed', text: '#4c1d95', glow: '#ddd6fe',  category: 'security'},
  monitor:      { bg: '#eff6ff', border: '#60a5fa', text: '#1e40af', glow: '#bfdbfe',  category: 'ops'     },
  logs:         { bg: '#f8fafc', border: '#94a3b8', text: '#334155', glow: '#cbd5e1',  category: 'ops'     },
  ci_cd:        { bg: '#f0fdf4', border: '#4ade80', text: '#166534', glow: '#86efac',  category: 'ops'     },
  azure_ad:     { bg: '#eff6ff', border: '#0078d4', text: '#0369a1', glow: '#93c5fd',  category: 'security'},
  azure_app:    { bg: '#eff6ff', border: '#0078d4', text: '#0369a1', glow: '#93c5fd',  category: 'compute' },
  azure_func:   { bg: '#fffbeb', border: '#f59e0b', text: '#92400e', glow: '#fcd34d',  category: 'compute' },
  azure_aks:    { bg: '#eff6ff', border: '#326ce5', text: '#1e40af', glow: '#93c5fd',  category: 'compute' },
  azure_bus:    { bg: '#ecfeff', border: '#00bcf2', text: '#155e75', glow: '#a5f3fc',  category: 'data'    },
  aws_ec2:      { bg: '#fff7ed', border: '#ff9900', text: '#92400e', glow: '#fde68a',  category: 'compute' },
  aws_lambda:   { bg: '#fff7ed', border: '#ff9900', text: '#92400e', glow: '#fde68a',  category: 'compute' },
  aws_s3:       { bg: '#f0fdf4', border: '#3f8624', text: '#14532d', glow: '#86efac',  category: 'data'    },
  aws_rds:      { bg: '#ecfdf5', border: '#3f8624', text: '#065f46', glow: '#6ee7b7',  category: 'data'    },
  aws_elb:      { bg: '#fdf2f8', border: '#e7157b', text: '#831843', glow: '#fbcfe8',  category: 'network' },
  gcp_gke:      { bg: '#eff6ff', border: '#4285f4', text: '#1e40af', glow: '#93c5fd',  category: 'compute' },
  gcp_run:      { bg: '#eff6ff', border: '#4285f4', text: '#1e40af', glow: '#93c5fd',  category: 'compute' },
  gcp_sql:      { bg: '#f0fdf4', border: '#34a853', text: '#14532d', glow: '#86efac',  category: 'data'    },
};

// ─────────────────────────────────────────────────────────
// ArchNodeData + ArchNode (same interface as ArchitectureDiagram)
// ─────────────────────────────────────────────────────────

interface ArchNodeData {
  label:    string;
  iconKey:  IconKey;
  nodeType: string;
  cloud?:   'aws' | 'azure' | 'gcp' | 'generic';
  detail?:  string;
  badge?:   string;
  risk?:    'critical' | 'high' | 'medium' | 'low' | 'none';
  tags?:    string[];
  modernized?: boolean;
  [key: string]: unknown;
}

function ArchNode({ data, selected }: { data: ArchNodeData; selected: boolean }) {
  const colors = NODE_COLORS[data.nodeType] ?? NODE_COLORS.backend;

  const riskBorder: Record<string, string> = {
    critical: '#dc2626', high: '#ea580c', medium: '#d97706', low: '#16a34a', none: colors.border,
  };

  const borderColor = data.risk && data.risk !== 'none'
    ? riskBorder[data.risk]
    : selected ? '#6366f1' : colors.border;

  const riskPulse = data.risk === 'critical' || data.risk === 'high';

  const handleStyle: React.CSSProperties = {
    background: colors.border, width: 9, height: 9,
    border: '2px solid white', borderRadius: '50%',
  };

  return (
    <div
      style={{
        background:    colors.bg,
        border:        `2px solid ${borderColor}`,
        boxShadow:     selected
          ? `0 0 0 3px ${colors.glow}, 0 4px 16px rgba(0,0,0,0.10)`
          : data.modernized
            ? `0 0 0 2px #22c55e40, 0 2px 8px rgba(0,0,0,0.06)`
            : `0 2px 8px rgba(0,0,0,0.06)`,
        outline:       riskPulse ? `3px solid ${riskBorder[data.risk!]}30` : 'none',
        outlineOffset: '3px',
        transition:    'all 0.18s ease',
        minWidth:      130,
        maxWidth:      172,
      }}
      className="rounded-xl px-3 py-2.5 text-center cursor-pointer select-none relative"
    >
      <Handle type="target" position={Position.Top}    style={handleStyle} />
      <Handle type="source" position={Position.Bottom} style={handleStyle} />
      <Handle type="source" position={Position.Right}  id="right" style={handleStyle} />
      <Handle type="target" position={Position.Left}   id="left"  style={handleStyle} />

      {/* Modernized badge */}
      {data.modernized && (
        <div className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-green-500 text-white flex items-center justify-center text-[10px] font-bold shadow-sm ring-2 ring-white">
          ✓
        </div>
      )}

      <div className="flex justify-center mb-1.5">
        <CloudIcon nodeType={data.nodeType} iconKey={data.iconKey} cloud={(data.cloud ?? 'generic') as CloudContext} size={30} />
      </div>
      <div style={{ color: colors.text }} className="text-[11px] font-bold leading-tight truncate" title={data.label}>
        {data.label}
      </div>
      {data.detail && (
        <div className="text-[9px] text-neutral-400 mt-0.5 leading-tight truncate" title={data.detail}>
          {data.detail}
        </div>
      )}
      {data.risk && data.risk !== 'none' && (
        <span className={`inline-block mt-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wide ${
          data.risk === 'critical' ? 'bg-red-100 text-red-700 ring-1 ring-red-300' :
          data.risk === 'high'     ? 'bg-orange-100 text-orange-700 ring-1 ring-orange-300' :
          data.risk === 'medium'   ? 'bg-yellow-100 text-yellow-700' :
                                     'bg-green-100 text-green-700'
        }`}>
          {data.risk}
        </span>
      )}
      {data.badge && !(data.risk && data.risk !== 'none') && (
        <span className="inline-block mt-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-green-100 text-green-700 ring-1 ring-green-200">
          {data.badge}
        </span>
      )}
    </div>
  );
}

const NODE_TYPES: NodeTypes = {
  arch: ArchNode as unknown as NodeTypes['arch'],
};

// ─────────────────────────────────────────────────────────
// Builder helpers
// ─────────────────────────────────────────────────────────

const cell = (c: number, r: number, cw = 220, rh = 160, ox = 60, oy = 50) =>
  ({ x: c * cw + ox, y: r * rh + oy });

function mkNode(
  id:       string,
  label:    string,
  nodeType: string,
  position: { x: number; y: number },
  opts: Partial<ArchNodeData> = {},
  cloud: CloudContext = 'generic',
): Node {
  const ik = ((opts.iconKey ?? nodeType) as IconKey);
  return {
    id, type: 'arch', position,
    data: {
      label, nodeType,
      iconKey: SVG_ICONS[ik] ? ik : (nodeType as IconKey),
      cloud,
      modernized: true,
      ...opts,
    } as ArchNodeData,
  };
}

function mkNodeFactory(cloud: CloudContext) {
  return (
    id: string,
    label: string,
    nodeType: string,
    position: { x: number; y: number },
    opts: Partial<ArchNodeData> = {},
  ) => mkNode(id, label, nodeType, position, opts, cloud);
}

function mkEdge(
  id:     string,
  source: string,
  target: string,
  opts: {
    label?:         string;
    animated?:      boolean;
    color?:         string;
    dashed?:        boolean;
    sourceHandle?:  string;
    targetHandle?:  string;
    width?:         number;
  } = {},
): Edge {
  const color = opts.color ?? '#94a3b8';
  return {
    id, source, target,
    sourceHandle: opts.sourceHandle,
    targetHandle: opts.targetHandle,
    animated:     opts.animated ?? false,
    label:        opts.label,
    type:         'smoothstep',
    markerEnd:    { type: MarkerType.ArrowClosed, color, width: 14, height: 14 },
    style: {
      stroke:          color,
      strokeWidth:     opts.width ?? 1.8,
      strokeDasharray: opts.dashed ? '5 4' : undefined,
    },
    labelStyle:     { fontSize: 10, fill: '#64748b', fontWeight: 500 },
    labelBgStyle:   { fill: '#f8fafc', fillOpacity: 0.92 },
    labelBgPadding: [4, 3] as [number, number],
    labelBgBorderRadius: 4,
  };
}

// ─────────────────────────────────────────────────────────
// Plan inference context
// ─────────────────────────────────────────────────────────

interface ModernizedContext {
  cloud:        'azure' | 'aws' | 'gcp' | 'generic';
  strategy:     string;
  components:   ArchitectureComponent[];
  services:     ServiceMapping[];
  dataFlow:     string;
  networking:   string;
  securityModel: string;
  pattern:      string;
  allStr:       string;
  // Detected from service mapping & components
  hasK8s:       boolean;
  hasServerless: boolean;
  hasContainers: boolean;
  hasFrontend:  boolean;
  hasBackend:   boolean;
  hasDB:        boolean;
  hasCache:     boolean;
  hasQueue:     boolean;
  hasCDN:       boolean;
  hasLB:        boolean;
  hasWAF:       boolean;
  hasAuth:      boolean;
  hasMonitor:   boolean;
  hasCICD:      boolean;
  hasVPC:       boolean;
  hasGateway:   boolean;
  hasStorage:   boolean;
  hasMicro:     boolean;
}

function inferContext(plan: ModernizationPlan): ModernizedContext {
  const cloud = (['azure', 'aws', 'gcp'].includes(plan.target_cloud)
    ? plan.target_cloud : 'generic') as ModernizedContext['cloud'];

  const arch      = plan.target_architecture ?? {} as any;
  const comps     = arch.components ?? [];
  const services  = plan.service_mapping ?? [];
  const dataFlow  = arch.data_flow ?? '';
  const networking = arch.networking ?? '';
  const securityModel = arch.security_model ?? '';
  const pattern   = arch.pattern ?? '';
  const strategy  = plan.transformation_type ?? '';
  const desc      = arch.description ?? '';

  // Combine all text for keyword search
  const allStr = [
    desc, dataFlow, networking, securityModel, pattern, strategy,
    ...comps.map((c: ArchitectureComponent) =>
      `${c.name} ${c.type ?? ''} ${c.cloud_equivalent ?? ''} ${c.description ?? ''} ${c.scaling_strategy ?? ''}`),
    ...services.map((s: ServiceMapping) =>
      `${s.current} ${s.target} ${s.cloud_service} ${s.rationale}`),
    JSON.stringify(plan.ci_cd_pipeline ?? {}),
    JSON.stringify(plan.infrastructure_as_code ?? {}),
    JSON.stringify(plan.testing_strategy ?? {}),
  ].join(' ').toLowerCase();

  const has = (...kws: string[]) => kws.some(k => allStr.includes(k));

  return {
    cloud, strategy, components: comps, services, dataFlow, networking,
    securityModel, pattern, allStr,
    hasK8s:        has('kubernetes', 'k8s', 'aks', 'eks', 'gke', 'helm', 'container orchestr'),
    hasServerless: has('serverless', 'function', 'lambda', 'azure func', 'cloud run', 'cloud function'),
    hasContainers: has('container', 'docker', 'aci', 'ecs', 'fargate'),
    hasFrontend:   has('frontend', 'static web', 'spa', 'react', 'vue', 'angular', 'cdn', 'web app'),
    hasBackend:    has('backend', 'api', 'app service', 'compute', 'server', 'service'),
    hasDB:         has('database', 'sql', 'cosmos', 'dynamo', 'rds', 'postgres', 'mysql', 'mongo', 'firestore', 'cloud sql'),
    hasCache:      has('redis', 'cache', 'elasticache', 'memcached'),
    hasQueue:      has('queue', 'message', 'service bus', 'sqs', 'kafka', 'pub/sub', 'rabbitmq', 'event hub', 'event grid'),
    hasCDN:        has('cdn', 'front door', 'cloudfront', 'cloud cdn', 'edge'),
    hasLB:         has('load balancer', 'app gateway', 'alb', 'nlb', 'traffic manager', 'ingress'),
    hasWAF:        has('waf', 'firewall', 'ddos', 'front door', 'shield'),
    hasAuth:       has('auth', 'identity', 'entra', 'azure ad', 'cognito', 'oauth', 'jwt', 'iam', 'sso'),
    hasMonitor:    has('monitor', 'observ', 'telemetry', 'log', 'prometheus', 'grafana', 'datadog', 'app insights', 'cloudwatch'),
    hasCICD:       has('ci/cd', 'pipeline', 'github actions', 'azure devops', 'jenkins', 'gitlab'),
    hasVPC:        has('vnet', 'vpc', 'private', 'subnet', 'network', 'nsg'),
    hasGateway:    has('api gateway', 'api management', 'apim', 'gateway'),
    hasStorage:    has('blob', 'storage', 's3', 'bucket', 'file share'),
    hasMicro:      has('microservice', 'service mesh', 'micro-service', 'domain-driven'),
  };
}

// Cloud-specific label helpers
function cloudLabel(cloud: string, azure: string, aws: string, gcp: string, generic: string) {
  return cloud === 'azure' ? azure : cloud === 'aws' ? aws : cloud === 'gcp' ? gcp : generic;
}

function cloudIcon(cloud: string, azure: IconKey, aws: IconKey, gcp: IconKey, generic: IconKey): IconKey {
  return cloud === 'azure' ? azure : cloud === 'aws' ? aws : cloud === 'gcp' ? gcp : generic;
}

// ─────────────────────────────────────────────────────────
// VIEW 1 — Modernized Infrastructure
// ─────────────────────────────────────────────────────────

function buildModernizedInfra(plan: ModernizationPlan) {
  const d = inferContext(plan);
  const N: Node[] = [];
  const E: Edge[] = [];
  const n = mkNodeFactory(d.cloud as CloudContext);

  // Row 0 — Users / Internet
  N.push(n('internet', 'Internet / Users', 'internet', cell(2, 0)));

  // Row 1 — Edge (CDN + WAF)
  if (d.hasCDN || d.hasWAF) {
    const edgeLabel = cloudLabel(d.cloud,
      'Azure Front Door', 'CloudFront + Shield', 'Cloud CDN + Armor', 'CDN + WAF');
    N.push(n('edge', edgeLabel, d.hasWAF ? 'waf' : 'cdn', cell(2, 1), {
      detail: 'Global edge · DDoS protection · TLS termination',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-inet-edge', 'internet', 'edge', { color: '#ef4444', label: 'HTTPS', animated: true }));
  }

  // DNS
  N.push(n('dns', cloudLabel(d.cloud, 'Azure DNS', 'Route 53', 'Cloud DNS', 'Managed DNS'),
    'dns', cell(0, 1), { detail: 'DNS + Health checks', badge: 'Managed' }));
  E.push(mkEdge('e-dns', 'dns', (d.hasCDN || d.hasWAF) ? 'edge' : 'internet', { color: '#94a3b8', dashed: true }));

  // Row 2 — Load Balancer / API Gateway
  const lbTarget = (d.hasCDN || d.hasWAF) ? 'edge' : 'internet';

  if (d.hasLB || d.hasGateway) {
    const label = d.hasGateway
      ? cloudLabel(d.cloud, 'API Management', 'API Gateway', 'Apigee / Cloud Endpoints', 'API Gateway')
      : cloudLabel(d.cloud, 'App Gateway / LB', 'ALB + NLB', 'Cloud LB', 'Load Balancer');
    const icon = d.hasGateway ? 'gateway' : 'lb';
    N.push(n('lb', label, icon, cell(2, 2), {
      detail: 'Rate limiting · Routing · SSL offload',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-edge-lb', lbTarget, 'lb', { color: '#22c55e', label: 'route', animated: true }));
  }

  const computeSrc = (d.hasLB || d.hasGateway) ? 'lb' : lbTarget;

  // Row 3 — Compute Tier
  if (d.hasK8s) {
    const label = cloudLabel(d.cloud, 'AKS Cluster', 'EKS Cluster', 'GKE Cluster', 'Kubernetes');
    const ik = cloudIcon(d.cloud, 'azure_aks', 'kubernetes', 'gcp_gke', 'kubernetes');
    N.push(n('compute', label, 'kubernetes', cell(2, 3), {
      iconKey: ik, detail: 'Auto-scale · Self-healing · HPA',
      badge: 'Cloud-Native',
    }));
    E.push(mkEdge('e-lb-compute', computeSrc, 'compute', { animated: true, color: '#326ce5', label: 'ingress' }));
  } else if (d.hasServerless) {
    const label = cloudLabel(d.cloud, 'Azure Functions', 'AWS Lambda', 'Cloud Run / Functions', 'Serverless Functions');
    const ik = cloudIcon(d.cloud, 'azure_func', 'aws_lambda', 'gcp_run', 'serverless');
    N.push(n('compute', label, 'serverless', cell(2, 3), {
      iconKey: ik, detail: 'Pay-per-use · Event-driven · Auto-scale',
      badge: 'Serverless',
    }));
    E.push(mkEdge('e-lb-compute', computeSrc, 'compute', { animated: true, color: '#f59e0b', label: 'invoke' }));
  } else if (d.hasContainers) {
    const label = cloudLabel(d.cloud, 'Container Apps', 'ECS / Fargate', 'Cloud Run', 'Managed Containers');
    N.push(n('compute', label, 'container', cell(2, 3), {
      detail: 'Managed container platform · Auto-scale',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-lb-compute', computeSrc, 'compute', { animated: true, color: '#6366f1', label: 'route' }));
  } else {
    const label = cloudLabel(d.cloud, 'App Service', 'Elastic Beanstalk', 'App Engine', 'Managed PaaS');
    const ik = cloudIcon(d.cloud, 'azure_app', 'aws_ec2', 'gcp_run', 'backend');
    N.push(n('compute', label, 'backend', cell(2, 3), {
      iconKey: ik, detail: 'Managed PaaS · Auto-scale · Deployment slots',
      badge: 'PaaS',
    }));
    E.push(mkEdge('e-lb-compute', computeSrc, 'compute', { animated: true, color: '#8b5cf6', label: 'forward' }));
  }

  // Frontend hosting (if separate)
  if (d.hasFrontend) {
    const label = cloudLabel(d.cloud, 'Static Web App', 'S3 + CloudFront', 'Firebase Hosting', 'Static Hosting');
    N.push(n('fe_host', label, 'frontend', cell(0, 3), {
      detail: 'SPA · CDN-backed · Globally distributed',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-cdn-fe', (d.hasCDN || d.hasWAF) ? 'edge' : 'internet', 'fe_host', {
      color: '#3b82f6', label: 'static assets',
    }));
  }

  // Row 4 — Data layer
  if (d.hasDB) {
    const label = cloudLabel(d.cloud,
      d.allStr.includes('cosmos') ? 'Cosmos DB' : 'Azure SQL / PostgreSQL',
      d.allStr.includes('dynamo') ? 'DynamoDB' : 'RDS / Aurora',
      d.allStr.includes('firestore') ? 'Firestore' : 'Cloud SQL',
      'Managed Database');
    const ik = cloudIcon(d.cloud, 'database', 'aws_rds', 'gcp_sql', 'database');
    N.push(n('db', label, 'database', cell(1, 4), {
      iconKey: ik,
      detail: 'Encrypted at rest · Auto-backups · Geo-replication',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-compute-db', 'compute', 'db', { color: '#10b981', label: 'SQL / ORM' }));
  }

  if (d.hasCache) {
    const label = cloudLabel(d.cloud, 'Azure Cache (Redis)', 'ElastiCache', 'Memorystore', 'Managed Redis');
    N.push(n('cache', label, 'cache', cell(2, 4), {
      detail: 'Sub-ms reads · Session store · Auto-failover',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-compute-cache', 'compute', 'cache', { color: '#fb923c', label: 'cache' }));
  }

  if (d.hasQueue) {
    const label = cloudLabel(d.cloud,
      d.allStr.includes('event hub') ? 'Event Hubs' : 'Service Bus',
      d.allStr.includes('kafka') ? 'MSK (Kafka)' : 'SQS / SNS',
      'Pub/Sub',
      'Message Queue');
    const ik = cloudIcon(d.cloud, 'azure_bus', 'queue', 'queue', 'queue');
    N.push(n('queue', label, 'queue', cell(3, 4), {
      iconKey: ik,
      detail: 'Async messaging · Decoupled services',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-compute-queue', 'compute', 'queue', { animated: true, color: '#eab308', label: 'publish' }));
  }

  if (d.hasStorage) {
    const label = cloudLabel(d.cloud, 'Blob Storage', 'S3', 'Cloud Storage', 'Object Storage');
    const ik = cloudIcon(d.cloud, 'storage', 'aws_s3', 'storage', 'storage');
    N.push(n('storage', label, 'storage', cell(0, 4), {
      iconKey: ik,
      detail: 'Files · Backups · Artifacts · Lifecycle',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-compute-storage', 'compute', 'storage', { color: '#0ea5e9', label: 'blob', dashed: true }));
  }

  // Row 5 — Supporting Services
  if (d.hasCICD) {
    N.push(n('cicd', cloudLabel(d.cloud, 'Azure DevOps', 'CodePipeline', 'Cloud Build', 'CI/CD Pipeline'),
      'ci_cd', cell(0, 5), { detail: 'Build · Test · Deploy · IaC', badge: 'Automated' }));
    E.push(mkEdge('e-cicd', 'cicd', 'compute', { color: '#4ade80', label: 'deploy', dashed: true }));
  }

  if (d.hasMonitor) {
    N.push(n('monitor', cloudLabel(d.cloud, 'Azure Monitor + App Insights', 'CloudWatch + X-Ray', 'Cloud Monitoring', 'Observability Stack'),
      'monitor', cell(4, 3), { detail: 'Metrics · Traces · Alerts · Dashboards', badge: 'Managed' }));
    E.push(mkEdge('e-monitor', 'compute', 'monitor', {
      color: '#60a5fa', label: 'telemetry', dashed: true, sourceHandle: 'right', targetHandle: 'left',
    }));
  }

  if (d.hasAuth) {
    const label = cloudLabel(d.cloud, 'Entra ID / Azure AD', 'Cognito', 'Identity Platform', 'Identity Provider');
    const ik = cloudIcon(d.cloud, 'azure_ad', 'auth', 'auth', 'auth');
    N.push(n('auth', label, 'auth', cell(4, 4), {
      iconKey: ik,
      detail: 'OAuth2 · OIDC · MFA · Conditional Access',
      badge: 'Zero Trust',
    }));
    E.push(mkEdge('e-auth', 'compute', 'auth', {
      color: '#f43f5e', label: 'verify', dashed: true, sourceHandle: 'right', targetHandle: 'left',
    }));
  }

  return { nodes: N, edges: E };
}

// ─────────────────────────────────────────────────────────
// VIEW 2 — Data Flow Diagram (DFD)
// ─────────────────────────────────────────────────────────

function buildDataFlowGraph(plan: ModernizationPlan) {
  const d = inferContext(plan);
  const N: Node[] = [];
  const E: Edge[] = [];
  const n = mkNodeFactory(d.cloud as CloudContext);

  // External entities
  N.push(n('user', 'End User / Client', 'user', cell(3, 0)));

  // Frontend process
  if (d.hasFrontend) {
    N.push(n('fe', 'Frontend App', 'frontend', cell(3, 1), {
      detail: 'SPA · Renders UI · Calls APIs',
    }));
    E.push(mkEdge('e-user-fe', 'user', 'fe', { animated: true, color: '#3b82f6', label: 'HTTP/S' }));
  }

  // API Gateway / Backend
  if (d.hasGateway) {
    N.push(n('gw', cloudLabel(d.cloud, 'API Management', 'API Gateway', 'Apigee', 'API Gateway'),
      'gateway', cell(3, 2), { detail: 'Auth · Throttle · Transform · Route' }));
    E.push(mkEdge('e-fe-gw', d.hasFrontend ? 'fe' : 'user', 'gw', {
      animated: true, color: '#a855f7', label: 'REST / GraphQL',
    }));
  }

  const apiSrc = d.hasGateway ? 'gw' : d.hasFrontend ? 'fe' : 'user';

  // Auth flow (side)
  if (d.hasAuth) {
    const label = cloudLabel(d.cloud, 'Entra ID', 'Cognito', 'Identity Platform', 'Auth');
    const ik = cloudIcon(d.cloud, 'azure_ad', 'auth', 'auth', 'auth');
    N.push(n('auth', label, 'auth', cell(0, 2), { iconKey: ik, detail: 'Tokens · Claims · MFA' }));
    E.push(mkEdge('e-auth-gw', apiSrc, 'auth', { color: '#f43f5e', label: 'validate token', dashed: true }));
    if (d.hasFrontend) {
      E.push(mkEdge('e-fe-auth', 'fe', 'auth', { color: '#fda4af', label: 'login redirect' }));
    }
  }

  // Microservices or Monolith
  if (d.hasMicro) {
    const svcs = [
      { id: 'svc_a', label: 'Service A (Core)', detail: 'Business logic · CRUD', col: 1.5 },
      { id: 'svc_b', label: 'Service B (Processing)', detail: 'Compute · Transform', col: 3 },
      { id: 'svc_c', label: 'Service C (Notification)', detail: 'Email · Push · SMS', col: 4.5 },
    ];
    svcs.forEach((s, i) => {
      N.push(n(s.id, s.label, 'microservice', cell(s.col, 3), { detail: s.detail }));
      E.push(mkEdge(`e-api-${s.id}`, apiSrc, s.id, {
        color: '#c084fc', label: i === 0 ? 'request' : 'event', animated: i === 0,
      }));
    });

    // Inter-service communication
    E.push(mkEdge('e-svc-ab', 'svc_a', 'svc_b', { color: '#e9d5ff', label: 'async event', animated: true, dashed: true }));
    E.push(mkEdge('e-svc-bc', 'svc_b', 'svc_c', { color: '#e9d5ff', label: 'notify', dashed: true }));

    // Data stores per service
    if (d.hasDB) {
      N.push(n('db_a', 'Database (Service A)', 'database', cell(1, 4.5), { detail: 'Owned by Service A' }));
      E.push(mkEdge('e-svca-db', 'svc_a', 'db_a', { color: '#10b981', label: 'read/write' }));
    }
    if (d.hasQueue) {
      const busIk = cloudIcon(d.cloud, 'azure_bus', 'queue', 'queue', 'queue');
      N.push(n('event_bus', cloudLabel(d.cloud, 'Service Bus', 'SQS / EventBridge', 'Pub/Sub', 'Event Bus'),
        'event', cell(3, 4.5), { iconKey: busIk, detail: 'Decoupled messaging' }));
      E.push(mkEdge('e-svcb-bus', 'svc_b', 'event_bus', { animated: true, color: '#f59e0b', label: 'publish' }));
      E.push(mkEdge('e-bus-svcc', 'event_bus', 'svc_c', { animated: true, color: '#f59e0b', label: 'subscribe' }));
    }
    if (d.hasCache) {
      N.push(n('cache', 'Cache Layer', 'cache', cell(5, 3), { detail: 'Shared read cache' }));
      E.push(mkEdge('e-svca-cache', 'svc_a', 'cache', {
        color: '#fb923c', label: 'cache read', sourceHandle: 'right', targetHandle: 'left',
      }));
    }
  } else {
    // Single backend
    const beIk = cloudIcon(d.cloud, 'azure_app', 'aws_ec2', 'gcp_run', 'backend');
    N.push(n('backend', 'Backend Service', 'backend', cell(3, 3), {
      iconKey: beIk, detail: 'API handlers · Business logic',
    }));
    E.push(mkEdge('e-api-be', apiSrc, 'backend', { animated: true, color: '#8b5cf6', label: 'request' }));

    if (d.hasDB) {
      const dbIk = cloudIcon(d.cloud, 'database', 'aws_rds', 'gcp_sql', 'database');
      N.push(n('db', cloudLabel(d.cloud, 'Managed DB', 'RDS', 'Cloud SQL', 'Database'),
        'database', cell(2, 4.5), { iconKey: dbIk, detail: 'Persistent data store' }));
      E.push(mkEdge('e-be-db', 'backend', 'db', { color: '#10b981', label: 'read/write' }));
    }
    if (d.hasCache) {
      N.push(n('cache', 'Redis Cache', 'cache', cell(4, 4.5), { detail: 'Hot data · Sessions' }));
      E.push(mkEdge('e-be-cache', 'backend', 'cache', { color: '#fb923c', label: 'cache' }));
    }
    if (d.hasQueue) {
      const qIk = cloudIcon(d.cloud, 'azure_bus', 'queue', 'queue', 'queue');
      N.push(n('queue', 'Message Queue', 'queue', cell(5, 3), { iconKey: qIk, detail: 'Async processing' }));
      E.push(mkEdge('e-be-queue', 'backend', 'queue', {
        animated: true, color: '#eab308', label: 'enqueue', sourceHandle: 'right', targetHandle: 'left',
      }));
    }
  }

  // Storage
  if (d.hasStorage) {
    const stIk = cloudIcon(d.cloud, 'storage', 'aws_s3', 'storage', 'storage');
    N.push(n('storage', cloudLabel(d.cloud, 'Blob Storage', 'S3', 'Cloud Storage', 'Object Storage'),
      'storage', cell(0, 4.5), { iconKey: stIk, detail: 'Files · Media · Exports' }));
    const storageSrc = d.hasMicro ? 'svc_a' : 'backend';
    E.push(mkEdge('e-store', storageSrc, 'storage', { color: '#0ea5e9', label: 'upload/download', dashed: true }));
  }

  // Response flow back
  N.push(n('response', 'Response / Data', 'api', cell(6, 1), {
    detail: 'JSON / HTML / Events',
    modernized: false,
  }));
  const respSrc = d.hasMicro ? 'svc_a' : d.hasGateway ? 'gw' : 'backend';
  E.push(mkEdge('e-resp', respSrc, 'response', {
    color: '#f97316', label: 'response', animated: true, sourceHandle: 'right', targetHandle: 'left',
  }));

  return { nodes: N, edges: E };
}

// ─────────────────────────────────────────────────────────
// VIEW 3 — Network & Security Architecture (Modernized)
// ─────────────────────────────────────────────────────────

function buildModernizedSecurity(plan: ModernizationPlan) {
  const d = inferContext(plan);
  const N: Node[] = [];
  const E: Edge[] = [];
  const n = mkNodeFactory(d.cloud as CloudContext);

  // Public Zone
  N.push(n('internet', 'Internet / Public', 'internet', cell(2, 0)));

  // DNS
  N.push(n('dns', cloudLabel(d.cloud, 'Azure DNS', 'Route 53', 'Cloud DNS', 'DNS'),
    'dns', cell(0, 0), { detail: 'DNSSEC · Health checks' }));
  E.push(mkEdge('e-dns', 'dns', 'internet', { color: '#94a3b8', dashed: true }));

  // Edge Security
  if (d.hasWAF || d.hasCDN) {
    N.push(n('waf', cloudLabel(d.cloud, 'Front Door + WAF', 'CloudFront + WAF + Shield', 'Cloud Armor', 'WAF + DDoS'),
      'waf', cell(2, 1), {
        detail: 'L7 filtering · Bot protection · Geo-blocking · OWASP ruleset',
        badge: 'Zero Trust',
      }));
    E.push(mkEdge('e-inet-waf', 'internet', 'waf', { color: '#ef4444', label: 'filtered', animated: true }));
  }

  // Identity Provider
  if (d.hasAuth) {
    const label = cloudLabel(d.cloud, 'Entra ID / Azure AD', 'Cognito + IAM', 'Identity Platform', 'Identity Provider');
    N.push(n('idp', label, 'auth', cell(5, 1), {
      iconKey: cloudIcon(d.cloud, 'azure_ad', 'auth', 'auth', 'auth'),
      detail: 'OAuth2 · OIDC · MFA · Conditional Access · RBAC',
      badge: 'Zero Trust',
    }));
    E.push(mkEdge('e-inet-idp', 'internet', 'idp', { animated: true, color: '#f43f5e', label: 'SSO / login' }));
  }

  // VPC / VNet Perimeter
  if (d.hasVPC) {
    const label = cloudLabel(d.cloud, 'VNet + Private Endpoints', 'VPC + Private Link', 'VPC + Private Access', 'Private Network');
    N.push(n('vpc', label, 'vpc', cell(0, 2), { detail: 'Network isolation · Private DNS zones' }));
    N.push(n('nsg', cloudLabel(d.cloud, 'NSG + Azure Firewall', 'Security Groups + NACL', 'VPC Firewall Rules', 'Firewall Rules'),
      'firewall', cell(1, 3), {
        detail: 'Micro-segmentation · Deny-by-default',
        badge: 'Zero Trust',
      }));
    E.push(mkEdge('e-vpc-nsg', 'vpc', 'nsg', { color: '#ef4444' }));
    const edgeSrc = (d.hasWAF || d.hasCDN) ? 'waf' : 'internet';
    E.push(mkEdge('e-edge-vpc', edgeSrc, 'vpc', { color: '#6b7280', label: 'private', dashed: true }));
  }

  // Application Zone
  const appDetail = d.hasK8s
    ? cloudLabel(d.cloud, 'AKS (Private Cluster)', 'EKS + Fargate', 'GKE Private', 'Kubernetes')
    : d.hasServerless
      ? 'Serverless (VNet-integrated)'
      : d.hasContainers
        ? 'Container Apps (VNet-integrated)'
        : 'PaaS (Private Endpoints)';
  const appIk = d.hasK8s
    ? cloudIcon(d.cloud, 'azure_aks', 'kubernetes', 'gcp_gke', 'kubernetes')
    : d.hasServerless
      ? cloudIcon(d.cloud, 'azure_func', 'aws_lambda', 'gcp_run', 'serverless')
      : 'container' as IconKey;
  N.push(n('app_zone', 'Application Zone', d.hasK8s ? 'kubernetes' : d.hasServerless ? 'serverless' : 'container', cell(3, 2), {
    iconKey: appIk, detail: appDetail, badge: 'Isolated',
  }));
  const appSrc = (d.hasWAF || d.hasCDN) ? 'waf' : 'internet';
  E.push(mkEdge('e-edge-app', d.hasVPC ? 'vpc' : appSrc, 'app_zone', {
    animated: true, color: '#6366f1', label: 'mTLS · TLS 1.3',
  }));
  if (d.hasAuth) {
    E.push(mkEdge('e-idp-app', 'idp', 'app_zone', { color: '#fda4af', label: 'token validation' }));
  }

  // Data — encrypted at rest
  if (d.hasDB) {
    const dbIk = cloudIcon(d.cloud, 'database', 'aws_rds', 'gcp_sql', 'database');
    N.push(n('db', cloudLabel(d.cloud, 'Azure SQL / Cosmos', 'RDS / Aurora', 'Cloud SQL', 'Managed DB'),
      'database', cell(2, 3), {
        iconKey: dbIk,
        detail: 'AES-256 at rest · TLS in transit · Geo-replicated',
        badge: 'Encrypted',
      }));
    E.push(mkEdge('e-app-db', 'app_zone', 'db', { color: '#10b981', label: 'TLS encrypted' }));
  }

  // Secrets / Key Vault
  N.push(n('vault', cloudLabel(d.cloud, 'Azure Key Vault', 'AWS Secrets Manager', 'Secret Manager', 'Secrets Vault'),
    'secret', cell(4, 3), {
      detail: 'Keys · Certs · Connection strings · Auto-rotation',
      badge: 'Managed',
    }));
  E.push(mkEdge('e-app-vault', 'app_zone', 'vault', { color: '#dc2626', label: 'read secrets', animated: true }));

  // Encryption
  N.push(n('enc', 'Encryption (TLS / PKI)', 'encryption', cell(3, 4), {
    detail: 'TLS 1.3 · mTLS · AES-256 · Customer-managed keys',
    badge: 'Enforced',
  }));
  E.push(mkEdge('e-app-enc', 'app_zone', 'enc', { color: '#7c3aed', label: 'enforce', dashed: true }));

  // SIEM / Security Monitoring
  if (d.hasMonitor) {
    N.push(n('siem', cloudLabel(d.cloud, 'Azure Sentinel + Defender', 'GuardDuty + SecurityHub', 'SCC + Chronicle', 'SIEM'),
      'monitor', cell(5, 4), {
        detail: 'Threat detection · SOAR · Audit logs · Compliance',
        badge: 'Managed',
      }));
    E.push(mkEdge('e-app-siem', 'app_zone', 'siem', {
      color: '#60a5fa', label: 'audit logs', dashed: true, sourceHandle: 'right',
    }));
    E.push(mkEdge('e-vault-siem', 'vault', 'siem', { color: '#93c5fd', label: 'access logs', dashed: true }));
  }

  // Compliance badge node
  N.push(n('compliance', 'Compliance & Governance', 'encryption', cell(0, 4), {
    detail: 'SOC2 · HIPAA · GDPR · ISO 27001',
    badge: 'Policy-Enforced',
    modernized: true,
  }));
  if (d.hasVPC) {
    E.push(mkEdge('e-nsg-compl', 'nsg', 'compliance', { color: '#7c3aed', dashed: true, label: 'audit' }));
  }

  return { nodes: N, edges: E };
}

// ─────────────────────────────────────────────────────────
// VIEW 4 — Application Architecture (Modernized)
// ─────────────────────────────────────────────────────────

function buildModernizedApp(plan: ModernizationPlan) {
  const d = inferContext(plan);
  const N: Node[] = [];
  const E: Edge[] = [];
  const n = mkNodeFactory(d.cloud as CloudContext);

  // Client
  N.push(n('user', 'User / Browser', 'user', cell(3, 0)));

  // Frontend
  if (d.hasFrontend) {
    N.push(n('fe', 'Frontend (SPA)', 'frontend', cell(3, 1), {
      detail: 'TypeScript · CDN-backed · PWA',
      badge: 'Modernized',
    }));
    E.push(mkEdge('e-user-fe', 'user', 'fe', { animated: true, color: '#3b82f6', label: 'HTTPS' }));
  }

  // API Gateway
  if (d.hasGateway || d.hasLB) {
    N.push(n('gw', cloudLabel(d.cloud, 'API Management', 'API Gateway', 'Apigee', 'API Gateway'),
      'gateway', cell(3, 2), {
        detail: 'Auth · Rate limiting · Routing · Versioning',
        badge: 'Managed',
      }));
    E.push(mkEdge('e-fe-gw', d.hasFrontend ? 'fe' : 'user', 'gw', {
      animated: true, color: '#a855f7', label: 'REST / GraphQL',
    }));
  }

  const svcSrc = (d.hasGateway || d.hasLB) ? 'gw' : d.hasFrontend ? 'fe' : 'user';

  // Auth (side)
  if (d.hasAuth) {
    N.push(n('auth', cloudLabel(d.cloud, 'Entra ID', 'Cognito', 'Identity Platform', 'Auth Provider'),
      'auth', cell(6, 2), {
        iconKey: cloudIcon(d.cloud, 'azure_ad', 'auth', 'auth', 'auth'),
        detail: 'OAuth2 · OIDC · MFA · RBAC',
        badge: 'Zero Trust',
      }));
    E.push(mkEdge('e-gw-auth', svcSrc, 'auth', { color: '#f43f5e', label: 'validate', dashed: true }));
    if (d.hasFrontend) {
      E.push(mkEdge('e-fe-auth', 'fe', 'auth', {
        color: '#fda4af', label: 'login', sourceHandle: 'right', targetHandle: 'left',
      }));
    }
  }

  // Services
  const svcRow = 3;
  if (d.hasMicro) {
    // Derive services from plan components or fallback
    const compSvcs = d.components
      .filter(c => c.type && ['service', 'microservice', 'api', 'backend', 'worker'].some(t =>
        (c.type ?? '').toLowerCase().includes(t) || (c.name ?? '').toLowerCase().includes(t)))
      .slice(0, 5);

    const svcList = compSvcs.length >= 2
      ? compSvcs.map((c, i) => ({
          id: `svc_${i}`,
          label: c.name,
          detail: c.description ?? c.cloud_equivalent ?? '',
          col: i * 1.3 + 0.5,
        }))
      : [
          { id: 'svc_core',   label: 'Core API Service', detail: 'Business logic · CRUD', col: 1.5 },
          { id: 'svc_worker', label: 'Worker Service',   detail: 'Background processing', col: 3 },
          { id: 'svc_notify', label: 'Notification Svc', detail: 'Email · Push · SMS',     col: 4.5 },
        ];

    svcList.forEach((s, i) => {
      N.push(n(s.id, s.label, 'microservice', cell(s.col, svcRow), {
        detail: s.detail,
        badge: 'Microservice',
      }));
      E.push(mkEdge(`e-gw-${s.id}`, svcSrc, s.id, {
        color: '#c084fc', label: i === 0 ? 'REST' : 'event', animated: i === 0,
      }));
    });

    // Inter-service edges
    if (svcList.length >= 2) {
      E.push(mkEdge('e-svc-01', svcList[0].id, svcList[1].id, {
        color: '#e9d5ff', label: 'async', animated: true, dashed: true,
      }));
    }
    if (svcList.length >= 3) {
      E.push(mkEdge('e-svc-12', svcList[1].id, svcList[2].id, {
        color: '#e9d5ff', label: 'event', dashed: true,
      }));
    }

    // Data per service
    const dataRow = svcRow + 1;
    if (d.hasDB) {
      const dbIk = cloudIcon(d.cloud, 'database', 'aws_rds', 'gcp_sql', 'database');
      N.push(n('db', 'Managed Database', 'database', cell(1, dataRow), {
        iconKey: dbIk, detail: 'Per-service data ownership', badge: 'Managed',
      }));
      E.push(mkEdge('e-svc-db', svcList[0].id, 'db', { color: '#10b981', label: 'query' }));
    }
    if (d.hasCache) {
      N.push(n('cache', 'Distributed Cache', 'cache', cell(2.5, dataRow), {
        detail: 'Shared hot-path cache', badge: 'Managed',
      }));
      E.push(mkEdge('e-svc-cache', svcList[0].id, 'cache', { color: '#fb923c', label: 'cache' }));
    }
    if (d.hasQueue) {
      const qIk = cloudIcon(d.cloud, 'azure_bus', 'queue', 'queue', 'queue');
      N.push(n('queue', cloudLabel(d.cloud, 'Service Bus', 'SQS', 'Pub/Sub', 'Event Bus'),
        'event', cell(4, dataRow), { iconKey: qIk, detail: 'Event-driven messaging', badge: 'Managed' }));
      E.push(mkEdge('e-svc-queue', svcList.length >= 2 ? svcList[1].id : svcList[0].id, 'queue', {
        animated: true, color: '#f59e0b', label: 'publish',
      }));
    }

  } else if (d.hasServerless) {
    // Serverless functions
    const ik = cloudIcon(d.cloud, 'azure_func', 'aws_lambda', 'gcp_run', 'serverless');
    N.push(n('fn_api', 'API Handlers', 'serverless', cell(2, svcRow), {
      iconKey: ik, detail: 'HTTP-triggered functions', badge: 'Serverless',
    }));
    N.push(n('fn_bg', 'Background Jobs', 'serverless', cell(4, svcRow), {
      iconKey: ik, detail: 'Timer / Queue triggered', badge: 'Serverless',
    }));
    E.push(mkEdge('e-gw-fn1', svcSrc, 'fn_api', { animated: true, color: '#f59e0b', label: 'invoke' }));
    E.push(mkEdge('e-gw-fn2', svcSrc, 'fn_bg', { color: '#f59e0b', label: 'async', dashed: true }));

    const dr = svcRow + 1;
    if (d.hasDB) {
      const dbIk = cloudIcon(d.cloud, 'database', 'aws_rds', 'gcp_sql', 'database');
      N.push(n('db', 'Managed Database', 'database', cell(2, dr), { iconKey: dbIk, badge: 'Managed' }));
      E.push(mkEdge('e-fn-db', 'fn_api', 'db', { color: '#10b981', label: 'query' }));
    }
    if (d.hasQueue) {
      const qIk = cloudIcon(d.cloud, 'azure_bus', 'queue', 'queue', 'queue');
      N.push(n('queue', 'Event Queue', 'queue', cell(4, dr), { iconKey: qIk, badge: 'Managed' }));
      E.push(mkEdge('e-fn-queue', 'fn_bg', 'queue', { animated: true, color: '#eab308', label: 'consume' }));
    }

  } else {
    // Modernized monolith / layered
    const beIk = cloudIcon(d.cloud, 'azure_app', 'aws_ec2', 'gcp_run', 'backend');
    N.push(n('be', 'Backend Service', 'backend', cell(3, svcRow), {
      iconKey: beIk, detail: 'Modernized API · Clean architecture', badge: 'Modernized',
    }));
    E.push(mkEdge('e-gw-be', svcSrc, 'be', { animated: true, color: '#8b5cf6', label: 'REST' }));

    const dr = svcRow + 1;
    if (d.hasDB) {
      const dbIk = cloudIcon(d.cloud, 'database', 'aws_rds', 'gcp_sql', 'database');
      N.push(n('db', 'Managed Database', 'database', cell(2, dr), { iconKey: dbIk, badge: 'Managed' }));
      E.push(mkEdge('e-be-db', 'be', 'db', { color: '#10b981', label: 'SQL / ORM' }));
    }
    if (d.hasCache) {
      N.push(n('cache', 'Cache Layer', 'cache', cell(4, dr), { badge: 'Managed' }));
      E.push(mkEdge('e-be-cache', 'be', 'cache', { color: '#fb923c', label: 'cache' }));
    }
    if (d.hasQueue) {
      const qIk = cloudIcon(d.cloud, 'azure_bus', 'queue', 'queue', 'queue');
      N.push(n('queue', 'Message Queue', 'queue', cell(5, svcRow), { iconKey: qIk, badge: 'Managed' }));
      E.push(mkEdge('e-be-queue', 'be', 'queue', {
        animated: true, color: '#eab308', label: 'enqueue', sourceHandle: 'right', targetHandle: 'left',
      }));
    }
  }

  // Observability (side)
  if (d.hasMonitor) {
    const src = d.hasMicro ? 'svc_0' : d.hasServerless ? 'fn_api' : 'be';
    N.push(n('monitor', 'Observability', 'monitor', cell(6, svcRow), {
      detail: 'APM · Distributed tracing · Logs',
      badge: 'Managed',
    }));
    E.push(mkEdge('e-mon', src, 'monitor', {
      color: '#60a5fa', label: 'metrics', dashed: true, sourceHandle: 'right', targetHandle: 'left',
    }));
  }

  return { nodes: N, edges: E };
}

// ─────────────────────────────────────────────────────────
// Service Mapping Panel (current → modernized)
// ─────────────────────────────────────────────────────────

function ServiceMappingPanel({ services }: { services: ServiceMapping[] }) {
  if (!services.length) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-dark-card border border-neutral-200 dark:border-dark-border rounded-xl overflow-hidden"
    >
      <div className="px-4 py-3 bg-surface-secondary border-b border-neutral-100">
        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
          🔄 Service Transformation Map
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
            {services.length} mappings
          </span>
        </p>
      </div>
      <div className="divide-y divide-neutral-50 dark:divide-neutral-800">
        {services.slice(0, 8).map((s, i) => (
          <div key={i} className="px-4 py-2.5 flex items-center gap-3 text-xs hover:bg-neutral-50 dark:hover:bg-dark-hover transition-colors">
            <span className="font-medium text-neutral-600 min-w-[100px] truncate" title={s.current}>{s.current}</span>
            <span className="text-neutral-400 flex-shrink-0">→</span>
            <span className="font-bold text-indigo-700 min-w-[100px] truncate" title={s.target}>{s.target}</span>
            <span className="text-[10px] text-neutral-400 truncate flex-1" title={s.cloud_service}>({s.cloud_service})</span>
            {s.migration_complexity && (
              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                s.migration_complexity === 'high' ? 'bg-red-100 text-red-700' :
                s.migration_complexity === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                'bg-green-100 text-green-700'
              }`}>
                {s.migration_complexity}
              </span>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────
// Layer Toggles
// ─────────────────────────────────────────────────────────

type LayerKey = 'client' | 'network' | 'compute' | 'app' | 'data' | 'security' | 'ops';

const LAYERS: { id: LayerKey; label: string; color: string }[] = [
  { id: 'client',   label: 'Client',   color: 'bg-sky-100 text-sky-700 border-sky-200' },
  { id: 'network',  label: 'Network',  color: 'bg-cyan-100 text-cyan-700 border-cyan-200' },
  { id: 'compute',  label: 'Compute',  color: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
  { id: 'app',      label: 'App',      color: 'bg-purple-100 text-purple-700 border-purple-200' },
  { id: 'data',     label: 'Data',     color: 'bg-green-100 text-green-700 border-green-200' },
  { id: 'security', label: 'Security', color: 'bg-red-100 text-red-700 border-red-200' },
  { id: 'ops',      label: 'Ops',      color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
];

// ─────────────────────────────────────────────────────────
// Node Detail Panel
// ─────────────────────────────────────────────────────────

interface SelNode { id: string; data: ArchNodeData }

function NodeDetailPanel({ node: sel, onClose }: { node: SelNode; onClose: () => void }) {
  const colors = NODE_COLORS[sel.data.nodeType] ?? NODE_COLORS.backend;
  return (
    <motion.div
      initial={{ opacity: 0, x: 24, scale: 0.97 }}
      animate={{ opacity: 1, x: 0,  scale: 1 }}
      exit={{   opacity: 0, x: 24, scale: 0.97 }}
      transition={{ duration: 0.18 }}
      className="absolute top-4 right-4 w-60 rounded-xl shadow-lg border z-50 overflow-hidden bg-white dark:bg-dark-card border-neutral-200 dark:border-dark-border"
      style={{ borderColor: colors.border }}
    >
      <div
        className="flex items-center justify-between px-4 py-3 border-b"
        style={{ background: colors.bg, borderColor: `${colors.border}44` }}
      >
        <div className="flex items-center gap-2">
          <CloudIcon nodeType={sel.data.nodeType} iconKey={sel.data.iconKey} cloud={(sel.data.cloud ?? 'generic') as CloudContext} size={22} />
          <span className="font-bold text-sm truncate max-w-[150px]" style={{ color: colors.text }}>
            {sel.data.label}
          </span>
        </div>
        <button
          onClick={onClose}
          className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-black/10 text-neutral-400 hover:text-neutral-600 text-base leading-none transition-colors"
        >
          ×
        </button>
      </div>
      <div className="px-4 py-3 space-y-3">
        <div>
          <p className="text-[10px] text-neutral-400 uppercase tracking-wider font-semibold mb-0.5">Component Type</p>
          <p className="text-xs font-semibold text-neutral-700 capitalize">{sel.data.nodeType.replace(/_/g, ' ')}</p>
        </div>
        {sel.data.detail && (
          <div>
            <p className="text-[10px] text-neutral-400 uppercase tracking-wider font-semibold mb-0.5">Details</p>
            <p className="text-xs text-neutral-600 leading-relaxed">{sel.data.detail}</p>
          </div>
        )}
        {sel.data.modernized && (
          <div className="bg-green-50 border border-green-200 rounded-lg px-3 py-2">
            <p className="text-[10px] text-green-600 uppercase tracking-wider font-semibold mb-0.5">Status</p>
            <p className="text-xs font-bold text-green-700">✓ Modernized — Cloud Managed</p>
          </div>
        )}
        {sel.data.badge && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
            <p className="text-xs font-semibold text-indigo-700">{sel.data.badge}</p>
          </div>
        )}
        {sel.data.tags && (sel.data.tags as string[]).length > 0 && (
          <div>
            <p className="text-[10px] text-neutral-400 uppercase tracking-wider font-semibold mb-1">Tags</p>
            <div className="flex flex-wrap gap-1">
              {(sel.data.tags as string[]).map(tag => (
                <span key={tag} className="text-[9px] px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200">{tag}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────
// Legend
// ─────────────────────────────────────────────────────────

function DiagramLegend({ view }: { view: ModViewId }) {
  const nodeItems = {
    'mod-infra':    [{ c: '#326ce5', l: 'Kubernetes / K8s' }, { c: '#f59e0b', l: 'Serverless' }, { c: '#10b981', l: 'Managed Database' }, { c: '#22c55e', l: 'Load Balancer' }, { c: '#0ea5e9', l: 'Storage' }, { c: '#4ade80', l: 'CI/CD' }],
    'mod-dfd':      [{ c: '#3b82f6', l: 'Frontend' }, { c: '#a855f7', l: 'API Gateway' }, { c: '#c084fc', l: 'Microservice' }, { c: '#10b981', l: 'Database' }, { c: '#f59e0b', l: 'Events / Queue' }, { c: '#f43f5e', l: 'Auth' }],
    'mod-security': [{ c: '#ef4444', l: 'WAF / Firewall' }, { c: '#dc2626', l: 'Secrets Vault' }, { c: '#f43f5e', l: 'Identity (Zero Trust)' }, { c: '#6366f1', l: 'App Zone' }, { c: '#7c3aed', l: 'Encryption' }, { c: '#60a5fa', l: 'SIEM' }],
    'mod-app':      [{ c: '#3b82f6', l: 'Frontend' }, { c: '#8b5cf6', l: 'Backend / API' }, { c: '#c084fc', l: 'Microservice' }, { c: '#10b981', l: 'Managed DB' }, { c: '#eab308', l: 'Event Bus' }, { c: '#f43f5e', l: 'Auth' }],
  }[view];

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {nodeItems.map(i => (
          <div key={i.l} className="flex items-center gap-1.5 text-xs text-neutral-600">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: i.c }} />
            {i.l}
          </div>
        ))}
      </div>
      <div className="w-px h-4 bg-neutral-200 hidden sm:block" />
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {[
          { label: 'Sync call',  cls: 'border-neutral-500' },
          { label: 'Async / optional', cls: 'border-dashed border-neutral-400' },
          { label: 'Active flow', cls: 'border-indigo-400' },
        ].map(e => (
          <div key={e.label} className="flex items-center gap-1.5 text-xs text-neutral-500">
            <div className={`w-6 border-t-2 flex-shrink-0 ${e.cls}`} />
            {e.label}
          </div>
        ))}
        <div className="flex items-center gap-1.5 text-xs text-neutral-500">
          <div className="w-4 h-4 rounded-full bg-green-500 text-white flex items-center justify-center text-[8px] font-bold">✓</div>
          Modernized
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Inner Canvas
// ─────────────────────────────────────────────────────────

function DiagramCanvasInner({
  rawNodes,
  rawEdges,
  hiddenLayers,
  fullscreen,
  onToggleFullscreen,
}: {
  rawNodes:           Node[];
  rawEdges:           Edge[];
  hiddenLayers:       Set<LayerKey>;
  fullscreen:         boolean;
  onToggleFullscreen: () => void;
}) {
  const { fitView } = useReactFlow();

  const visibleNodes = useMemo(() => {
    if (!hiddenLayers.size) return rawNodes;
    return rawNodes.map(n => {
      const cat = (NODE_COLORS[(n.data as ArchNodeData).nodeType]?.category ?? 'app') as LayerKey;
      return hiddenLayers.has(cat) ? { ...n, hidden: true } : n;
    });
  }, [rawNodes, hiddenLayers]);

  const visibleEdges = useMemo(() => {
    if (!hiddenLayers.size) return rawEdges;
    const vis = new Set(visibleNodes.filter(n => !n.hidden).map(n => n.id));
    return rawEdges.filter(e => vis.has(e.source) && vis.has(e.target));
  }, [rawEdges, visibleNodes, hiddenLayers]);

  const activeNodeCount = visibleNodes.filter(n => !n.hidden).length;
  const activeEdgeCount = visibleEdges.length;

  const [nodes, setNodes, onNodesChange] = useNodesState(visibleNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(visibleEdges);
  const [selNode, setSelNode] = useState<SelNode | null>(null);

  useEffect(() => { setNodes(visibleNodes); }, [visibleNodes, setNodes]);
  useEffect(() => { setEdges(visibleEdges); }, [visibleEdges, setEdges]);

  const onNodeClick = useCallback((_: React.MouseEvent, n: Node) => {
    setSelNode({ id: n.id, data: n.data as ArchNodeData });
  }, []);

  const onConnect = useCallback((_c: Connection) => {}, []);

  const handleFitView = useCallback(() => {
    fitView({ padding: 0.22, maxZoom: 1.25, duration: 400 });
  }, [fitView]);

  if (activeNodeCount === 0) {
    return (
      <div
        className="rounded-xl border border-neutral-200/80 bg-surface-secondary flex flex-col items-center justify-center gap-3"
        style={{ height: fullscreen ? '100%' : 550 }}
      >
        <span className="text-4xl">🔍</span>
        <p className="text-sm font-semibold text-neutral-500">All layers hidden</p>
        <p className="text-xs text-neutral-400">Re-enable a layer to see the diagram</p>
      </div>
    );
  }

  return (
    <div
      className="relative rounded-xl overflow-hidden border border-neutral-200/80 bg-surface-secondary"
      style={{ height: fullscreen ? '100%' : 550 }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onPaneClick={() => setSelNode(null)}
        nodeTypes={NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.22, maxZoom: 1.25 }}
        minZoom={0.15}
        maxZoom={3}
        proOptions={{ hideAttribution: true }}
        deleteKeyCode={null}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#cbd5e1" />
        <Controls showInteractive={false} className="!border-neutral-200 !shadow-sm !rounded-lg overflow-hidden" />
        <MiniMap
          nodeColor={(n) => NODE_COLORS[(n.data as ArchNodeData)?.nodeType ?? '']?.border ?? '#94a3b8'}
          maskColor="rgba(248,250,252,0.72)"
          className="!border-neutral-200 !shadow-sm !rounded-lg overflow-hidden"
          pannable
          zoomable
        />

        <Panel position="top-left">
          <div className="bg-white/95 backdrop-blur-sm border border-neutral-200 rounded-xl px-3 py-2 text-[11px] text-neutral-500 shadow-sm flex items-center gap-1.5">
            <span>🖱️</span>
            <span>Drag · Scroll to zoom · Click node for details</span>
          </div>
        </Panel>

        <Panel position="top-right">
          <div className="flex items-center gap-2">
            <div className="bg-white/95 backdrop-blur-sm border border-neutral-200 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-3 text-[11px] text-neutral-500">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-green-400 inline-block" />
                <strong className="text-neutral-700">{activeNodeCount}</strong> nodes
              </span>
              <span className="w-px h-3 bg-neutral-200" />
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-neutral-300 inline-block" />
                <strong className="text-neutral-700">{activeEdgeCount}</strong> edges
              </span>
            </div>
            <button
              onClick={handleFitView}
              title="Reset view"
              className="bg-white/95 backdrop-blur-sm border border-neutral-200 rounded-xl px-2.5 py-1.5 shadow-sm text-[11px] text-neutral-600 hover:text-indigo-600 hover:border-indigo-300 transition-colors flex items-center gap-1.5 font-medium"
            >
              <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Fit
            </button>
            <button
              onClick={onToggleFullscreen}
              title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="bg-white/95 backdrop-blur-sm border border-neutral-200 rounded-xl px-2.5 py-1.5 shadow-sm text-[11px] text-neutral-600 hover:text-indigo-600 hover:border-indigo-300 transition-colors flex items-center gap-1.5 font-medium"
            >
              {fullscreen ? (
                <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M5 1v4H1M11 1v4h4M5 15v-4H1M11 15v-4h4" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              )}
              {fullscreen ? 'Exit' : 'Expand'}
            </button>
          </div>
        </Panel>
      </ReactFlow>

      <AnimatePresence>
        {selNode && <NodeDetailPanel node={selNode} onClose={() => setSelNode(null)} />}
      </AnimatePresence>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Diagram Canvas wrapper
// ─────────────────────────────────────────────────────────

function DiagramCanvas({
  plan,
  view,
  hiddenLayers,
}: {
  plan:         ModernizationPlan;
  view:         ModViewId;
  hiddenLayers: Set<LayerKey>;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const builders = useMemo(() => ({
    'mod-infra':    buildModernizedInfra,
    'mod-dfd':      buildDataFlowGraph,
    'mod-security': buildModernizedSecurity,
    'mod-app':      buildModernizedApp,
  }), []);

  const { nodes: rawNodes, edges: rawEdges } = useMemo(
    () => builders[view](plan),
    [builders, view, plan],
  );

  useEffect(() => {
    if (fullscreen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [fullscreen]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setFullscreen(false); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const inner = (
    <ReactFlowProvider>
      <DiagramCanvasInner
        rawNodes={rawNodes}
        rawEdges={rawEdges}
        hiddenLayers={hiddenLayers}
        fullscreen={fullscreen}
        onToggleFullscreen={() => setFullscreen(f => !f)}
      />
    </ReactFlowProvider>
  );

  if (fullscreen) {
    return (
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] bg-neutral-900/80 backdrop-blur-sm flex flex-col p-4"
        >
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="text-sm font-semibold text-white/80">
              {MOD_VIEW_TABS.find(t => t.id === view)?.icon}{' '}
              {MOD_VIEW_TABS.find(t => t.id === view)?.label}
            </span>
            <button
              onClick={() => setFullscreen(false)}
              className="text-white/70 hover:text-white text-xs bg-white/10 hover:bg-white/20 rounded-lg px-3 py-1.5 transition-colors flex items-center gap-1.5"
            >
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M2 2l12 12M14 2L2 14" strokeLinecap="round"/>
              </svg>
              Close (Esc)
            </button>
          </div>
          <div ref={containerRef} className="flex-1 rounded-xl overflow-hidden">
            {inner}
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  return <div ref={containerRef}>{inner}</div>;
}

// ─────────────────────────────────────────────────────────
// View Tab Definitions
// ─────────────────────────────────────────────────────────

const MOD_VIEW_TABS = [
  {
    id:    'mod-infra' as const,
    icon:  '☁️',
    label: 'Modernized Infrastructure',
    desc:  'Cloud-native hosting: managed compute (K8s / Serverless / PaaS), databases, caching, messaging, CDN, and CI/CD — all auto-generated from the modernization plan.',
  },
  {
    id:    'mod-dfd' as const,
    icon:  '🔀',
    label: 'Data Flow Diagram',
    desc:  'End-to-end request and data flow through the modernized system — from user to frontend, API gateway, services, data stores, and response path.',
  },
  {
    id:    'mod-security' as const,
    icon:  '🛡️',
    label: 'Network & Security (Modernized)',
    desc:  'Zero-trust architecture: VNet/VPC isolation, WAF/DDoS, managed identity, secrets vault, encryption layers, SIEM, and compliance — following cloud security best practices.',
  },
  {
    id:    'mod-app' as const,
    icon:  '🧩',
    label: 'Application Architecture (Modernized)',
    desc:  'Modernized application design: microservices / serverless / clean architecture, API gateway, event-driven messaging, managed data stores, and observability.',
  },
];

type ModViewId = typeof MOD_VIEW_TABS[number]['id'];

// ─────────────────────────────────────────────────────────
// Main Export — ModernizationArchitectureDiagram
// ─────────────────────────────────────────────────────────

export default function ModernizationArchitectureDiagram({ plan }: { plan: ModernizationPlan }) {
  const [view, setView]               = useState<ModViewId>('mod-infra');
  const [hiddenLayers, setHiddenLayers] = useState<Set<LayerKey>>(new Set());

  const d       = useMemo(() => inferContext(plan), [plan]);
  const current = MOD_VIEW_TABS.find(t => t.id === view)!;

  const cloudBadge = { azure: '☁️ Azure', aws: '🟧 AWS', gcp: '🔵 GCP', generic: '☁️ Cloud' }[d.cloud];
  const strategyBadge = {
    lift_and_shift: 'Lift & Shift',
    replatform: 'Replatform',
    refactor_microservices: 'Microservices',
    cloud_native: 'Cloud-Native',
  }[d.strategy] ?? d.strategy;

  // Pre-compute node counts for tab badges
  const viewNodeCounts = useMemo(() => ({
    'mod-infra':    buildModernizedInfra(plan).nodes.length,
    'mod-dfd':      buildDataFlowGraph(plan).nodes.length,
    'mod-security': buildModernizedSecurity(plan).nodes.length,
    'mod-app':      buildModernizedApp(plan).nodes.length,
  }), [plan]);

  const toggleLayer = (l: LayerKey) =>
    setHiddenLayers(prev => {
      const next = new Set(prev);
      next.has(l) ? next.delete(l) : next.add(l);
      return next;
    });

  return (
    <div className="space-y-5">

      {/* Header */}
      <div>
        <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 flex flex-wrap items-center gap-2">
          🏛️ Modernized Architecture Diagrams
          <span className="badge badge-success">
            {cloudBadge} · {strategyBadge}
          </span>
          {d.hasMicro && <span className="badge" style={{ background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ede9fe' }}>Microservices</span>}
          {d.hasServerless && <span className="badge badge-warning">Serverless</span>}
          {d.hasK8s && <span className="badge" style={{ background: '#f0f9ff', color: '#0369a1', border: '1px solid #e0f2fe' }}>Kubernetes</span>}
        </h3>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
          Interactive, AI-driven diagrams generated from the modernization plan.
          Click any node for details. All components represent the <strong>future-state</strong> design.
        </p>
      </div>

      {/* View Tabs */}
      <div className="flex flex-wrap gap-2">
        {MOD_VIEW_TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => { setView(tab.id); setHiddenLayers(new Set()); }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all duration-150 border ${
              view === tab.id
                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 border-neutral-900 dark:border-white shadow-sm'
                : 'bg-white dark:bg-dark-tertiary text-neutral-600 dark:text-neutral-400 border-neutral-200 dark:border-dark-border hover:border-neutral-300 dark:hover:border-neutral-600 hover:bg-neutral-50 dark:hover:bg-dark-hover'
            }`}
          >
            <span>{tab.icon}</span>
            {tab.label}
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md ml-0.5 ${
              view === tab.id ? 'bg-white/20 text-white dark:bg-black/20 dark:text-neutral-900' : 'bg-neutral-100 dark:bg-dark-hover text-neutral-500 dark:text-neutral-400'
            }`}>
              {viewNodeCounts[tab.id]}
            </span>
          </button>
        ))}
      </div>

      {/* Description */}
      <div className="bg-surface-secondary dark:bg-dark-tertiary border border-neutral-100 dark:border-dark-border rounded-lg px-4 py-2.5 flex items-start gap-2.5">
        <span className="text-lg shrink-0 mt-0.5">{current.icon}</span>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">{current.desc}</p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Components',
            value: viewNodeCounts[view],
            icon: '🔷',
            color: 'text-green-600',
            bg: 'bg-green-50 border-green-100',
          },
          {
            label: 'Strategy',
            value: strategyBadge,
            icon: '🚀',
            color: 'text-indigo-600',
            bg: 'bg-indigo-50 border-indigo-100',
          },
          {
            label: 'Compute',
            value: [d.hasK8s && 'K8s', d.hasServerless && 'Serverless', d.hasContainers && 'Containers', !d.hasK8s && !d.hasServerless && !d.hasContainers && 'PaaS'].filter(Boolean).join(' · ') || '—',
            icon: '⚙️',
            color: 'text-purple-600',
            bg: 'bg-purple-50 border-purple-100',
          },
          {
            label: 'Services Mapped',
            value: d.services.length > 0 ? `${d.services.length} mappings` : '—',
            icon: '🔄',
            color: 'text-blue-600',
            bg: 'bg-blue-50 border-blue-100',
          },
        ].map(s => (
          <div key={s.label} className={`rounded-lg border px-3 py-2.5 ${s.bg}`}>
            <div className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium mb-1 flex items-center gap-1">
              <span>{s.icon}</span> {s.label}
            </div>
            <div className={`text-xs font-bold truncate ${s.color}`} title={String(s.value)}>
              {s.value}
            </div>
          </div>
        ))}
      </div>

      {/* Layer Toggles */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-medium uppercase tracking-wider shrink-0">
          Toggle layers:
        </span>
        {LAYERS.map(l => {
          const active = !hiddenLayers.has(l.id);
          return (
            <button
              key={l.id}
              onClick={() => toggleLayer(l.id)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all duration-150 ${
                active
                  ? l.color
                  : 'bg-white dark:bg-dark-tertiary text-neutral-400 dark:text-neutral-500 border-neutral-200 dark:border-dark-border line-through opacity-55 hover:opacity-80'
              }`}
            >
              {active ? '●' : '○'} {l.label}
            </button>
          );
        })}
        {hiddenLayers.size > 0 && (
          <button
            onClick={() => setHiddenLayers(new Set())}
            className="text-[11px] text-green-600 hover:text-green-800 font-semibold underline ml-1"
          >
            Show all
          </button>
        )}
      </div>

      {/* Diagram */}
      <AnimatePresence mode="wait">
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{   opacity: 0, y: -10 }}
          transition={{ duration: 0.22 }}
        >
          <DiagramCanvas plan={plan} view={view} hiddenLayers={hiddenLayers} />
        </motion.div>
      </AnimatePresence>

      {/* Legend */}
      <div className="card px-4 py-3">
        <p className="text-[10px] text-neutral-400 dark:text-neutral-500 uppercase tracking-wider font-medium mb-2">Legend</p>
        <DiagramLegend view={view} />
      </div>

      {/* Service Mapping */}
      {d.services.length > 0 && (
        <ServiceMappingPanel services={d.services} />
      )}
    </div>
  );
}
