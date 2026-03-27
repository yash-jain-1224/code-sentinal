/**
 * ArchitectureDiagram — Production-quality interactive React Flow architecture diagrams.
 *
 * Three views:
 *   1. Current Infrastructure  — Hosting, compute, DBs, networking, CI/CD, monitoring
 *   2. Application Architecture — FE/BE layers, microservices, APIs, data stores, auth
 *   3. Network & Security      — VPC/VNet, firewalls, IAM, encryption, risk callouts
 *
 * Features:
 *   - REAL official cloud-provider SVG icons (Azure / AWS / GCP) via cloudIcons registry
 *   - Graceful fallback to inline SVG for generic/unmatched nodes
 *   - Source/Target Handles on every node for proper edge routing
 *   - Directional arrows via MarkerEnd on every edge
 *   - Animated data-flow edges
 *   - Node detail side-panel on click
 *   - Layer toggle (show/hide categories)
 *   - MiniMap + Controls + Background
 *   - Detection summary badge bar
 *   - Security callout panel
 *   - Smooth view-switching (AnimatePresence + key remount)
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
  type Node,
  type Edge,
  type NodeTypes,
  type Connection,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { motion, AnimatePresence } from 'framer-motion';
import type { Report } from '@/types';

// ─────────────────────────────────────────────────────────
// SVG Icon Library — cloud-provider styled, inline SVG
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
      <line x1="4.5" y1="7" x2="19.5" y2="7" stroke="#64748b" strokeWidth="1.2"/>
      <line x1="4.5" y1="17" x2="19.5" y2="17" stroke="#64748b" strokeWidth="1.2"/>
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
      <rect x="16" y="11" width="2" height="6" rx="1" fill="white" opacity=".6"/>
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
      <line x1="5.6" y1="5.6" x2="9.5" y2="9.5" stroke="#326ce5" strokeWidth="1.5"/>
      <line x1="14.5" y1="14.5" x2="18.4" y2="18.4" stroke="#326ce5" strokeWidth="1.5"/>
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
      <line x1="12" y1="17" x2="12" y2="19" stroke="#64748b" strokeWidth="2"/>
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
      <circle cx="17" cy="13.5" r="1.2" fill="white"/>
    </svg>
  ),
  api: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="3" y="7" width="18" height="10" rx="2" fill="#f97316" opacity=".12" stroke="#f97316" strokeWidth="1.5"/>
      <text x="12" y="15" textAnchor="middle" fontSize="7" fontWeight="bold" fill="#f97316">API</text>
      <circle cx="6.5" cy="12" r="1.2" fill="#f97316"/>
      <circle cx="17.5" cy="12" r="1.2" fill="#f97316"/>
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
      <circle cx="10" cy="7.5" r="1" fill="#0ea5e9"/>
    </svg>
  ),
  queue: ({ size = 28 }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="2" y="7" width="14" height="10" rx="2" fill="#eab308" opacity=".8"/>
      <path d="M16 10l5 2-5 2" stroke="#ca8a04" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
      <line x1="5" y1="11" x2="11" y2="11" stroke="white" strokeWidth="1.2"/>
      <line x1="5" y1="14" x2="9" y2="14" stroke="white" strokeWidth="1.2"/>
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
// Real Cloud Icon resolver — returns a real icon URL if available,
// otherwise falls back to inline SVG
// ─────────────────────────────────────────────────────────

type CloudContext = 'aws' | 'azure' | 'gcp' | 'generic';

/**
 * Maps (nodeType, cloud) → a real icon URL from the CLOUD_ICONS registry.
 * Returns null if no real icon is available (falls back to inline SVG).
 */
function resolveRealIcon(nodeType: string, cloud: CloudContext): string | null {
  // AWS mappings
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
      monitor:      CLOUD_ICONS.aws.sagemaker,   // CloudWatch not available, use generic monitoring
      ci_cd:        CLOUD_ICONS.aws.ecs,
    };
    return m[nodeType] ?? null;
  }

  // Azure mappings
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
      database:     CLOUD_ICONS.azure.sqlDb,
      cache:        CLOUD_ICONS.azure.redis,
      storage:      CLOUD_ICONS.azure.storageAccount,
      queue:        CLOUD_ICONS.azure.sqlDb,           // Service Bus not in registry, use SQL as fallback
      azure_bus:    CLOUD_ICONS.azure.cosmosDb,
      lb:           CLOUD_ICONS.azure.loadBalancer,
      aws_elb:      CLOUD_ICONS.azure.loadBalancer,
      gateway:      CLOUD_ICONS.azure.appGateway,
      api:          CLOUD_ICONS.azure.appGateway,
      cdn:          CLOUD_ICONS.azure.frontDoor,
      waf:          CLOUD_ICONS.azure.frontDoor,
      firewall:     CLOUD_ICONS.azure.firewall,
      vpc:          CLOUD_ICONS.azure.vnet,
      vpn:          CLOUD_ICONS.azure.vnet,
      subnet:       CLOUD_ICONS.azure.vnet,
      auth:         CLOUD_ICONS.azure.mlStudio,        // Entra icon from identity folder
      azure_ad:     CLOUD_ICONS.azure.mlStudio,
      secret:       CLOUD_ICONS.azure.keyVault,
      encryption:   CLOUD_ICONS.azure.keyVault,
      monitor:      CLOUD_ICONS.azure.defenderCloud,
      microservice: CLOUD_ICONS.azure.containerInstances,
    };
    return m[nodeType] ?? null;
  }

  // GCP mappings
  if (cloud === 'gcp') {
    const m: Record<string, string> = {
      kubernetes:   CLOUD_ICONS.gcp.gke,
      gcp_gke:      CLOUD_ICONS.gcp.gke,
      serverless:   CLOUD_ICONS.gcp.cloudRun,
      gcp_run:      CLOUD_ICONS.gcp.cloudRun,
      vm:           CLOUD_ICONS.gcp.computeEngine,
      backend:      CLOUD_ICONS.gcp.computeEngine,
      container:    CLOUD_ICONS.gcp.cloudRun,
      database:     CLOUD_ICONS.gcp.cloudSql,
      gcp_sql:      CLOUD_ICONS.gcp.cloudSql,
      cache:        CLOUD_ICONS.gcp.cloudSql,
      storage:      CLOUD_ICONS.gcp.cloudStorage,
      queue:        CLOUD_ICONS.gcp.bigquery,
      monitor:      CLOUD_ICONS.gcp.vertexAi,
      microservice: CLOUD_ICONS.gcp.cloudRun,
    };
    return m[nodeType] ?? null;
  }

  return null;
}

/**
 * CloudIcon — renders a real cloud provider icon if available,
 * otherwise falls back to the inline SVG icon.
 */
function CloudIcon({
  nodeType,
  iconKey,
  cloud,
  size = 30,
}: {
  nodeType: string;
  iconKey:  IconKey;
  cloud:    CloudContext;
  size?:    number;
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

  // Fallback: inline SVG
  return <SvgIcon name={iconKey} size={size} />;
}

// ─────────────────────────────────────────────────────────
// Node colour palette (border · background · text · glow · category)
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
// ArchNodeData interface
// ─────────────────────────────────────────────────────────

export interface ArchNodeData {
  label:    string;
  iconKey:  IconKey;
  nodeType: string;
  cloud?:   'aws' | 'azure' | 'gcp' | 'generic';
  detail?:  string;
  badge?:   string;
  risk?:    'critical' | 'high' | 'medium' | 'low' | 'none';
  tags?:    string[];
  [key: string]: unknown;
}

// ─────────────────────────────────────────────────────────
// Custom ArchNode — SVG icons + 4 handles + risk styling
// ─────────────────────────────────────────────────────────

function ArchNode({ data, selected }: { data: ArchNodeData; selected: boolean }) {
  const colors = NODE_COLORS[data.nodeType] ?? NODE_COLORS.backend;

  const riskBorder: Record<string, string> = {
    critical: '#dc2626',
    high:     '#ea580c',
    medium:   '#d97706',
    low:      '#16a34a',
    none:     colors.border,
  };

  const borderColor = data.risk && data.risk !== 'none'
    ? riskBorder[data.risk]
    : selected ? '#6366f1' : colors.border;

  const riskPulse = data.risk === 'critical' || data.risk === 'high';

  const handleStyle: React.CSSProperties = {
    background:  colors.border,
    width:       9,
    height:      9,
    border:      '2px solid white',
    borderRadius: '50%',
  };

  return (
    <div
      style={{
        background:   colors.bg,
        border:       `2px solid ${borderColor}`,
        boxShadow:    selected
          ? `0 0 0 3px ${colors.glow}, 0 4px 16px rgba(0,0,0,0.10)`
          : `0 2px 8px rgba(0,0,0,0.06)`,
        outline:      riskPulse ? `3px solid ${riskBorder[data.risk!]}30` : 'none',
        outlineOffset: '3px',
        transition:   'all 0.18s ease',
        minWidth:     130,
        maxWidth:     172,
      }}
      className="rounded-2xl px-3 py-2.5 text-center cursor-pointer select-none"
    >
      {/* Handles */}
      <Handle type="target" position={Position.Top}    style={handleStyle} />
      <Handle type="source" position={Position.Bottom} style={handleStyle} />
      <Handle type="source" position={Position.Right}  id="right" style={handleStyle} />
      <Handle type="target" position={Position.Left}   id="left"  style={handleStyle} />

      {/* Icon */}
      <div className="flex justify-center mb-1.5">
        <CloudIcon nodeType={data.nodeType} iconKey={data.iconKey} cloud={(data.cloud ?? 'generic') as CloudContext} size={30} />
      </div>

      {/* Label */}
      <div
        style={{ color: colors.text }}
        className="text-[11px] font-bold leading-tight truncate"
        title={data.label}
      >
        {data.label}
      </div>

      {/* Detail */}
      {data.detail && (
        <div
          className="text-[9px] text-neutral-400 dark:text-neutral-500 mt-0.5 leading-tight truncate"
          title={data.detail}
        >
          {data.detail}
        </div>
      )}

      {/* Risk badge */}
      {data.risk && data.risk !== 'none' && (
        <span
          className={`inline-block mt-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wide ${
            data.risk === 'critical' ? 'bg-red-100 text-red-700 ring-1 ring-red-300' :
            data.risk === 'high'     ? 'bg-orange-100 text-orange-700 ring-1 ring-orange-300' :
            data.risk === 'medium'   ? 'bg-yellow-100 text-yellow-700' :
                                       'bg-green-100 text-green-700'
          }`}
        >
          {data.risk}
        </span>
      )}

      {/* Custom badge */}
      {data.badge && !(data.risk && data.risk !== 'none') && (
        <span className="inline-block mt-1 text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 ring-1 ring-red-200">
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
// Report inference — detect everything from report JSON
// ─────────────────────────────────────────────────────────

export interface DetectedContext {
  cloud:           'azure' | 'aws' | 'gcp' | 'generic';
  hasFrontend:     boolean;
  hasBackend:      boolean;
  hasDB:           boolean;
  hasQueue:        boolean;
  hasCache:        boolean;
  hasDocker:       boolean;
  hasKubernetes:   boolean;
  hasAuth:         boolean;
  hasCDN:          boolean;
  hasLB:           boolean;
  hasCICD:         boolean;
  hasMonitor:      boolean;
  hasMicro:        boolean;
  hasWAF:          boolean;
  hasVPN:          boolean;
  hasStorage:      boolean;
  isServerless:    boolean;
  isContainerized: boolean;
  feFramework:     string;
  beFramework:     string;
  dbEngine:        string;
  queueEngine:     string;
  secRisks: {
    hasHardcodedSecrets: boolean;
    hasCritical:         boolean;
    hasHigh:             boolean;
    count:               number;
    secretCount:         number;
  };
  allStr: string;
}

function detect(report: Report): DetectedContext {
  const ts  = (report.tech_stack        ?? {}) as Record<string, any>;
  const cr  = (report.cloud_readiness   ?? {}) as Record<string, any>;
  const sec = (report.security_findings ?? {}) as Record<string, any>;
  const fs  = (report.folder_structure  ?? {}) as Record<string, any>;

  const allStr = [ts, cr, sec, fs].map(o => JSON.stringify(o)).join('').toLowerCase();
  const has    = (...kws: string[]) => kws.some(k => allStr.includes(k));

  const isAzure = has('azure','microsoft','cosmos','servicebus','blob','app service','.azurewebsites','entra');
  const isAWS   = has('aws','amazon','ec2','s3.','lambda','rds','elasticache','sqs','cloudfront','route53');
  const isGCP   = has('gcp','google cloud','cloud run','gke','bigquery','cloud sql','firebase');
  const cloud   = isAzure ? 'azure' : isAWS ? 'aws' : isGCP ? 'gcp' : 'generic';

  const langs     = Object.keys(ts.languages ?? {}).map((l: string) => l.toLowerCase());
  const fws       = ((ts.frameworks ?? []) as string[]).map((f: string) => f.toLowerCase());
  const allFW     = [...langs, ...fws].join(' ');

  const hasFrontend    = has('react','vue','angular','svelte','next','nuxt','html','css')
                      || ['react','vue','angular','next','svelte','nuxt'].some(f => allFW.includes(f));
  const hasBackend     = has('python','fastapi','flask','django','node','express','spring','rails','.net','java','go ','rust','laravel','gin ','fiber')
                      || ['fastapi','flask','django','express','spring','rails','dotnet'].some(f => allFW.includes(f));
  const hasDB          = has('postgres','postgresql','mysql','sqlite','mongodb','cosmos','redis','elasticsearch','dynamodb','mssql','oracle');
  const hasQueue       = has('rabbitmq','kafka','servicebus','sqs','pubsub','celery','bull','nats');
  const hasCache       = has('redis','memcached','elasticache');
  const hasDocker      = has('docker','dockerfile','compose');
  const hasKubernetes  = has('kubernetes','k8s','aks','gke','eks','helm','kubectl','ingress');
  const hasAuth        = has('jwt','oauth','msal','openid','auth0','keycloak','ldap','saml','passport','azure ad','entra');
  const hasCDN         = has('cdn','cloudfront','akamai','azure cdn','fastly','cloudflare');
  const hasLB          = has('load balancer','nginx','haproxy','traefik','ingress controller','api gateway','app gateway');
  const hasCICD        = has('github actions','azure devops','jenkins','gitlab ci','circleci','workflow.yml','pipeline');
  const hasMonitor     = has('prometheus','grafana','applicationinsights','datadog','cloudwatch','sentry','opentelemetry','jaeger');
  const hasMicro       = has('microservice','service mesh','istio','envoy')
                      || ((ts.architecture_details?.pattern ?? ts.architecture_pattern ?? '') as string).toLowerCase().includes('microservice');
  const hasWAF         = has('waf','web application firewall','ddos','frontdoor','cloudflare','shield');
  const hasVPN         = has('vpn','vnet','vpc','private endpoint','subnet','expressroute','direct connect');
  const hasStorage     = has('blob','s3','cloud storage','object storage','minio','azure storage','gcs','bucket','file upload','multer','presigned');
  const isServerless   = has('serverless','azure function','cloud function') && !hasKubernetes;
  const isContainerized = hasDocker || hasKubernetes;

  const feFramework = ['react','next','vue','nuxt','angular','svelte'].find(f => allFW.includes(f)) ?? 'frontend';
  const beFramework = ['fastapi','flask','django','express','spring','rails','laravel','gin'].find(f => allFW.includes(f)) ?? 'backend';
  const dbEngine    = allStr.includes('postgres') ? 'PostgreSQL'
                    : allStr.includes('mysql')    ? 'MySQL'
                    : allStr.includes('cosmos')   ? 'Cosmos DB'
                    : allStr.includes('mongo')    ? 'MongoDB'
                    : allStr.includes('sqlite')   ? 'SQLite'
                    : allStr.includes('dynamo')   ? 'DynamoDB'
                    : 'Database';
  const queueEngine = allStr.includes('kafka')       ? 'Kafka'
                    : allStr.includes('servicebus')  ? 'Service Bus'
                    : allStr.includes('rabbitmq')    ? 'RabbitMQ'
                    : allStr.includes('sqs')         ? 'SQS'
                    : 'Message Queue';

  const vulns   = (sec.vulnerabilities    ?? []) as any[];
  const secrets = (sec.hardcoded_secrets  ?? []) as any[];

  return {
    cloud, hasFrontend, hasBackend, hasDB, hasQueue, hasCache,
    hasDocker, hasKubernetes, hasAuth, hasCDN, hasLB, hasCICD, hasMonitor,
    hasMicro, hasWAF, hasVPN, hasStorage, isServerless, isContainerized,
    feFramework, beFramework, dbEngine, queueEngine,
    secRisks: {
      hasHardcodedSecrets: secrets.length > 0,
      hasCritical: vulns.some((v: any) => v.severity === 'critical'),
      hasHigh:     vulns.some((v: any) => v.severity === 'high'),
      count:       vulns.length,
      secretCount: secrets.length,
    },
    allStr,
  };
}

/** Returns true when at least one meaningful technology / component was detected. */
function hasAnythingDetected(d: DetectedContext): boolean {
  return (
    d.hasFrontend || d.hasBackend || d.hasDB || d.hasQueue || d.hasCache ||
    d.hasDocker || d.hasKubernetes || d.hasAuth || d.hasCDN || d.hasLB ||
    d.hasCICD || d.hasMonitor || d.hasMicro || d.hasWAF || d.hasVPN ||
    d.hasStorage || d.isServerless || d.isContainerized || d.secRisks.count > 0
  );
}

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
      ...opts,
    } as ArchNodeData,
  };
}

/** Returns a mkNode bound to a specific cloud context */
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
// VIEW 1 — Current Infrastructure
// ─────────────────────────────────────────────────────────

function buildInfraGraph(report: Report) {
  const d = detect(report);
  const N: Node[] = [];
  const E: Edge[] = [];
  const n = mkNodeFactory(d.cloud as CloudContext);

  // If nothing meaningful was detected, return empty graph
  if (!hasAnythingDetected(d)) return { nodes: N, edges: E };

  // Tier 0 — Internet (only show when there are network-facing components)
  const hasNetworkFacing = d.hasFrontend || d.hasBackend || d.hasLB || d.hasWAF || d.hasCDN || d.hasKubernetes || d.isServerless;
  if (hasNetworkFacing) {
    N.push(n('internet', 'Internet', 'internet', cell(2, 0)));
  }

  // Tier 1 — Edge: WAF + CDN
  if (d.hasWAF) {
    const label = d.cloud === 'azure' ? 'Front Door / WAF'
                : d.cloud === 'aws'   ? 'CloudFront + WAF'
                : 'WAF / DDoS Shield';
    N.push(n('waf', label, 'waf', cell(2, 1), { detail: 'DDoS · Bot · L7 filtering' }));
    E.push(mkEdge('e-inet-waf', 'internet', 'waf', { color: '#ef4444', label: 'filtered', animated: true }));
  }
  if (d.hasCDN) {
    const label = d.cloud === 'azure' ? 'Azure CDN' : d.cloud === 'aws' ? 'CloudFront' : d.cloud === 'gcp' ? 'Cloud CDN' : 'CDN';
    N.push(n('cdn', label, 'cdn', cell(0, 1), { detail: 'Static assets · Edge cache' }));
    E.push(mkEdge('e-inet-cdn', 'internet', 'cdn', { color: '#06b6d4', label: 'static' }));
  }

  const topSrc = d.hasWAF ? 'waf' : hasNetworkFacing ? 'internet' : '';

  // Tier 2 — Load Balancer
  if (d.hasLB && topSrc) {
    const label = d.cloud === 'azure' ? 'Azure App Gateway' : d.cloud === 'aws' ? 'ALB / NLB' : d.cloud === 'gcp' ? 'Cloud LB' : 'Load Balancer';
    N.push(n('lb', label, 'lb', cell(2, 2), { detail: 'SSL termination · Health checks' }));
    E.push(mkEdge('e-top-lb', topSrc, 'lb', { color: '#22c55e', label: 'HTTPS' }));
    if (d.hasCDN) E.push(mkEdge('e-cdn-lb', 'cdn', 'lb', { color: '#06b6d4', dashed: true }));
  }

  const computeSrc = d.hasLB ? 'lb' : topSrc || 'internet';

  // Tier 3 — Compute
  let mainCompute = '';
  if (d.hasKubernetes) {
    const label = d.cloud === 'azure' ? 'AKS Cluster' : d.cloud === 'aws' ? 'EKS Cluster' : d.cloud === 'gcp' ? 'GKE Cluster' : 'Kubernetes';
    const ik = d.cloud === 'azure' ? 'azure_aks' : d.cloud === 'gcp' ? 'gcp_gke' : 'kubernetes';
    N.push(n('k8s', label, 'kubernetes', cell(2, 3), { iconKey: ik as IconKey, detail: 'Container orchestration' }));
    E.push(mkEdge('e-src-k8s', computeSrc, 'k8s', { animated: true, color: '#326ce5', label: 'route' }));
    mainCompute = 'k8s';
  } else if (d.isServerless) {
    const label = d.cloud === 'azure' ? 'Azure Functions' : d.cloud === 'aws' ? 'AWS Lambda' : d.cloud === 'gcp' ? 'Cloud Run' : 'Functions';
    const ik    = d.cloud === 'azure' ? 'azure_func' : d.cloud === 'aws' ? 'aws_lambda' : d.cloud === 'gcp' ? 'gcp_run' : 'serverless';
    N.push(n('fn', label, 'serverless', cell(2, 3), { iconKey: ik as IconKey, detail: 'Event-driven compute' }));
    E.push(mkEdge('e-src-fn', computeSrc, 'fn', { animated: true, color: '#f59e0b', label: 'invoke' }));
    mainCompute = 'fn';
  } else {
    if (d.hasFrontend) {
      const label = d.cloud === 'azure' ? 'Static Web App' : d.cloud === 'aws' ? 'S3 + CF' : d.cloud === 'gcp' ? 'Firebase Hosting' : 'Frontend Hosting';
      const ik    = d.cloud === 'azure' ? 'azure_app' : 'frontend';
      N.push(n('fe_host', label, 'frontend', cell(1, 3), { iconKey: ik as IconKey, detail: 'SPA / SSR' }));
      E.push(mkEdge('e-src-fe', d.hasCDN ? 'cdn' : computeSrc, 'fe_host', { color: '#3b82f6', label: 'serve' }));
    }
    if (d.hasBackend) {
      const label = d.cloud === 'azure' ? 'App Service' : d.cloud === 'aws' ? 'EC2 / EB' : d.cloud === 'gcp' ? 'Compute Engine' : 'App Server';
      const ik    = d.cloud === 'azure' ? 'azure_app' : d.cloud === 'aws' ? 'aws_ec2' : 'vm';
      N.push(n('be_host', label, 'backend', cell(2, 3), { iconKey: ik as IconKey, detail: d.hasDocker ? 'Containerised' : 'VM / PaaS' }));
      E.push(mkEdge('e-src-be', computeSrc, 'be_host', { animated: true, color: '#8b5cf6', label: 'forward' }));
    }
    mainCompute = d.hasBackend ? 'be_host' : d.hasFrontend ? 'fe_host' : '';
  }

  // Tier 4 — Data layer
  if (d.hasDB && mainCompute) {
    const ik = d.cloud === 'aws' ? 'aws_rds' : d.cloud === 'gcp' ? 'gcp_sql' : 'database';
    N.push(n('db', d.dbEngine, 'database', cell(1, 4), { iconKey: ik as IconKey, detail: 'Encrypted · Backups' }));
    E.push(mkEdge('e-comp-db', mainCompute, 'db', { color: '#10b981', label: 'SQL / ORM' }));
  }
  if (d.hasCache && mainCompute) {
    const label = d.cloud === 'azure' ? 'Azure Cache (Redis)' : d.cloud === 'aws' ? 'ElastiCache' : 'Redis Cache';
    N.push(n('cache', label, 'cache', cell(2, 4), { detail: 'Sub-ms reads · Session' }));
    E.push(mkEdge('e-comp-cache', mainCompute, 'cache', { color: '#fb923c', label: 'cache' }));
  }
  if (d.hasQueue && mainCompute) {
    const ik = d.cloud === 'azure' ? 'azure_bus' : 'queue';
    N.push(n('queue', d.queueEngine, 'queue', cell(3, 4), { iconKey: ik as IconKey, detail: 'Async messaging' }));
    E.push(mkEdge('e-comp-queue', mainCompute, 'queue', { animated: true, color: '#eab308', label: 'publish' }));
  }
  if (d.hasStorage && mainCompute) {
    const label = d.cloud === 'azure' ? 'Blob Storage' : d.cloud === 'aws' ? 'S3 Bucket' : d.cloud === 'gcp' ? 'Cloud Storage' : 'Object Storage';
    const ik    = d.cloud === 'aws' ? 'aws_s3' : 'storage';
    N.push(n('storage', label, 'storage', cell(0, 4), { iconKey: ik as IconKey, detail: 'Files · Backups · Assets' }));
    E.push(mkEdge('e-comp-storage', mainCompute, 'storage', { color: '#0ea5e9', label: 'blob', dashed: true }));
  }

  // Supporting services
  if (d.hasCICD && mainCompute) {
    const label = d.allStr.includes('github') ? 'GitHub Actions' : d.allStr.includes('devops') ? 'Azure DevOps' : d.allStr.includes('jenkins') ? 'Jenkins' : 'CI/CD Pipeline';
    N.push(n('cicd', label, 'ci_cd', cell(0, 5), { detail: 'Build · Test · Deploy' }));
    E.push(mkEdge('e-cicd', 'cicd', mainCompute, { color: '#4ade80', label: 'deploy', dashed: true }));
  }
  if (d.hasMonitor && mainCompute) {
    const label = d.cloud === 'azure' ? 'Azure Monitor' : d.cloud === 'aws' ? 'CloudWatch' : d.cloud === 'gcp' ? 'Cloud Monitoring' : d.allStr.includes('datadog') ? 'Datadog' : d.allStr.includes('prometheus') ? 'Prometheus' : 'Monitoring';
    N.push(n('monitor', label, 'monitor', cell(4, 3), { detail: 'Logs · Metrics · Traces' }));
    E.push(mkEdge('e-mon', mainCompute, 'monitor', { color: '#60a5fa', label: 'telemetry', dashed: true, sourceHandle: 'right', targetHandle: 'left' }));
  }
  if (d.hasAuth && mainCompute) {
    const label = d.allStr.includes('entra') || d.allStr.includes('azure ad') ? 'Azure AD / Entra' : d.allStr.includes('auth0') ? 'Auth0' : d.allStr.includes('keycloak') ? 'Keycloak' : 'Identity Provider';
    const ik    = d.cloud === 'azure' ? 'azure_ad' : 'auth';
    N.push(n('auth', label, 'auth', cell(4, 4), { iconKey: ik as IconKey, detail: 'OAuth2 · JWT · SSO' }));
    E.push(mkEdge('e-auth', mainCompute, 'auth', { color: '#f43f5e', label: 'verify token', dashed: true, sourceHandle: 'right', targetHandle: 'left' }));
  }

  return { nodes: N, edges: E };
}

// ─────────────────────────────────────────────────────────
// VIEW 2 — Application Architecture
// ─────────────────────────────────────────────────────────

function buildAppGraph(report: Report) {
  const d = detect(report);
  const N: Node[] = [];
  const E: Edge[] = [];
  const n = mkNodeFactory(d.cloud as CloudContext);

  // If nothing meaningful was detected, return empty graph
  if (!hasAnythingDetected(d)) return { nodes: N, edges: E };

  // Client + Frontend
  N.push(n('user', 'User / Browser', 'user', cell(3, 0)));

  if (d.hasFrontend) {
    const label = d.feFramework.charAt(0).toUpperCase() + d.feFramework.slice(1) + ' App';
    N.push(n('fe', label, 'frontend', cell(3, 1), { detail: 'SPA / PWA · TypeScript' }));
    E.push(mkEdge('e-user-fe', 'user', 'fe', { animated: true, color: '#3b82f6', label: 'HTTPS' }));
  }

  // API Gateway — only show when there's actually a backend or microservices
  if (d.hasBackend || d.hasMicro || d.isServerless) {
    N.push(n('gw', 'API Gateway', 'gateway', cell(3, 2), { detail: 'Auth · Rate limit · Routing' }));
    E.push(mkEdge('e-fe-gw', d.hasFrontend ? 'fe' : 'user', 'gw', { animated: true, color: '#a855f7', label: 'REST / GraphQL' }));
  }

  // Auth Provider (side)
  if (d.hasAuth) {
    const label = d.allStr.includes('entra') || d.allStr.includes('azure ad') ? 'Azure AD / Entra'
                : d.allStr.includes('auth0') ? 'Auth0'
                : d.allStr.includes('keycloak') ? 'Keycloak'
                : 'Auth Provider';
    const ik = d.cloud === 'azure' ? 'azure_ad' : 'auth';
    const mechs = [
      d.allStr.includes('oauth')   ? 'OAuth2'   : null,
      d.allStr.includes('jwt')     ? 'JWT'       : null,
      d.allStr.includes('msal')    ? 'MSAL'      : null,
      d.allStr.includes('openid')  ? 'OIDC'      : null,
      d.allStr.includes('saml')    ? 'SAML 2.0'  : null,
    ].filter(Boolean).join(' · ');
    N.push(n('auth', label, 'auth', cell(6, 2), { iconKey: ik as IconKey, detail: mechs || 'OAuth2 · JWT' }));
    const hasGw = d.hasBackend || d.hasMicro || d.isServerless;
    if (hasGw) E.push(mkEdge('e-gw-auth', 'gw', 'auth', { color: '#f43f5e', label: 'validate', dashed: true }));
    if (d.hasFrontend) E.push(mkEdge('e-fe-auth', 'fe', 'auth', { color: '#fda4af', label: 'login', sourceHandle: 'right', targetHandle: 'left' }));
  }

  // Services
  const svcRow = 3;

  if (d.hasMicro) {
    const svcs = [
      { id: 'svc_auth',   label: 'Auth Service',      detail: 'Users · Permissions' },
      { id: 'svc_core',   label: 'Core API',           detail: 'Business logic' },
      { id: 'svc_worker', label: 'Worker Service',     detail: 'Background jobs' },
      { id: 'svc_notify', label: 'Notification Svc',   detail: 'Email · Push · SMS' },
    ];
    svcs.forEach((s, i) => {
      N.push(n(s.id, s.label, 'microservice', cell(i * 1.5, svcRow), { detail: s.detail }));
      E.push(mkEdge(`e-gw-${s.id}`, 'gw', s.id, { color: '#c084fc', label: 'HTTP/gRPC', animated: i < 2 }));
    });
    E.push(mkEdge('e-sa-sc', 'svc_auth',   'svc_core',   { color: '#e9d5ff', label: 'RPC',   dashed: true }));
    E.push(mkEdge('e-sc-sw', 'svc_core',   'svc_worker', { color: '#e9d5ff', label: 'event', animated: true, dashed: true }));

    const dr = svcRow + 1;
    if (d.hasDB)    { N.push(n('db',    d.dbEngine,    'database', cell(0, dr))); E.push(mkEdge('e-svc-db',    'svc_core',   'db',    { color: '#10b981', label: 'query' })); }
    if (d.hasCache) { N.push(n('cache', 'Cache Layer', 'cache',    cell(1.5, dr), { detail: 'Redis · Hot data' })); E.push(mkEdge('e-svc-cache', 'svc_core', 'cache', { color: '#fb923c', label: 'cache' })); }
    if (d.hasQueue) { N.push(n('queue', d.queueEngine, 'queue',    cell(3, dr))); E.push(mkEdge('e-sw-queue',  'svc_worker', 'queue', { animated: true, color: '#eab308', label: 'consume' })); }
    if (d.hasCICD)  { N.push(n('cicd',  'CI/CD',       'ci_cd',    cell(0, dr + 1))); E.push(mkEdge('e-cicd', 'cicd', 'svc_core', { color: '#4ade80', label: 'deploy', dashed: true })); }

  } else if (d.isServerless) {
    const ik1 = d.cloud === 'azure' ? 'azure_func' : d.cloud === 'aws' ? 'aws_lambda' : 'serverless';
    N.push(n('fn_api', 'API Handlers',    d.cloud === 'azure' ? 'azure_func' : 'serverless', cell(2, svcRow), { iconKey: ik1 as IconKey, detail: 'HTTP-triggered' }));
    N.push(n('fn_bg',  'Background Jobs', d.cloud === 'azure' ? 'azure_func' : 'serverless', cell(4, svcRow), { iconKey: ik1 as IconKey, detail: 'Timer / Queue triggered' }));
    E.push(mkEdge('e-gw-fn1', 'gw', 'fn_api', { animated: true, color: '#f59e0b', label: 'invoke' }));
    E.push(mkEdge('e-gw-fn2', 'gw', 'fn_bg',  { color: '#f59e0b', label: 'async', dashed: true }));
    const dr = svcRow + 1;
    if (d.hasDB)    { N.push(n('db',    d.dbEngine,    'database', cell(2, dr))); E.push(mkEdge('e-fn-db',    'fn_api', 'db',    { color: '#10b981', label: 'query' })); }
    if (d.hasCache) { N.push(n('cache', 'Cache',       'cache',    cell(3, dr))); E.push(mkEdge('e-fn-cache', 'fn_api', 'cache', { color: '#fb923c' })); }
    if (d.hasQueue) { N.push(n('queue', d.queueEngine, 'queue',    cell(4, dr))); E.push(mkEdge('e-fn-queue', 'fn_bg',  'queue', { animated: true, color: '#eab308', label: 'consume' })); }

  } else if (d.hasBackend) {
    // Layered monolith
    const beLabel = d.beFramework.charAt(0).toUpperCase() + d.beFramework.slice(1) + ' API';
    N.push(n('be', beLabel, 'backend', cell(3, svcRow), { detail: 'REST · Business logic' }));
    E.push(mkEdge('e-gw-be', 'gw', 'be', { animated: true, color: '#8b5cf6', label: 'REST' }));

    N.push(n('svc_layer',  'Service Layer',   'backend', cell(2, svcRow + 1), { detail: 'Validation · Logic' }));
    N.push(n('repo_layer', 'Repository / ORM','backend', cell(4, svcRow + 1), { detail: 'Data access · Queries' }));
    E.push(mkEdge('e-be-svc',  'be', 'svc_layer',  { color: '#c4b5fd' }));
    E.push(mkEdge('e-be-repo', 'be', 'repo_layer', { color: '#c4b5fd' }));

    const dr = svcRow + 2;
    if (d.hasDB)    { N.push(n('db',    d.dbEngine,    'database', cell(3, dr))); E.push(mkEdge('e-repo-db',   'repo_layer', 'db',    { color: '#10b981', label: 'SQL / ORM' })); }
    if (d.hasCache) { N.push(n('cache', 'Redis Cache', 'cache',    cell(1, dr), { detail: 'TTL cache' })); E.push(mkEdge('e-svc-cache', 'svc_layer', 'cache', { color: '#fb923c', label: 'cache-aside' })); }
    if (d.hasQueue) { N.push(n('queue', d.queueEngine, 'queue',    cell(5, dr), { detail: 'Async tasks' })); E.push(mkEdge('e-be-queue',  'be', 'queue', { animated: true, color: '#eab308', label: 'enqueue' })); }
    if (d.hasCICD)  { N.push(n('cicd',  'CI/CD',       'ci_cd',    cell(0, dr))); E.push(mkEdge('e-cicd-be', 'cicd', 'be', { color: '#4ade80', label: 'deploy', dashed: true })); }
  }

  if (d.hasMonitor) {
    const monSrc = d.hasMicro ? 'svc_core' : d.isServerless ? 'fn_api' : d.hasBackend ? 'be' : null;
    if (monSrc) {
      N.push(n('monitor', 'Observability', 'monitor', cell(6, svcRow), { detail: 'APM · Logs · Traces' }));
      E.push(mkEdge('e-mon', monSrc, 'monitor', { color: '#60a5fa', label: 'metrics', dashed: true, sourceHandle: 'right', targetHandle: 'left' }));
    }
  }

  return { nodes: N, edges: E };
}

// ─────────────────────────────────────────────────────────
// VIEW 3 — Network & Security Architecture
// ─────────────────────────────────────────────────────────

function buildSecurityGraph(report: Report) {
  const d = detect(report);
  const { secRisks } = d;
  const N: Node[] = [];
  const E: Edge[] = [];
  const n = mkNodeFactory(d.cloud as CloudContext);

  // If nothing meaningful was detected, return empty graph
  if (!hasAnythingDetected(d)) return { nodes: N, edges: E };

  // We need at least some network-facing or security components
  const hasNetworkFacing = d.hasFrontend || d.hasBackend || d.hasKubernetes || d.isServerless || d.isContainerized;

  // Public zone — only show when there are network-facing components
  if (hasNetworkFacing || d.hasWAF || d.hasCDN || d.hasAuth || d.hasVPN) {
    N.push(n('internet', 'Internet / Public', 'internet', cell(2, 0)));
  }

  // Edge
  if (d.hasWAF) {
    N.push(n('waf', 'WAF / DDoS Protection', 'waf', cell(2, 1), {
      detail: d.cloud === 'azure' ? 'Front Door + WAF Policy' : d.cloud === 'aws' ? 'AWS Shield + WAF' : 'L7 Firewall',
      risk: secRisks.hasCritical ? 'high' : 'none',
      tags: ['edge', 'security'],
    }));
    E.push(mkEdge('e-inet-waf', 'internet', 'waf', { color: '#ef4444', label: 'L7 filtered', animated: true }));
  }
  if (d.hasCDN) {
    N.push(n('cdn', 'CDN Edge', 'cdn', cell(1, 1), { detail: 'HTTPS · TLS 1.3 · HSTS' }));
    E.push(mkEdge('e-inet-cdn', 'internet', 'cdn', { color: '#06b6d4', label: 'HTTPS' }));
  }

  // VPC/VNet perimeter
  if (d.hasVPN) {
    const vpcLabel = d.cloud === 'azure' ? 'VNet + Subnets' : d.cloud === 'aws' ? 'VPC + Subnets' : 'Private Network';
    N.push(n('vpc', vpcLabel, 'vpc', cell(0, 2), { detail: 'Isolated private network' }));
    N.push(n('vpn_gw', d.cloud === 'azure' ? 'VPN / ExpressRoute' : d.cloud === 'aws' ? 'Direct Connect / VPN' : 'VPN Gateway', 'vpn', cell(1, 2), { detail: 'Encrypted tunnel' }));
    E.push(mkEdge('e-vpc-gw', 'vpc', 'vpn_gw', { color: '#8b5cf6' }));
    E.push(mkEdge('e-edge-vpc', d.hasWAF ? 'waf' : 'internet', 'vpc', { color: '#6b7280', label: 'private', dashed: true }));
  }

  // Identity Provider
  if (d.hasAuth) {
    const label = d.allStr.includes('entra') || d.allStr.includes('azure ad') ? 'Azure AD / Entra ID'
                : d.allStr.includes('auth0')     ? 'Auth0'
                : d.allStr.includes('keycloak')  ? 'Keycloak'
                : 'Identity Provider';
    const mechs = [
      d.allStr.includes('oauth')  ? 'OAuth2'   : null,
      d.allStr.includes('jwt')    ? 'JWT'       : null,
      d.allStr.includes('saml')   ? 'SAML 2.0' : null,
      d.allStr.includes('openid') ? 'OIDC'      : null,
      d.allStr.includes('msal')   ? 'MSAL'      : null,
    ].filter(Boolean).join(' · ');
    const ik = d.cloud === 'azure' ? 'azure_ad' : 'auth';
    N.push(n('idp', label, 'auth', cell(5, 1), { iconKey: ik as IconKey, detail: mechs || 'OAuth2 · JWT', tags: ['identity','security'] }));
    E.push(mkEdge('e-inet-idp', 'internet', 'idp', { animated: true, color: '#f43f5e', label: 'login flow' }));
  }

  // Application Zone — only if there's actual app compute
  const hasAppZone = hasNetworkFacing;
  if (hasAppZone) {
    const appSrc = d.hasVPN ? 'vpn_gw' : d.hasWAF ? 'waf' : 'internet';
    const appDetail = d.hasKubernetes ? (d.cloud === 'azure' ? 'AKS · Private Cluster' : 'Kubernetes Cluster')
                    : d.isServerless   ? 'Serverless Compute'
                    : d.isContainerized ? 'Docker / Container Apps'
                    : 'Application Servers';
    N.push(n('app_zone', 'Application Zone', 'container', cell(3, 2), { detail: appDetail }));
    E.push(mkEdge('e-src-app', appSrc, 'app_zone', { animated: true, color: '#6366f1', label: 'TLS 1.3 · mTLS' }));
    if (d.hasAuth) E.push(mkEdge('e-idp-app', 'idp', 'app_zone', { color: '#fda4af', label: 'token', targetHandle: 'right' }));

    // NSG / Firewall — only when VPN/WAF or explicit network infra detected
    if (d.hasVPN || d.hasWAF || d.hasLB) {
      N.push(n('nsg', 'Network Firewall / NSG', 'firewall', cell(0, 3), {
        detail: d.cloud === 'azure' ? 'NSG + Azure Firewall' : d.cloud === 'aws' ? 'Security Groups + NACL' : 'Firewall Rules',
        tags: ['network','security'],
      }));
      E.push(mkEdge('e-app-nsg', 'app_zone', 'nsg', { color: '#ef4444', label: 'egress rules', dashed: true }));
      if (d.hasVPN) E.push(mkEdge('e-vpc-nsg', 'vpc', 'nsg', { color: '#6b7280', dashed: true }));
    }
  }

  // Database
  if (d.hasDB && hasAppZone) {
    N.push(n('db', d.dbEngine, 'database', cell(2, 3), {
      detail: 'AES-256 at rest · Backups',
      risk: secRisks.hasCritical ? 'high' : 'none',
      tags: ['data','security'],
    }));
    E.push(mkEdge('e-app-db', 'app_zone', 'db', { color: '#10b981', label: 'TLS encrypted' }));
  }

  // Secrets / Key Vault — only if secrets are explicitly detected or auth is used
  if (d.hasAuth || secRisks.hasHardcodedSecrets) {
    const vaultLabel = d.cloud === 'azure' ? 'Azure Key Vault'
                     : d.cloud === 'aws'   ? 'AWS Secrets Manager'
                     : d.cloud === 'gcp'   ? 'Secret Manager'
                     : 'Secrets Manager';
    N.push(n('vault', vaultLabel, 'secret', cell(4, 3), {
      detail: secRisks.hasHardcodedSecrets
        ? `⚠️ ${secRisks.secretCount} secret(s) possibly in code`
        : 'Keys · Certs · Conn strings',
      risk:  secRisks.hasHardcodedSecrets ? 'critical' : 'none',
      badge: secRisks.hasHardcodedSecrets ? `${secRisks.secretCount} EXPOSED` : undefined,
      tags: ['secrets','security'],
    }));
    if (hasAppZone) E.push(mkEdge('e-app-vault', 'app_zone', 'vault', { color: '#dc2626', label: 'read secrets', animated: secRisks.hasHardcodedSecrets }));
  }

  // Encryption layer — only when TLS/encryption is actually relevant (has network infra)
  if (hasAppZone && (d.hasAuth || d.hasDB || d.hasVPN || d.hasWAF || d.hasCDN)) {
    N.push(n('enc', 'TLS / Encryption', 'encryption', cell(3, 4), { detail: 'TLS 1.3 · AES-256 · PKI' }));
    E.push(mkEdge('e-app-enc', 'app_zone', 'enc', { color: '#7c3aed', label: 'enforce', dashed: true }));
  }

  // Vulnerability callout
  if (secRisks.count > 0 && hasAppZone) {
    N.push(n('vuln', `${secRisks.count} Vulnerabilities`, 'firewall', cell(5, 3), {
      detail: secRisks.hasCritical ? '🚨 Critical — immediate action' : secRisks.hasHigh ? '⚠️ High-severity issues' : 'Moderate — review required',
      risk:  secRisks.hasCritical ? 'critical' : secRisks.hasHigh ? 'high' : 'medium',
      badge: secRisks.hasCritical ? '🔴 CRITICAL' : secRisks.hasHigh ? '🟠 HIGH' : '⚠️ MEDIUM',
      tags: ['vulnerability','security'],
    }));
    E.push(mkEdge('e-app-vuln', 'app_zone', 'vuln', { color: '#ef4444', label: 'exposed to', animated: true, sourceHandle: 'right' }));
  }

  // SIEM
  if (d.hasMonitor && hasAppZone) {
    const hasVault = d.hasAuth || secRisks.hasHardcodedSecrets;
    N.push(n('siem', 'SIEM / Security Monitoring', 'monitor', cell(5, 4), { detail: 'Audit logs · Alerts · Anomaly detection', tags: ['ops','security'] }));
    E.push(mkEdge('e-app-siem',  'app_zone', 'siem',  { color: '#60a5fa', label: 'audit logs',  dashed: true, sourceHandle: 'right' }));
    if (hasVault) E.push(mkEdge('e-vault-siem','vault', 'siem', { color: '#93c5fd', label: 'access logs', dashed: true }));
  }

  return { nodes: N, edges: E };
}

// ─────────────────────────────────────────────────────────
// Detection Summary Badge Bar
// ─────────────────────────────────────────────────────────

function DetectionSummary({ d }: { d: DetectedContext }) {
  const badges = [
    d.cloud !== 'generic'       && { label: { azure: 'Azure', aws: 'AWS', gcp: 'GCP', generic: '' }[d.cloud], color: 'bg-blue-100 text-blue-700 border-blue-200' },
    d.hasFrontend               && { label: d.feFramework.charAt(0).toUpperCase() + d.feFramework.slice(1), color: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
    d.hasBackend                && { label: d.beFramework.charAt(0).toUpperCase() + d.beFramework.slice(1), color: 'bg-purple-100 text-purple-700 border-purple-200' },
    d.hasKubernetes             && { label: 'Kubernetes',   color: 'bg-sky-100 text-sky-700 border-sky-200' },
    d.isServerless              && { label: 'Serverless',   color: 'bg-amber-100 text-amber-700 border-amber-200' },
    d.isContainerized && !d.hasKubernetes && { label: 'Docker', color: 'bg-indigo-100 text-indigo-700 border-indigo-200' },
    d.hasMicro                  && { label: 'Microservices',color: 'bg-violet-100 text-violet-700 border-violet-200' },
    d.hasDB                     && { label: d.dbEngine,     color: 'bg-green-100 text-green-700 border-green-200' },
    d.hasCache                  && { label: 'Redis Cache',  color: 'bg-orange-100 text-orange-700 border-orange-200' },
    d.hasQueue                  && { label: d.queueEngine,  color: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
    d.hasAuth                   && { label: 'Auth / IAM',   color: 'bg-rose-100 text-rose-700 border-rose-200' },
    d.hasStorage                && { label: 'Object Storage',color: 'bg-sky-100 text-sky-700 border-sky-200' },
    d.hasWAF                    && { label: 'WAF',          color: 'bg-red-100 text-red-700 border-red-200' },
    d.hasVPN                    && { label: 'VPN / VNet',   color: 'bg-neutral-100 text-neutral-700 border-neutral-200' },
    d.hasCDN                    && { label: 'CDN',          color: 'bg-cyan-100 text-cyan-700 border-cyan-200' },
    d.hasCICD                   && { label: 'CI/CD',        color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
    d.hasMonitor                && { label: 'Monitoring',   color: 'bg-sky-100 text-sky-700 border-sky-200' },
    d.secRisks.count > 0        && { label: `${d.secRisks.count} Vulns ${d.secRisks.hasCritical ? '🔴' : '🟡'}`, color: d.secRisks.hasCritical ? 'bg-red-100 text-red-700 border-red-300' : 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  ].filter(Boolean) as { label: string; color: string }[];

  if (!badges.length) return null;

  return (
    <div className="flex flex-wrap gap-1.5 items-center">
      <span className="text-[10px] font-medium text-neutral-400 dark:text-neutral-500 uppercase tracking-wider mr-1">Detected:</span>
      {badges.map(b => (
        <span key={b.label} className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${b.color}`}>
          {b.label}
        </span>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Layer Toggle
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
          className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 text-base leading-none transition-colors duration-150"
        >
          ×
        </button>
      </div>

      <div className="px-4 py-3 space-y-3">
        <div>
          <p className="text-[10px] text-neutral-400 dark:text-neutral-500 uppercase tracking-wider font-medium mb-0.5">Component Type</p>
          <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 capitalize">{sel.data.nodeType.replace(/_/g, ' ')}</p>
        </div>

        {sel.data.detail && (
          <div>
            <p className="text-[10px] text-neutral-400 dark:text-neutral-500 uppercase tracking-wider font-medium mb-0.5">Details</p>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">{sel.data.detail}</p>
          </div>
        )}

        {sel.data.tags && (sel.data.tags as string[]).length > 0 && (
          <div>
            <p className="text-[10px] text-neutral-400 dark:text-neutral-500 uppercase tracking-wider font-medium mb-1">Tags</p>
            <div className="flex flex-wrap gap-1">
              {(sel.data.tags as string[]).map(tag => (
                <span key={tag} className="text-[9px] px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-dark-tertiary text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-dark-border">{tag}</span>
              ))}
            </div>
          </div>
        )}

        {sel.data.risk && sel.data.risk !== 'none' && (
          <div className={`rounded-lg px-3 py-2 border ${
            sel.data.risk === 'critical' ? 'bg-red-50 border-red-200' :
            sel.data.risk === 'high'     ? 'bg-orange-50 border-orange-200' :
            sel.data.risk === 'medium'   ? 'bg-yellow-50 border-yellow-200' :
                                           'bg-green-50 border-green-200'
          }`}>
            <p className="text-[10px] text-neutral-400 dark:text-neutral-500 uppercase tracking-wider font-medium mb-0.5">Risk Level</p>
            <p className={`text-xs font-bold uppercase ${
              sel.data.risk === 'critical' ? 'text-red-700' :
              sel.data.risk === 'high'     ? 'text-orange-700' :
              sel.data.risk === 'medium'   ? 'text-yellow-700' :
                                             'text-green-700'
            }`}>{sel.data.risk}</p>
          </div>
        )}

        {sel.data.badge && (
          <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <p className="text-xs font-semibold text-red-700 leading-snug">{sel.data.badge}</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────
// Legend
// ─────────────────────────────────────────────────────────

function DiagramLegend({ view }: { view: 'infra' | 'app' | 'security' }) {
  const nodeItems = {
    infra:    [{ c: '#326ce5', l: 'Kubernetes / Container' }, { c: '#10b981', l: 'Database / Storage' }, { c: '#22c55e', l: 'Load Balancer' }, { c: '#f59e0b', l: 'Serverless' }, { c: '#60a5fa', l: 'Monitoring' }, { c: '#4ade80', l: 'CI/CD' }],
    app:      [{ c: '#3b82f6', l: 'Frontend' }, { c: '#8b5cf6', l: 'Backend / API' }, { c: '#c084fc', l: 'Microservice' }, { c: '#10b981', l: 'Database' }, { c: '#eab308', l: 'Queue / Async' }, { c: '#f43f5e', l: 'Auth' }],
    security: [{ c: '#ef4444', l: 'Firewall / Risk' }, { c: '#dc2626', l: 'Secrets / Vault' }, { c: '#f43f5e', l: 'Identity / Auth' }, { c: '#6366f1', l: 'App Zone' }, { c: '#7c3aed', l: 'Encryption' }, { c: '#60a5fa', l: 'SIEM' }],
  }[view];

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {nodeItems.map(i => (
          <div key={i.l} className="flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400">
            <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: i.c }} />
            {i.l}
          </div>
        ))}
      </div>
      <div className="w-px h-4 bg-neutral-200 dark:bg-dark-border hidden sm:block" />
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {[
          { style: 'solid',    label: 'Sync call',  cls: 'border-neutral-500' },
          { style: 'dashed',   label: 'Async / optional', cls: 'border-dashed border-neutral-400' },
          { style: 'animated', label: 'Active flow', cls: 'border-indigo-400' },
        ].map(e => (
          <div key={e.label} className="flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
            <div className={`w-6 border-t-2 flex-shrink-0 ${e.cls}`} />
            {e.label}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// Inner canvas — must be inside ReactFlowProvider to use useReactFlow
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

  // Apply layer visibility filtering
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

  // Sync visibility changes without full remount
  useEffect(() => { setNodes(visibleNodes); }, [visibleNodes, setNodes]);
  useEffect(() => { setEdges(visibleEdges); }, [visibleEdges, setEdges]);

  const onNodeClick = useCallback((_: React.MouseEvent, n: Node) => {
    setSelNode({ id: n.id, data: n.data as ArchNodeData });
  }, []);

  const onConnect = useCallback((_c: Connection) => {}, []);

  const handleFitView = useCallback(() => {
    fitView({ padding: 0.22, maxZoom: 1.25, duration: 400 });
  }, [fitView]);

  // Empty state
  if (activeNodeCount === 0) {
    const isFromHiddenLayers = rawNodes.length > 0;
    return (
      <div
        className="rounded-xl border border-neutral-200 dark:border-dark-border bg-surface-secondary dark:bg-dark-tertiary flex flex-col items-center justify-center gap-3"
        style={{ height: fullscreen ? '100%' : 550 }}
      >
        <span className="text-4xl">{isFromHiddenLayers ? '🔍' : '📭'}</span>
        <p className="text-sm font-semibold text-neutral-500 dark:text-neutral-400">
          {isFromHiddenLayers ? 'All layers hidden' : 'No components detected for this view'}
        </p>
        <p className="text-xs text-neutral-400 dark:text-neutral-500">
          {isFromHiddenLayers
            ? 'Re-enable a layer to see the diagram'
            : 'The uploaded codebase did not contain recognisable components for this diagram view'}
        </p>
      </div>
    );
  }

  return (
    <div
      className="relative rounded-xl overflow-hidden border border-neutral-200 dark:border-dark-border bg-surface-secondary dark:bg-dark-tertiary"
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
        <Controls showInteractive={false} className="!border-neutral-200 dark:!border-dark-border !shadow-sm !rounded-lg overflow-hidden" />
        <MiniMap
          nodeColor={(n) => NODE_COLORS[(n.data as ArchNodeData)?.nodeType ?? '']?.border ?? '#94a3b8'}
          maskColor="rgba(248,250,252,0.72)"
          className="!border-neutral-200 dark:!border-dark-border !shadow-sm !rounded-lg overflow-hidden"
          pannable
          zoomable
        />

        {/* Top-left: hint */}
        <Panel position="top-left">
          <div className="bg-white/95 dark:bg-dark-card/95 backdrop-blur-sm border border-neutral-200 dark:border-dark-border rounded-lg px-2.5 py-1.5 text-[10px] text-neutral-500 dark:text-neutral-400 shadow-xs flex items-center gap-1.5">
            <span>🖱️</span>
            <span>Drag · Scroll to zoom · Click node</span>
          </div>
        </Panel>

        {/* Top-right: node/edge counts + action buttons */}
        <Panel position="top-right">
          <div className="flex items-center gap-2">
            {/* Stats pill */}
            <div className="bg-white/95 dark:bg-dark-card/95 backdrop-blur-sm border border-neutral-200 dark:border-dark-border rounded-lg px-2.5 py-1.5 shadow-xs flex items-center gap-3 text-[10px] text-neutral-500 dark:text-neutral-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-indigo-400 inline-block" />
                <strong className="text-neutral-700 dark:text-neutral-300">{activeNodeCount}</strong> nodes
              </span>
              <span className="w-px h-3 bg-neutral-200 dark:bg-dark-border" />
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-neutral-300 dark:bg-neutral-600 inline-block" />
                <strong className="text-neutral-700 dark:text-neutral-300">{activeEdgeCount}</strong> edges
              </span>
            </div>

            {/* Fit-view reset */}
            <button
              onClick={handleFitView}
              title="Reset view"
              className="bg-white/95 dark:bg-dark-card/95 backdrop-blur-sm border border-neutral-200 dark:border-dark-border rounded-lg px-2 py-1.5 shadow-xs text-[10px] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:border-neutral-300 dark:hover:border-neutral-600 transition-colors duration-150 flex items-center gap-1.5 font-medium"
            >
              <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              Fit
            </button>

            {/* Fullscreen toggle */}
            <button
              onClick={onToggleFullscreen}
              title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="bg-white/95 dark:bg-dark-card/95 backdrop-blur-sm border border-neutral-200 dark:border-dark-border rounded-lg px-2 py-1.5 shadow-xs text-[10px] text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200 hover:border-neutral-300 dark:hover:border-neutral-600 transition-colors duration-150 flex items-center gap-1.5 font-medium"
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
// Diagram Canvas  — wraps inner in ReactFlowProvider
// ─────────────────────────────────────────────────────────

function DiagramCanvas({
  report,
  view,
  hiddenLayers,
}: {
  report:       Report;
  view:         'infra' | 'app' | 'security';
  hiddenLayers: Set<LayerKey>;
}) {
  const [fullscreen, setFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const builders = useMemo(() => ({
    infra:    buildInfraGraph,
    app:      buildAppGraph,
    security: buildSecurityGraph,
  }), []);

  const { nodes: rawNodes, edges: rawEdges } = useMemo(
    () => builders[view](report),
    [builders, view, report],
  );

  // Lock body scroll when fullscreen
  useEffect(() => {
    if (fullscreen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [fullscreen]);

  // Escape key exits fullscreen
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
              {VIEW_TABS.find(t => t.id === view)?.icon}{' '}
              {VIEW_TABS.find(t => t.id === view)?.label}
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
          <div ref={containerRef} className="flex-1 rounded-2xl overflow-hidden">
            {inner}
          </div>
        </motion.div>
      </AnimatePresence>
    );
  }

  return <div ref={containerRef}>{inner}</div>;
}

// ─────────────────────────────────────────────────────────
// View tab definitions
// ─────────────────────────────────────────────────────────

const VIEW_TABS = [
  {
    id:    'infra'    as const,
    icon:  '🏗️',
    label: 'Current Infrastructure',
    desc:  'Hosting environment, compute layer (VMs / Containers / K8s / Serverless), databases, object storage, message queues, CI/CD, and monitoring services — inferred from your codebase and dependencies.',
  },
  {
    id:    'app'      as const,
    icon:  '🧩',
    label: 'Application Architecture',
    desc:  'Frontend, backend, API gateway, microservices / monolith layers, internal communication patterns, data access, caching, queues, auth, and external integrations.',
  },
  {
    id:    'security' as const,
    icon:  '🔒',
    label: 'Network & Security',
    desc:  'VPC/VNet perimeter, WAF, NSG / firewall rules, identity providers (OAuth2 / JWT / MSAL / OIDC), secrets management, encryption layers, and detected security risks and vulnerabilities.',
  },
];

type ViewId = typeof VIEW_TABS[number]['id'];

// ─────────────────────────────────────────────────────────
// ArchitectureDiagram — main export
// ─────────────────────────────────────────────────────────

export default function ArchitectureDiagram({ report }: { report: Report }) {
  const [view, setView]               = useState<ViewId>('infra');
  const [hiddenLayers, setHiddenLayers] = useState<Set<LayerKey>>(new Set());

  const d       = useMemo(() => detect(report), [report]);
  const current = VIEW_TABS.find(t => t.id === view)!;

  const cloudBadge = { azure: '☁️ Azure', aws: '🟧 AWS', gcp: '🔵 GCP', generic: '☁️ Cloud' }[d.cloud];

  // If nothing was detected at all, show empty state
  const nothingDetected = useMemo(() => !hasAnythingDetected(d), [d]);

  if (nothingDetected) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100 flex flex-wrap items-center gap-2">
            🏛️ Architecture Diagrams
          </h2>
          <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
            Interactive, auto-generated diagrams inferred from your uploaded codebase and analysis results.
          </p>
        </div>
        <div className="card flex flex-col items-center justify-center gap-4 py-16">
          <span className="text-5xl">📭</span>
          <p className="text-base font-semibold text-neutral-600 dark:text-neutral-300">No Architecture Components Detected</p>
          <p className="text-sm text-neutral-400 dark:text-neutral-500 max-w-md text-center leading-relaxed">
            The uploaded codebase did not contain recognisable infrastructure, application frameworks,
            databases, CI/CD pipelines, or security configurations. Upload a project with source code
            and configuration files to generate architecture diagrams.
          </p>
        </div>
      </div>
    );
  }

  // Pre-compute node counts per view for tab badges
  const viewNodeCounts = useMemo(() => ({
    infra:    buildInfraGraph(report).nodes.length,
    app:      buildAppGraph(report).nodes.length,
    security: buildSecurityGraph(report).nodes.length,
  }), [report]);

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
        <h2 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100 flex flex-wrap items-center gap-2">
          🏛️ Architecture Diagrams
          <span className="badge badge-info">
            {cloudBadge} · Auto-generated
          </span>
          {d.hasMicro      && <span className="badge" style={{ background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ede9fe' }}>Microservices</span>}
          {d.isServerless  && <span className="badge badge-warning">Serverless</span>}
          {d.hasKubernetes && <span className="badge" style={{ background: '#f0f9ff', color: '#0369a1', border: '1px solid #e0f2fe' }}>Kubernetes</span>}
        </h2>
        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
          Interactive, auto-generated diagrams inferred from your uploaded codebase and analysis results.
          Click any node to see details.
        </p>
      </div>

      {/* Detection summary */}
      <div className="card px-4 py-3">
        <DetectionSummary d={d} />
      </div>

      {/* View tabs */}
      <div className="flex flex-wrap gap-2">
        {VIEW_TABS.map(tab => (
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

      {/* Architecture quick-stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Components',
            value: viewNodeCounts[view],
            icon: '🔷',
            color: 'text-indigo-600',
            bg: 'bg-indigo-50 border-indigo-100',
          },
          {
            label: 'Compute',
            value: [d.hasKubernetes && 'K8s', d.isServerless && 'Serverless', d.isContainerized && !d.hasKubernetes && 'Docker', !d.isContainerized && !d.isServerless && 'VM/PaaS'].filter(Boolean).join(' · ') || '—',
            icon: '⚙️',
            color: 'text-purple-600',
            bg: 'bg-purple-50 border-purple-100',
          },
          {
            label: 'Data Layer',
            value: [d.hasDB && d.dbEngine, d.hasCache && 'Cache', d.hasQueue && d.queueEngine].filter(Boolean).join(' · ') || '—',
            icon: '🗄️',
            color: 'text-green-600',
            bg: 'bg-green-50 border-green-100',
          },
          {
            label: view === 'security' ? 'Risk Score' : 'Vulnerabilities',
            value: view === 'security'
              ? (d.secRisks.hasCritical ? '🔴 Critical' : d.secRisks.hasHigh ? '🟠 High' : d.secRisks.count > 0 ? '🟡 Medium' : '🟢 Clean')
              : (d.secRisks.count > 0 ? `${d.secRisks.count} found` : 'None'),
            icon: '🛡️',
            color: d.secRisks.hasCritical ? 'text-red-600' : d.secRisks.hasHigh ? 'text-orange-600' : 'text-emerald-600',
            bg: d.secRisks.hasCritical ? 'bg-red-50 border-red-100' : d.secRisks.hasHigh ? 'bg-orange-50 border-orange-100' : 'bg-emerald-50 border-emerald-100',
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

      {/* Layer toggles */}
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
            className="text-[11px] text-primary-600 hover:text-primary-800 font-semibold underline ml-1"
          >
            Show all
          </button>
        )}
      </div>

      {/* Diagram — key forces ReactFlow remount on view switch */}
      <AnimatePresence mode="wait">
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{   opacity: 0, y: -10 }}
          transition={{ duration: 0.22 }}
        >
          <DiagramCanvas report={report} view={view} hiddenLayers={hiddenLayers} />
        </motion.div>
      </AnimatePresence>

      {/* Legend */}
      <div className="card px-4 py-3">
        <p className="text-[10px] text-neutral-400 dark:text-neutral-500 uppercase tracking-wider font-medium mb-2">Legend</p>
        <DiagramLegend view={view} />
      </div>

      {/* Security risk callout */}
      {view === 'security' && d.secRisks.count > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-xl border p-4 ${d.secRisks.hasCritical ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50' : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50'}`}
        >
          <p className={`text-sm font-bold mb-2 ${d.secRisks.hasCritical ? 'text-red-700' : 'text-amber-700'}`}>
            {d.secRisks.hasCritical ? '🚨 Critical security vulnerabilities detected' : '⚠️ Security issues require attention'}
          </p>
          <ul className="space-y-1 text-xs text-neutral-600 dark:text-neutral-400">
            <li className="flex gap-2"><span className={d.secRisks.hasCritical ? 'text-red-500' : 'text-amber-500'}>•</span><span><strong>{d.secRisks.count}</strong> vulnerabilities identified — see highlighted nodes on diagram</span></li>
            {d.secRisks.hasHardcodedSecrets && (
              <li className="flex gap-2"><span className="text-red-500">•</span><span><strong>{d.secRisks.secretCount} hardcoded secret(s)</strong> detected — rotate immediately, use Secrets Manager</span></li>
            )}
            {d.secRisks.hasCritical && (
              <li className="flex gap-2"><span className="text-red-500">•</span><span>Critical nodes shown with <strong>red pulsing outline</strong> on the diagram</span></li>
            )}
          </ul>
        </motion.div>
      )}
    </div>
  );
}
