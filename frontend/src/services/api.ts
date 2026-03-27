/**
 * API client service using axios
 */
import axios, { AxiosInstance, AxiosError } from 'axios';
import type {
  User,
  AuthConfig,
  Project,
  ProjectListResponse,
  ProjectCreate,
  Report,
  ReportListResponse,
  AnalysisStatus,
  ModernizationRequest,
  ModernizationPlan,
  DashboardStats,
  UploadResponse,
  MessageResponse,
  AvatarConfig,
  ChatResponse,
  ExplainResponse,
  ReportUpdateResponse,
} from '@/types';

const API_BASE = import.meta.env.VITE_API_URL || '';

class ApiClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: `${API_BASE}/api`,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add auth token to requests
    this.client.interceptors.request.use((config) => {
      const token = localStorage.getItem('auth_token');
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    });

    // Handle errors globally
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          localStorage.removeItem('auth_token');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  // ========== Auth ==========

  async getAuthConfig(): Promise<AuthConfig> {
    const { data } = await this.client.get('/auth/config');
    return data;
  }

  async getDevToken(email: string, name: string, role: string = 'developer'): Promise<string> {
    const { data } = await this.client.post('/auth/dev-token', { email, name, role });
    return data.access_token;
  }

  async exchangeMicrosoftToken(idToken: string): Promise<string> {
    // Send the id_token — it has aud=clientId which our backend can validate.
    // The Graph access_token has aud=00000003-... and would be rejected.
    const { data } = await this.client.post('/auth/microsoft', { access_token: idToken });
    return data.access_token;
  }

  /**
   * Fetch the signed-in user's Microsoft profile photo via the Graph API.
   * Returns a base64 data URL string, or null if unavailable.
   */
  async getMicrosoftProfilePhoto(graphAccessToken: string): Promise<string | null> {
    try {
      const response = await fetch('https://graph.microsoft.com/v1.0/me/photo/$value', {
        headers: { Authorization: `Bearer ${graphAccessToken}` },
      });
      if (!response.ok) return null;
      const blob = await response.blob();
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  async getCurrentUser(): Promise<User> {
    const { data } = await this.client.get('/auth/me');
    return data;
  }

  // ========== Projects ==========

  async getProjects(
    page: number = 1,
    pageSize: number = 20,
    statusFilter?: string,
    search?: string,
  ): Promise<ProjectListResponse> {
    const params: Record<string, string | number> = { page, page_size: pageSize };
    if (statusFilter) params.status_filter = statusFilter;
    if (search) params.search = search;

    const { data } = await this.client.get('/projects', { params });
    return data;
  }

  async getProject(projectId: string): Promise<Project> {
    const { data } = await this.client.get(`/projects/${projectId}`);
    return data;
  }

  async createProject(project: ProjectCreate): Promise<Project> {
    const { data } = await this.client.post('/projects', project);
    return data;
  }

  async updateProject(projectId: string, updates: Partial<ProjectCreate>): Promise<Project> {
    const { data } = await this.client.put(`/projects/${projectId}`, updates);
    return data;
  }

  async deleteProject(projectId: string): Promise<MessageResponse> {
    const { data } = await this.client.delete(`/projects/${projectId}`);
    return data;
  }

  async getDashboardStats(): Promise<DashboardStats> {
    const { data } = await this.client.get('/projects/stats');
    return data;
  }

  // ========== Upload ==========

  async uploadFile(
    projectId: string,
    file: File,
    onProgress?: (progress: number) => void,
  ): Promise<UploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('project_id', projectId);

    const { data } = await this.client.post('/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (event) => {
        if (event.total && onProgress) {
          onProgress(Math.round((event.loaded * 100) / event.total));
        }
      },
    });
    return data;
  }

  async quickUpload(
    projectName: string,
    file: File,
    onProgress?: (progress: number) => void,
  ): Promise<{ project_id: string; file_name: string; file_size: number; status: string; message: string }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('project_name', projectName);

    const { data } = await this.client.post('/upload/quick', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // Track raw HTTP upload progress (browser → server buffer, not storage).
      // We report 0–50% here; the storage WS drives 50–100%.
      onUploadProgress: (event) => {
        if (event.total && onProgress) {
          onProgress(Math.round((event.loaded / event.total) * 50));
        }
      },
    });
    return data;
  }

  // ========== Analysis ==========

  async triggerAnalysis(projectId: string): Promise<MessageResponse> {
    const { data } = await this.client.post('/analyze', { project_id: projectId });
    return data;
  }

  async getAnalysisStatus(projectId: string): Promise<AnalysisStatus> {
    const { data } = await this.client.get(`/analyze/${projectId}/status`);
    return data;
  }

  async rerunAnalysis(projectId: string): Promise<MessageResponse> {
    const { data } = await this.client.post(`/analyze/${projectId}/rerun`);
    return data;
  }

  // ========== Reports ==========

  async getReports(projectId?: string, reportType?: string): Promise<ReportListResponse> {
    const params: Record<string, string> = {};
    if (projectId) params.project_id = projectId;
    if (reportType) params.report_type = reportType;

    const { data } = await this.client.get('/reports', { params });
    return data;
  }

  async getReport(reportId: string): Promise<Report> {
    const { data } = await this.client.get(`/reports/${reportId}`);
    return data;
  }

  async getReportContent(reportId: string): Promise<string> {
    const { data } = await this.client.get(`/reports/${reportId}/content`, {
      responseType: 'text',
    });
    return data;
  }

  getReportDownloadUrl(reportId: string, format: string = 'html'): string {
    const token = localStorage.getItem('auth_token');
    return `${API_BASE}/api/reports/${reportId}/download?format=${format}`;
  }

  async downloadReportBlob(reportId: string, format: string): Promise<Blob> {
    const { data } = await this.client.get(`/reports/${reportId}/download`, {
      params: { format },
      responseType: 'blob',
    });
    return data;
  }

  async getReportFormats(reportId: string): Promise<{ report_id: string; formats: { format: string; label: string; available: boolean }[] }> {
    const { data } = await this.client.get(`/reports/${reportId}/formats`);
    return data;
  }

  async getFileInsight(
    reportId: string,
    filePath: string,
    fileContent: string,
  ): Promise<{
    file_path: string;
    what_it_does: string;
    what_needs_to_change: string[];
    complexity: 'low' | 'medium' | 'high';
    key_responsibilities: string[];
  }> {
    const { data } = await this.client.post(`/reports/${reportId}/file-insight`, {
      file_path: filePath,
      file_content: fileContent,
    });
    return data;
  }

  // ========== Modernization ==========

  async triggerModernization(request: ModernizationRequest): Promise<MessageResponse> {
    const { data } = await this.client.post('/modernize', request);
    return data;
  }

  async getModernizationPlans(projectId: string): Promise<{ plans: ModernizationPlan[]; total: number }> {
    const { data } = await this.client.get(`/modernize/${projectId}`);
    return data;
  }

  async getModernizationPlan(projectId: string, planId: string): Promise<ModernizationPlan> {
    const { data } = await this.client.get(`/modernize/${projectId}/${planId}`);
    return data;
  }

  async getModernizationReport(projectId: string, planId: string): Promise<string> {
    const { data } = await this.client.get(`/modernize/${projectId}/${planId}/report`, {
      responseType: 'text',
    });
    return data;
  }

  async downloadModernizationPlan(
    projectId: string,
    planId: string,
    format: 'docx' | 'pdf',
  ): Promise<Blob> {
    const { data } = await this.client.get(
      `/modernize/${projectId}/${planId}/download`,
      {
        params: { format },
        responseType: 'blob',
      },
    );
    return data;
  }

  // ========== Avatar & AI Assistant ==========

  async getAvatarConfig(): Promise<AvatarConfig> {
    const { data } = await this.client.get('/avatar/config');
    return data;
  }

  async chatWithAvatar(
    reportId: string,
    message: string,
    sessionId?: string,
    skipVideo: boolean = true,
  ): Promise<ChatResponse> {
    const { data } = await this.client.post('/avatar/chat', {
      report_id: reportId,
      message,
      session_id: sessionId,
      skip_video: skipVideo,
    });
    return data;
  }

  async explainSection(
    reportId: string,
    section: string,
    synthesizeVideo: boolean = false,
  ): Promise<ExplainResponse> {
    const { data } = await this.client.post('/avatar/explain', {
      report_id: reportId,
      section,
      synthesize_video: synthesizeVideo,
    });
    return data;
  }

  async updateReportSection(
    reportId: string,
    section: string,
    instruction: string,
    sessionId?: string,
  ): Promise<ReportUpdateResponse> {
    const { data } = await this.client.post('/avatar/update-report', {
      report_id: reportId,
      section,
      instruction,
      session_id: sessionId,
    });
    return data;
  }

  async synthesizeAvatarVideo(
    text: string,
    character?: string,
    style?: string,
    voice?: string,
  ): Promise<Record<string, unknown>> {
    const { data } = await this.client.post('/avatar/synthesize', {
      text,
      character,
      style,
      voice,
    });
    return data;
  }

  async getIceToken(): Promise<Record<string, unknown>> {
    const { data } = await this.client.get('/avatar/ice-token');
    return data;
  }

  /** Fast TTS — returns audio/mpeg blob URL for immediate playback */
  async synthesizeSpeech(text: string, voice = 'en-US-JennyNeural'): Promise<string> {
    const response = await this.client.post(
      '/avatar/tts',
      { text, voice },
      { responseType: 'blob' },
    );
    return URL.createObjectURL(response.data as Blob);
  }

  /** Fire-and-forget video synthesis — returns a job_id */
  async startAvatarVideoSynthesis(text: string): Promise<{ job_id: string }> {
    const { data } = await this.client.post('/avatar/synthesize-async', { text });
    return data;
  }

  /** Poll the status of an async video synthesis job */
  async getAvatarVideoStatus(jobId: string): Promise<{ status: string; video_url: string | null; error: string | null }> {
    const { data } = await this.client.get(`/avatar/synthesize-status/${jobId}`);
    return data;
  }

  /** Get a short-lived Azure Speech token for browser-side STT */
  async getSttToken(): Promise<{ token: string; region: string }> {
    const { data } = await this.client.get('/avatar/stt-token');
    return data;
  }

  /** Get the cached idle/greeting Lisa video (synthesized once, then cached server-side) */
  async getIdleVideo(): Promise<{ status: string; video_url: string | null }> {
    const { data } = await this.client.get('/avatar/idle-video');
    return data;
  }
}

export const api = new ApiClient();
