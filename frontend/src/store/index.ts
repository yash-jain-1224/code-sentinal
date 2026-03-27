/**
 * Global application store using Zustand
 */
import { create } from 'zustand';
import type {
  User,
  Project,
  DashboardStats,
  Report,
  AnalysisStatus,
} from '@/types';
import { api } from '@/services/api';

// Re-export theme store
export { useThemeStore } from './themeStore';

// ========== Auth Store ==========

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, name: string, role?: string) => Promise<void>;
  loginWithMicrosoft: (idToken: string, graphAccessToken?: string | null) => Promise<void>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: !!localStorage.getItem('auth_token'),
  isLoading: false,

  login: async (email: string, name: string, role: string = 'developer') => {
    set({ isLoading: true });
    try {
      const token = await api.getDevToken(email, name, role);
      localStorage.setItem('auth_token', token);
      const user = await api.getCurrentUser();
      set({ user, isAuthenticated: true, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  loginWithMicrosoft: async (idToken: string, graphAccessToken?: string | null) => {
    set({ isLoading: true });
    try {
      // Exchange the id_token for a session JWT
      const token = await api.exchangeMicrosoftToken(idToken);
      localStorage.setItem('auth_token', token);

      // Fetch user profile from our backend
      const user = await api.getCurrentUser();

      // Fetch Microsoft profile photo using the Graph access token (best-effort)
      let avatar: string | undefined;
      if (graphAccessToken) {
        try {
          avatar = await api.getMicrosoftProfilePhoto(graphAccessToken) ?? undefined;
          if (avatar) localStorage.setItem('ms_avatar', avatar);
        } catch {
          // Profile photo is optional — ignore errors
        }
      }
      // Restore cached avatar if we didn't get a fresh one
      if (!avatar) {
        avatar = localStorage.getItem('ms_avatar') ?? undefined;
      }

      set({ user: { ...user, avatar }, isAuthenticated: true, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  logout: () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('ms_avatar');
    set({ user: null, isAuthenticated: false });
  },

  loadUser: async () => {
    if (!localStorage.getItem('auth_token')) {
      set({ isAuthenticated: false });
      return;
    }
    set({ isLoading: true });
    try {
      const user = await api.getCurrentUser();
      const avatar = localStorage.getItem('ms_avatar') ?? undefined;
      set({ user: { ...user, avatar }, isAuthenticated: true, isLoading: false });
    } catch {
      localStorage.removeItem('auth_token');
      set({ user: null, isAuthenticated: false, isLoading: false });
    }
  },
}));

// ========== Projects Store ==========

interface ProjectsState {
  projects: Project[];
  currentProject: Project | null;
  total: number;
  page: number;
  isLoading: boolean;
  stats: DashboardStats | null;
  fetchProjects: (page?: number, search?: string, statusFilter?: string) => Promise<void>;
  fetchProject: (id: string) => Promise<void>;
  createProject: (name: string, description?: string) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  fetchStats: () => Promise<void>;
  setCurrentProject: (project: Project | null) => void;
}

export const useProjectsStore = create<ProjectsState>((set, get) => ({
  projects: [],
  currentProject: null,
  total: 0,
  page: 1,
  isLoading: false,
  stats: null,

  fetchProjects: async (page = 1, search?: string, statusFilter?: string) => {
    set({ isLoading: true });
    try {
      const data = await api.getProjects(page, 20, statusFilter, search);
      set({
        projects: data.projects,
        total: data.total,
        page: data.page,
        isLoading: false,
      });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  fetchProject: async (id: string) => {
    set({ isLoading: true });
    try {
      const project = await api.getProject(id);
      set({ currentProject: project, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  createProject: async (name: string, description?: string) => {
    const project = await api.createProject({ name, description });
    set((state) => ({
      projects: [project, ...state.projects],
      total: state.total + 1,
    }));
    return project;
  },

  deleteProject: async (id: string) => {
    await api.deleteProject(id);
    set((state) => ({
      projects: state.projects.filter((p) => p.id !== id),
      total: state.total - 1,
    }));
  },

  fetchStats: async () => {
    try {
      const stats = await api.getDashboardStats();
      set({ stats });
    } catch {
      // ignore
    }
  },

  setCurrentProject: (project) => set({ currentProject: project }),
}));

// ========== Reports Store ==========

interface ReportsState {
  reports: Report[];
  currentReport: Report | null;
  reportContent: string | null;
  isLoading: boolean;
  fetchReports: (projectId?: string) => Promise<void>;
  fetchReport: (id: string) => Promise<void>;
  fetchReportContent: (id: string) => Promise<void>;
}

export const useReportsStore = create<ReportsState>((set) => ({
  reports: [],
  currentReport: null,
  reportContent: null,
  isLoading: false,

  fetchReports: async (projectId?: string) => {
    set({ isLoading: true });
    try {
      const data = await api.getReports(projectId);
      set({ reports: data.reports, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  fetchReport: async (id: string) => {
    set({ isLoading: true });
    try {
      const report = await api.getReport(id);
      set({ currentReport: report, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },

  fetchReportContent: async (id: string) => {
    set({ isLoading: true });
    try {
      const content = await api.getReportContent(id);
      set({ reportContent: content, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
      throw error;
    }
  },
}));

// ========== Upload Store ==========

export interface UploadProgress {
  projectId: string;
  bytesDone: number;
  totalBytes: number;
  percent: number;
  phase: 'waiting' | 'uploading' | 'done' | 'failed';
}

interface UploadState {
  progress: UploadProgress | null;
  connectionState: 'idle' | 'connecting' | 'live' | 'fallback';
  startUploadWs: (
    projectId: string,
    onDone?: (phase: 'done' | 'failed') => void,
    onConnectionState?: (s: 'connecting' | 'live' | 'fallback') => void,
  ) => void;
  stopUploadWs: () => void;
}

let activeUploadSocket: WebSocket | null = null;
let uploadPingHandle: ReturnType<typeof setInterval> | null = null;

function getUploadWsUrl(projectId: string): string {
  const token = localStorage.getItem('auth_token') || '';
  return `${getWsBase()}/ws/upload/${projectId}?token=${encodeURIComponent(token)}`;
}

function _closeUploadSocket(ws: WebSocket | null) {
  if (ws) { try { ws.close(); } catch { /* ignore */ } }
  if (uploadPingHandle) { clearInterval(uploadPingHandle); uploadPingHandle = null; }
}

export const useUploadStore = create<UploadState>((set, get) => ({
  progress: null,
  connectionState: 'idle',

  startUploadWs: (projectId, onDone, onConnectionState) => {
    _closeUploadSocket(activeUploadSocket);
    set({ progress: null, connectionState: 'connecting' });
    onConnectionState?.('connecting');

    try {
      const ws = new WebSocket(getUploadWsUrl(projectId));
      activeUploadSocket = ws;

      ws.onopen = () => {
        set({ connectionState: 'live' });
        onConnectionState?.('live');
        uploadPingHandle = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send('ping');
          else { clearInterval(uploadPingHandle!); uploadPingHandle = null; }
        }, 20_000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'pong') return;
          if (data.type === 'upload_progress') {
            const prog: UploadProgress = {
              projectId: data.project_id,
              bytesDone: data.bytes_done,
              totalBytes: data.total_bytes,
              percent: data.percent,
              phase: data.phase,
            };
            set({ progress: prog });
            if (data.phase === 'done' || data.phase === 'failed') {
              set({ connectionState: 'idle' });
              _closeUploadSocket(ws);
              if (activeUploadSocket === ws) activeUploadSocket = null;
              onDone?.(data.phase);
            }
          }
        } catch { /* ignore */ }
      };

      ws.onerror = () => {
        set({ connectionState: 'fallback' });
        onConnectionState?.('fallback');
        _closeUploadSocket(ws);
        if (activeUploadSocket === ws) activeUploadSocket = null;
      };

      ws.onclose = () => {
        if (uploadPingHandle) { clearInterval(uploadPingHandle); uploadPingHandle = null; }
        if (activeUploadSocket === ws) activeUploadSocket = null;
      };
    } catch {
      set({ connectionState: 'fallback' });
      onConnectionState?.('fallback');
    }
  },

  stopUploadWs: () => {
    _closeUploadSocket(activeUploadSocket);
    activeUploadSocket = null;
    set({ progress: null, connectionState: 'idle' });
  },
}));

// ========== Analysis Store ==========

interface AnalysisState {
  status: AnalysisStatus | null;
  isPolling: boolean;
  clearStatus: () => void;
  triggerAnalysis: (projectId: string) => Promise<void>;
  fetchStatus: (projectId: string) => Promise<AnalysisStatus>;
  startPolling: (
    projectId: string,
    onComplete?: () => void,
    onConnectionState?: (s: 'connecting' | 'live' | 'fallback') => void,
  ) => void;
  stopPolling: () => void;
}

// ─── WebSocket / Polling internals ────────────────────────────────────────────
let activeSocket: WebSocket | null = null;
let activePingHandle: ReturnType<typeof setInterval> | null = null;
let fallbackPollingInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Derive the WebSocket base URL from VITE_API_URL (the backend origin).
 * In dev the Vite proxy forwards /ws/* so we can use window.location.host.
 * In production VITE_API_URL is set to the real backend HTTPS URL, so we
 * swap https:// → wss:// (and http:// → ws://).
 */
function getWsBase(): string {
  const apiUrl = import.meta.env.VITE_API_URL as string | undefined;
  if (apiUrl) {
    // e.g. "https://codeanalysis-backend.salmonpond-08e00bc6.eastus2.azurecontainerapps.io"
    return apiUrl.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
  }
  // Fallback: same origin (dev proxy or local nginx)
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

/** Build the WebSocket URL for the analysis endpoint. */
function getWsUrl(projectId: string): string {
  const token = localStorage.getItem('auth_token') || '';
  return `${getWsBase()}/ws/analysis/${projectId}?token=${encodeURIComponent(token)}`;
}

/** Clean up a WebSocket and its associated heartbeat interval. */
function _closeSocket(ws: WebSocket | null) {
  if (ws) {
    try { ws.close(); } catch { /* ignore */ }
  }
  if (activePingHandle) {
    clearInterval(activePingHandle);
    activePingHandle = null;
  }
}

export const useAnalysisStore = create<AnalysisState>((set, get) => ({
  status: null,
  isPolling: false,

  clearStatus: () => set({ status: null }),

  triggerAnalysis: async (projectId: string) => {
    await api.triggerAnalysis(projectId);
  },

  fetchStatus: async (projectId: string) => {
    const status = await api.getAnalysisStatus(projectId);
    set({ status });
    return status;
  },

  startPolling: (
    projectId: string,
    onComplete?: () => void,
    onConnectionState?: (s: 'connecting' | 'live' | 'fallback') => void,
  ) => {
    // Clean up any previous connection and clear stale status first
    get().stopPolling();
    set({ status: null, isPolling: true });
    onConnectionState?.('connecting');

    try {
      const ws = new WebSocket(getWsUrl(projectId));
      activeSocket = ws;

      ws.onopen = () => {
        // WebSocket handshake succeeded — it's live
        onConnectionState?.('live');
        // Cancel any pending fallback timer
        if (fallbackPollingInterval) {
          clearInterval(fallbackPollingInterval);
          fallbackPollingInterval = null;
        }
        // Heartbeat: ping every 25s to keep the connection alive through proxies
        activePingHandle = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send('ping');
          } else {
            if (activePingHandle) { clearInterval(activePingHandle); activePingHandle = null; }
          }
        }, 25_000);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'pong') return;
          if (data.type === 'status') {
            const analysisStatus: AnalysisStatus = {
              job_id: data.job_id ?? '',
              project_id: data.project_id ?? projectId,
              status: data.status ?? data.project_status ?? '',
              progress: data.progress ?? 0,
              current_step: data.current_step ?? null,
              started_at: data.started_at ?? null,
              completed_at: data.completed_at ?? null,
              error_message: data.error_message ?? null,
            };
            set({ status: analysisStatus });

            if (analysisStatus.status === 'completed' || analysisStatus.status === 'failed') {
              set({ isPolling: false });
              _closeSocket(ws);
              if (activeSocket === ws) activeSocket = null;
              onComplete?.();
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        // Fallback to HTTP polling if WebSocket is unavailable
        onConnectionState?.('fallback');
        _closeSocket(ws);
        if (activeSocket === ws) activeSocket = null;
        _startFallbackPolling(projectId, onComplete, set, get);
      };

      ws.onclose = (evt) => {
        if (activePingHandle) { clearInterval(activePingHandle); activePingHandle = null; }
        if (activeSocket === ws) activeSocket = null;
        // If closed unexpectedly (not code 1000 = normal) and still "polling", switch to fallback
        if (evt.code !== 1000 && get().isPolling) {
          onConnectionState?.('fallback');
          _startFallbackPolling(projectId, onComplete, set, get);
        }
      };

    } catch {
      // WebSocket constructor can throw in some environments — fall back
      onConnectionState?.('fallback');
      _startFallbackPolling(projectId, onComplete, set, get);
    }
  },

  stopPolling: () => {
    _closeSocket(activeSocket);
    activeSocket = null;
    if (fallbackPollingInterval) {
      clearInterval(fallbackPollingInterval);
      fallbackPollingInterval = null;
    }
    set({ isPolling: false });
  },
}));

/** HTTP polling fallback when WebSocket is not available. */
function _startFallbackPolling(
  projectId: string,
  onComplete: (() => void) | undefined,
  set: (partial: Partial<AnalysisState>) => void,
  get: () => AnalysisState,
) {
  if (fallbackPollingInterval) return; // already running
  set({ isPolling: true });

  fallbackPollingInterval = setInterval(async () => {
    try {
      const status = await api.getAnalysisStatus(projectId);
      set({ status });

      if (status.status === 'completed' || status.status === 'failed') {
        get().stopPolling();
        onComplete?.();
      }
    } catch {
      // keep trying
    }
  }, 1_000);
}
