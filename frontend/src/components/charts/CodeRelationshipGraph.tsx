/**
 * Interactive Code Relationship Visualization — Canvas 2D force-directed graph.
 * Zero external 3D dependencies. Renders files, modules, services as glowing nodes
 * with relationship edges, supporting zoom / pan / click / filter.
 */
import { useRef, useMemo, useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { Report } from '@/types';

// ─── Data types ──────────────────────────────────────────

interface GraphNode {
  id: string;
  label: string;
  group: 'frontend' | 'backend' | 'database' | 'config' | 'security' | 'test' | 'other';
  risk: 'critical' | 'high' | 'medium' | 'low' | 'none';
  complexity: number; // 0-1
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface GraphEdge {
  source: string;
  target: string;
  type: 'import' | 'dependency' | 'api' | 'config';
}

interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// ─── Colors ──────────────────────────────────────────────

const GROUP_COLORS: Record<string, string> = {
  frontend: '#3b82f6',
  backend: '#8b5cf6',
  database: '#06b6d4',
  config: '#64748b',
  security: '#ef4444',
  test: '#10b981',
  other: '#f59e0b',
};

const RISK_GLOW: Record<string, string> = {
  critical: '#ef4444',
  high: '#f97316',
  medium: '#f59e0b',
  low: '#10b981',
  none: 'transparent',
};

// ─── Build graph from report data ────────────────────────

function buildGraphData(report: Report): GraphData {
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const nodeMap = new Map<string, GraphNode>();

  const classify = (name: string): GraphNode['group'] => {
    const n = name.toLowerCase();
    if (n.includes('test') || n.includes('spec') || n.includes('__test')) return 'test';
    if (n.includes('frontend') || n.includes('components') || n.includes('pages') || n.includes('.tsx') || n.includes('.jsx') || n.includes('views') || n.includes('src/')) return 'frontend';
    if (n.includes('backend') || n.includes('api') || n.includes('server') || n.includes('routes') || n.includes('controllers') || n.includes('services')) return 'backend';
    if (n.includes('db') || n.includes('database') || n.includes('models') || n.includes('migration') || n.includes('schema')) return 'database';
    if (n.includes('config') || n.includes('env') || n.includes('docker') || n.includes('deploy') || n.includes('ci') || n.includes('.yml') || n.includes('.yaml')) return 'config';
    if (n.includes('security') || n.includes('auth') || n.includes('crypt')) return 'security';
    return 'other';
  };

  const vulnTypes = new Set<string>();
  const secretFiles = new Set<string>();
  (report.security_findings?.vulnerabilities ?? []).forEach((v) => {
    if (v.type) vulnTypes.add(v.type.toLowerCase());
  });
  (report.security_findings?.hardcoded_secrets ?? []).forEach((s) => {
    if (s.file) secretFiles.add(s.file.toLowerCase());
  });

  const getRisk = (name: string): GraphNode['risk'] => {
    const n = name.toLowerCase();
    if (secretFiles.has(n)) return 'critical';
    for (const vt of vulnTypes) { if (n.includes(vt)) return 'high'; }
    return 'none';
  };

  const addFromFolder = (obj: any, prefix: string = '') => {
    if (typeof obj === 'string') {
      const fullPath = prefix ? `${prefix}/${obj}` : obj;
      if (!nodeMap.has(fullPath)) {
        const node: GraphNode = {
          id: fullPath,
          label: obj,
          group: classify(fullPath),
          risk: getRisk(fullPath),
          complexity: 0.3 + Math.random() * 0.4,
          x: (Math.random() - 0.5) * 600,
          y: (Math.random() - 0.5) * 600,
          vx: 0,
          vy: 0,
        };
        nodeMap.set(fullPath, node);
        nodes.push(node);
      }
    } else if (Array.isArray(obj)) {
      obj.forEach((item) => addFromFolder(item, prefix));
    } else if (typeof obj === 'object' && obj !== null) {
      const dirPath = prefix;
      Object.entries(obj).forEach(([key, value]) => {
        const childPath = prefix ? `${prefix}/${key}` : key;
        if (!nodeMap.has(childPath)) {
          const node: GraphNode = {
            id: childPath,
            label: key,
            group: classify(childPath),
            risk: getRisk(childPath),
            complexity: 0.5 + Math.random() * 0.3,
            x: (Math.random() - 0.5) * 600,
            y: (Math.random() - 0.5) * 600,
            vx: 0,
            vy: 0,
          };
          nodeMap.set(childPath, node);
          nodes.push(node);
        }
        if (dirPath && nodeMap.has(dirPath)) {
          edges.push({ source: dirPath, target: childPath, type: 'import' });
        }
        addFromFolder(value, childPath);
      });
    }
  };

  if (report.folder_structure) {
    addFromFolder(report.folder_structure);
  }

  if (nodes.length === 0) {
    const ts = report.tech_stack as Record<string, any> | null;
    if (ts) {
      const stack = (ts.tech_stack || {}) as Record<string, any>;
      Object.entries(stack).forEach(([category, techs]) => {
        const catNode: GraphNode = {
          id: category,
          label: category.replace(/_/g, ' '),
          group: classify(category),
          risk: 'none',
          complexity: 0.7,
          x: (Math.random() - 0.5) * 400,
          y: (Math.random() - 0.5) * 400,
          vx: 0,
          vy: 0,
        };
        nodeMap.set(category, catNode);
        nodes.push(catNode);

        const arr = Array.isArray(techs) ? techs : [String(techs)];
        arr.forEach((t: any) => {
          const name = String(t);
          const id = `${category}/${name}`;
          const node: GraphNode = {
            id,
            label: name,
            group: classify(name),
            risk: 'none',
            complexity: 0.3 + Math.random() * 0.3,
            x: catNode.x + (Math.random() - 0.5) * 120,
            y: catNode.y + (Math.random() - 0.5) * 120,
            vx: 0,
            vy: 0,
          };
          nodeMap.set(id, node);
          nodes.push(node);
          edges.push({ source: category, target: id, type: 'dependency' });
        });
      });
    }
  }

  // Limit nodes
  if (nodes.length > 150) {
    nodes.length = 150;
    const validIds = new Set(nodes.map((n) => n.id));
    const filtered = edges.filter((e) => validIds.has(e.source) && validIds.has(e.target));
    edges.length = 0;
    edges.push(...filtered);
  }

  return { nodes, edges };
}

// ─── Hex to RGB helper ───────────────────────────────────

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}

// ─── Canvas Force-Directed Graph ─────────────────────────

function useForceGraph(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  graphData: GraphData,
  filterGroup: string | null,
  hoveredNodeId: string | null,
  selectedNodeId: string | null,
) {
  const nodesRef = useRef<GraphNode[]>([]);
  const animRef = useRef<number>(0);
  const transformRef = useRef({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef<{ nodeIdx: number; offsetX: number; offsetY: number } | null>(null);
  const panRef = useRef<{ startX: number; startY: number; startTx: number; startTy: number } | null>(null);
  const hoveredRef = useRef<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  const onNodeClickRef = useRef<((id: string | null) => void) | null>(null);
  const onNodeHoverRef = useRef<((id: string | null) => void) | null>(null);

  // Keep refs in sync
  hoveredRef.current = hoveredNodeId;
  selectedRef.current = selectedNodeId;

  // Init nodes
  useEffect(() => {
    nodesRef.current = graphData.nodes.map((n) => ({ ...n }));
  }, [graphData]);

  // Canvas draw + physics loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const edges = graphData.edges;
    let running = true;

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const nodeIdx = () => new Map(nodesRef.current.map((n, i) => [n.id, i]));

    // Physics step
    const simulate = () => {
      const nodes = nodesRef.current;
      if (nodes.length === 0) return;
      const damping = 0.88;
      const repulsion = 2000;
      const attraction = 0.0003;
      const centerPull = 0.0001;

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x;
          const dy = nodes[i].y - nodes[j].y;
          const distSq = dx * dx + dy * dy + 1;
          const dist = Math.sqrt(distSq);
          const force = repulsion / distSq;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          nodes[i].vx += fx;
          nodes[i].vy += fy;
          nodes[j].vx -= fx;
          nodes[j].vy -= fy;
        }
      }

      const idxMap = nodeIdx();
      for (const edge of edges) {
        const si = idxMap.get(edge.source);
        const ti = idxMap.get(edge.target);
        if (si === undefined || ti === undefined) continue;
        const s = nodes[si];
        const t = nodes[ti];
        const dx = t.x - s.x;
        const dy = t.y - s.y;
        s.vx += dx * attraction;
        s.vy += dy * attraction;
        t.vx -= dx * attraction;
        t.vy -= dy * attraction;
      }

      for (const n of nodes) {
        if (dragRef.current && nodesRef.current[dragRef.current.nodeIdx]?.id === n.id) continue;
        n.vx -= n.x * centerPull;
        n.vy -= n.y * centerPull;
        n.vx *= damping;
        n.vy *= damping;
        n.x += n.vx;
        n.y += n.vy;
      }
    };

    // Draw
    const draw = () => {
      const nodes = nodesRef.current;
      const w = canvas.width / (window.devicePixelRatio || 1);
      const h = canvas.height / (window.devicePixelRatio || 1);
      const t = transformRef.current;

      ctx.clearRect(0, 0, w, h);

      // Background
      const bg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(0.5, '#0f1629');
      bg.addColorStop(1, '#020617');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle grid pattern
      ctx.save();
      ctx.translate(w / 2 + t.x, h / 2 + t.y);
      ctx.scale(t.scale, t.scale);

      const gridSize = 80;
      const gridRange = 1200;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
      ctx.lineWidth = 0.5;
      for (let gx = -gridRange; gx <= gridRange; gx += gridSize) {
        ctx.beginPath();
        ctx.moveTo(gx, -gridRange);
        ctx.lineTo(gx, gridRange);
        ctx.stroke();
      }
      for (let gy = -gridRange; gy <= gridRange; gy += gridSize) {
        ctx.beginPath();
        ctx.moveTo(-gridRange, gy);
        ctx.lineTo(gridRange, gy);
        ctx.stroke();
      }

      const idxMap = nodeIdx();

      // Draw edges
      for (const edge of edges) {
        const si = idxMap.get(edge.source);
        const ti = idxMap.get(edge.target);
        if (si === undefined || ti === undefined) continue;
        const s = nodes[si];
        const tNode = nodes[ti];
        const isFilteredOut = filterGroup && s.group !== filterGroup && tNode.group !== filterGroup;
        const isHighlighted =
          hoveredRef.current &&
          (edge.source === hoveredRef.current || edge.target === hoveredRef.current);
        const isSelectedEdge =
          selectedRef.current &&
          (edge.source === selectedRef.current || edge.target === selectedRef.current);

        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(tNode.x, tNode.y);
        ctx.strokeStyle = isFilteredOut
          ? 'rgba(100, 116, 139, 0.02)'
          : isHighlighted || isSelectedEdge
            ? 'rgba(139, 92, 246, 0.5)'
            : 'rgba(100, 116, 139, 0.08)';
        ctx.lineWidth = isHighlighted || isSelectedEdge ? 1.5 : 0.5;
        ctx.stroke();
      }

      // Draw nodes
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const color = GROUP_COLORS[n.group] || '#64748b';
        const [r, g, b] = hexToRgb(color);
        const isFiltered = filterGroup !== null && n.group !== filterGroup;
        const isHovered = hoveredRef.current === n.id;
        const isSelected = selectedRef.current === n.id;
        const baseRadius = 4 + n.complexity * 10;
        const radius = isSelected ? baseRadius * 1.4 : isHovered ? baseRadius * 1.2 : baseRadius;
        const alpha = isFiltered ? 0.06 : 1;

        // Outer glow for risky or hovered nodes
        if (!isFiltered && (n.risk !== 'none' || isHovered || isSelected)) {
          const glowColor = n.risk !== 'none' ? RISK_GLOW[n.risk] : color;
          const [gr, gg, gb] = hexToRgb(glowColor);
          const glowRadius = radius * (isSelected ? 4 : isHovered ? 3.5 : 3);
          const glow = ctx.createRadialGradient(n.x, n.y, radius * 0.5, n.x, n.y, glowRadius);
          glow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${isSelected ? 0.35 : isHovered ? 0.25 : 0.15})`);
          glow.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
          ctx.beginPath();
          ctx.arc(n.x, n.y, glowRadius, 0, Math.PI * 2);
          ctx.fillStyle = glow;
          ctx.fill();
        }

        // Node circle
        const grad = ctx.createRadialGradient(
          n.x - radius * 0.3, n.y - radius * 0.3, 0,
          n.x, n.y, radius
        );
        grad.addColorStop(0, `rgba(${Math.min(r + 60, 255)}, ${Math.min(g + 60, 255)}, ${Math.min(b + 60, 255)}, ${alpha})`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, ${alpha})`);
        ctx.beginPath();
        ctx.arc(n.x, n.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        // Border
        if (!isFiltered) {
          ctx.strokeStyle = `rgba(${Math.min(r + 40, 255)}, ${Math.min(g + 40, 255)}, ${Math.min(b + 40, 255)}, ${isSelected ? 0.9 : 0.4})`;
          ctx.lineWidth = isSelected ? 2 : 1;
          ctx.stroke();
        }

        // Label
        if (!isFiltered && (t.scale > 0.6 || isHovered || isSelected)) {
          ctx.fillStyle = isSelected
            ? 'rgba(255,255,255,0.95)'
            : isHovered
              ? 'rgba(255,255,255,0.85)'
              : `rgba(203, 213, 225, ${t.scale > 1.2 ? 0.8 : 0.5})`;
          ctx.font = `${isSelected ? 'bold ' : ''}${Math.max(8, 10 / t.scale)}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(
            n.label.length > 18 ? n.label.slice(0, 16) + '…' : n.label,
            n.x,
            n.y + radius + 4
          );
        }
      }

      ctx.restore();
    };

    const loop = () => {
      if (!running) return;
      simulate();
      draw();
      animRef.current = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      running = false;
      cancelAnimationFrame(animRef.current);
      window.removeEventListener('resize', resize);
    };
  }, [canvasRef, graphData, filterGroup]);

  return { nodesRef, transformRef, dragRef, panRef, onNodeClickRef, onNodeHoverRef };
}

// ─── Main Component ──────────────────────────────────────

export default function CodeRelationshipGraph({ report }: { report: Report }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [filterGroup, setFilterGroup] = useState<string | null>(null);

  const graphData = useMemo(() => buildGraphData(report), [report]);

  const groups = useMemo(() => {
    const set = new Set(graphData.nodes.map((n) => n.group));
    return Array.from(set).sort();
  }, [graphData]);

  const stats = useMemo(() => ({
    nodes: graphData.nodes.length,
    edges: graphData.edges.length,
    riskNodes: graphData.nodes.filter((n) => n.risk !== 'none').length,
  }), [graphData]);

  const {
    nodesRef,
    transformRef,
    dragRef,
    panRef,
  } = useForceGraph(
    canvasRef,
    graphData,
    filterGroup,
    hoveredNode?.id ?? null,
    selectedNode?.id ?? null,
  );

  // ─── Mouse interactions ─────────────────────────────────

  const screenToWorld = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const t = transformRef.current;
    const cx = rect.width / 2 + t.x;
    const cy = rect.height / 2 + t.y;
    const wx = (sx - cx) / t.scale;
    const wy = (sy - cy) / t.scale;
    return { wx, wy };
  }, []);

  const findNodeAt = useCallback((wx: number, wy: number) => {
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const r = 4 + n.complexity * 10;
      const dx = wx - n.x;
      const dy = wy - n.y;
      if (dx * dx + dy * dy <= (r + 4) * (r + 4)) return { node: n, idx: i };
    }
    return null;
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    if (hit) {
      dragRef.current = { nodeIdx: hit.idx, offsetX: wx - hit.node.x, offsetY: wy - hit.node.y };
    } else {
      panRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        startTx: transformRef.current.x,
        startTy: transformRef.current.y,
      };
    }
  }, [screenToWorld, findNodeAt]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (dragRef.current) {
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      const node = nodesRef.current[dragRef.current.nodeIdx];
      if (node) {
        node.x = wx - dragRef.current.offsetX;
        node.y = wy - dragRef.current.offsetY;
        node.vx = 0;
        node.vy = 0;
      }
      return;
    }
    if (panRef.current) {
      transformRef.current.x = panRef.current.startTx + (e.clientX - panRef.current.startX);
      transformRef.current.y = panRef.current.startTy + (e.clientY - panRef.current.startY);
      return;
    }
    // Hover detection
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    if (hit) {
      setHoveredNode(hit.node);
      if (canvasRef.current) canvasRef.current.style.cursor = 'pointer';
    } else {
      setHoveredNode(null);
      if (canvasRef.current) canvasRef.current.style.cursor = 'grab';
    }
  }, [screenToWorld, findNodeAt]);

  const handleMouseUp = useCallback((e: React.MouseEvent) => {
    if (dragRef.current) {
      // If barely moved, treat as click
      const { wx, wy } = screenToWorld(e.clientX, e.clientY);
      const hit = findNodeAt(wx, wy);
      if (hit) {
        setSelectedNode((prev) => prev?.id === hit.node.id ? null : hit.node);
      }
      dragRef.current = null;
      return;
    }
    if (panRef.current) {
      panRef.current = null;
      return;
    }
    // Click on empty = deselect
    const { wx, wy } = screenToWorld(e.clientX, e.clientY);
    const hit = findNodeAt(wx, wy);
    if (!hit) setSelectedNode(null);
    else setSelectedNode((prev) => prev?.id === hit.node.id ? null : hit.node);
  }, [screenToWorld, findNodeAt]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.92 : 1.08;
    const newScale = Math.max(0.15, Math.min(5, transformRef.current.scale * delta));
    transformRef.current.scale = newScale;
  }, []);

  // ─── Empty State ────────────────────────────────────────

  if (graphData.nodes.length === 0) {
    return (
      <div className="card p-10 text-center">
        <div className="text-4xl mb-3">🔬</div>
        <h3 className="text-lg font-semibold text-neutral-900 dark:text-neutral-100">No Structural Data Available</h3>
        <p className="text-neutral-500 dark:text-neutral-400 mt-1 text-sm">Folder structure or tech stack data is required to generate the visualization.</p>
      </div>
    );
  }

  // ─── Render ─────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">Filter:</span>
          <button
            onClick={() => setFilterGroup(null)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all duration-150 ${
              filterGroup === null
                ? 'bg-neutral-900 dark:bg-white text-white dark:text-neutral-900 shadow-sm'
                : 'bg-neutral-50 dark:bg-dark-tertiary text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-dark-hover border border-neutral-100 dark:border-dark-border'
            }`}
          >
            All
          </button>
          {groups.map((g) => (
            <button
              key={g}
              onClick={() => setFilterGroup(filterGroup === g ? null : g)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all duration-150 flex items-center gap-1.5 ${
                filterGroup === g
                  ? 'text-white shadow-sm'
                  : 'bg-neutral-50 dark:bg-dark-tertiary text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-dark-hover border border-neutral-100 dark:border-dark-border'
              }`}
              style={filterGroup === g ? { backgroundColor: GROUP_COLORS[g] } : undefined}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: GROUP_COLORS[g] }}
              />
              {g.charAt(0).toUpperCase() + g.slice(1)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4 text-xs text-neutral-500 dark:text-neutral-400">
          <span><strong className="text-neutral-700 dark:text-neutral-300">{stats.nodes}</strong> nodes</span>
          <span><strong className="text-neutral-700 dark:text-neutral-300">{stats.edges}</strong> connections</span>
          {stats.riskNodes > 0 && (
            <span className="text-accent-error"><strong>{stats.riskNodes}</strong> at risk</span>
          )}
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="relative rounded-xl overflow-hidden border border-neutral-200 dark:border-dark-border shadow-sm"
        style={{ height: '520px' }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full"
          style={{ cursor: 'grab' }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => { dragRef.current = null; panRef.current = null; setHoveredNode(null); }}
          onWheel={handleWheel}
        />

        {/* Legend overlay */}
        <div className="absolute bottom-3 left-3 bg-black/60 backdrop-blur-sm rounded-lg px-3 py-2.5 border border-white/10">
          <div className="grid grid-cols-4 gap-x-4 gap-y-1.5">
            {Object.entries(GROUP_COLORS).map(([group, color]) => (
              <div key={group} className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                <span className="text-[10px] text-neutral-300 capitalize font-medium">{group}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Interaction hint */}
        <div className="absolute top-3 right-3 bg-black/50 backdrop-blur-sm rounded-lg px-2.5 py-1.5 text-[10px] text-neutral-400 border border-white/10">
          🖱 Drag to pan · Scroll to zoom · Click node for details · Drag node to move
        </div>

        {/* Hovered node tooltip */}
        <AnimatePresence>
          {hoveredNode && !selectedNode && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="absolute top-3 left-3 bg-black/70 backdrop-blur-sm rounded-lg px-3.5 py-2.5 border border-white/10 max-w-xs"
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: GROUP_COLORS[hoveredNode.group] }} />
                <span className="text-sm font-semibold text-white">{hoveredNode.label}</span>
                <span className="text-[10px] text-neutral-400 bg-white/10 px-1.5 py-0.5 rounded capitalize">{hoveredNode.group}</span>
              </div>
              <p className="text-[10px] text-neutral-400 font-mono truncate">{hoveredNode.id}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Selected Node Detail */}
      <AnimatePresence>
        {selectedNode && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="card p-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2.5 mb-1.5">
                  <span
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: GROUP_COLORS[selectedNode.group] }}
                  />
                  <h4 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">{selectedNode.label}</h4>
                  <span className="badge badge-gray capitalize">
                    {selectedNode.group}
                  </span>
                  {selectedNode.risk !== 'none' && (
                    <span
                      className="text-xs px-2 py-0.5 rounded-md font-semibold text-white"
                      style={{ backgroundColor: RISK_GLOW[selectedNode.risk] }}
                    >
                      {selectedNode.risk} risk
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-400 dark:text-neutral-500 font-mono">{selectedNode.id}</p>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="text-neutral-400 dark:text-neutral-500 hover:text-neutral-600 dark:hover:text-neutral-300 text-sm p-1 rounded-lg hover:bg-neutral-50 dark:hover:bg-dark-hover transition-colors duration-150"
              >
                ✕
              </button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div className="bg-surface-secondary dark:bg-dark-tertiary rounded-lg p-3 text-center border border-neutral-100 dark:border-dark-border">
                <div className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {graphData.edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id).length}
                </div>
                <div className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium mt-0.5">Connections</div>
              </div>
              <div className="bg-surface-secondary dark:bg-dark-tertiary rounded-lg p-3 text-center border border-neutral-100 dark:border-dark-border">
                <div className="text-lg font-bold text-neutral-900 dark:text-neutral-100">
                  {Math.round(selectedNode.complexity * 100)}%
                </div>
                <div className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium mt-0.5">Complexity</div>
              </div>
              <div className="bg-surface-secondary dark:bg-dark-tertiary rounded-lg p-3 text-center border border-neutral-100 dark:border-dark-border">
                <div className="text-lg font-bold capitalize" style={{ color: GROUP_COLORS[selectedNode.group] }}>
                  {selectedNode.group}
                </div>
                <div className="text-[10px] text-neutral-500 dark:text-neutral-400 uppercase tracking-wider font-medium mt-0.5">Layer</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
