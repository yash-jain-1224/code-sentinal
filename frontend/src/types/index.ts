/**
 * Type definitions for the Code Analysis Platform
 */

// ========== User Types ==========

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'developer' | 'viewer';
  avatar?: string;        // base64 data URL of Microsoft profile photo
  project_count?: number;
  report_count?: number;
}

export interface AuthConfig {
  authority: string | null;
  clientId: string | null;
  redirectUri: string;
  scopes: string[];
  isDevelopment: boolean;
}

// ========== Project Types ==========

export type ProjectStatus =
  | 'created'
  | 'uploading'
  | 'uploaded'
  | 'queued'
  | 'processing'
  | 'analyzing'
  | 'completed'
  | 'failed';

export interface Project {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  file_name: string | null;
  file_size: number | null;
  total_files: number | null;
  languages_detected: string[] | null;
  frameworks_detected: string[] | null;
  code_quality_score: number | null;
  security_score: number | null;
  cloud_readiness_score: number | null;
  performance_score: number | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
  analysis_started_at: string | null;
  analysis_completed_at: string | null;
}

export interface ProjectListResponse {
  projects: Project[];
  total: number;
  page: number;
  page_size: number;
}

export interface ProjectCreate {
  name: string;
  description?: string;
}

// ========== Report Types ==========

export interface Report {
  id: string;
  project_id: string;
  report_type: 'analysis' | 'modernization';
  format: 'html' | 'markdown' | 'pdf' | 'docx';
  title: string;
  summary: string | null;
  executive_summary: ExecutiveSummary | null;
  tech_stack: Record<string, unknown> | null;
  security_findings: SecurityFindings | null;
  code_quality: CodeQuality | null;
  cloud_readiness: Record<string, unknown> | null;
  deployment_strategy: Record<string, unknown> | null;
  recommendations: Recommendation[] | null;
  performance_analysis: Record<string, unknown> | null;
  folder_structure: Record<string, unknown> | null;
  version: number;
  created_at: string;
}

export interface ReportListResponse {
  reports: Report[];
  total: number;
}

export interface ExecutiveSummary {
  summary: string;
  key_findings: string[];
  overall_health: string;
  top_recommendations: string[];
  risk_level: string;
  estimated_effort?: string;
}

export interface SecurityFindings {
  score: number;
  vulnerabilities: Vulnerability[];
  hardcoded_secrets: HardcodedSecret[];
  authentication_concerns: string[];
  data_handling_concerns: string[];
}

export interface Vulnerability {
  type: string;
  owasp_category: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  description: string;
  recommendation: string;
}

export interface HardcodedSecret {
  file: string;
  type: string;
  severity: string;
}

export interface CodeQuality {
  score: number;
  code_smells: CodeSmell[];
  maintainability: string;
  readability: string;
  documentation_level: string;
}

export interface CodeSmell {
  type: string;
  description: string;
  severity: string;
  location: string;
}

export interface Recommendation {
  priority: 'high' | 'medium' | 'low';
  category: string;
  description: string;
  effort: string;
}

// ========== Analysis Types ==========

export interface AnalysisStatus {
  job_id: string;
  project_id: string;
  status: string;
  progress: number;
  current_step: string | null;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
}

// ========== Modernization Types ==========

export type TransformationType =
  | 'lift_and_shift'
  | 'replatform'
  | 'refactor_microservices'
  | 'cloud_native';

export type CloudProvider =
  | 'azure'
  | 'aws'
  | 'gcp'
  | 'microsoft_ecosystem';

export interface ModernizationRequest {
  project_id: string;
  transformation_type: TransformationType;
  target_cloud: CloudProvider;
}

export interface ModernizationPlan {
  id: string;
  project_id: string;
  transformation_type: string;
  target_cloud: string;
  // Core fields
  executive_overview: ExecutiveOverview | null;
  migration_steps: MigrationStep[] | null;
  file_level_changes: FileLevelChange[] | null;
  target_architecture: TargetArchitecture | null;
  service_mapping: ServiceMapping[] | null;
  infrastructure_as_code: IaCConfig | null;
  ci_cd_pipeline: CICDPipeline | null;
  cost_considerations: CostConsiderations | null;
  risks_and_mitigation: RiskMitigation[] | null;
  timeline_estimate: TimelineEstimate | null;
  testing_strategy: TestingStrategy | null;
  team_and_skills: TeamAndSkills | null;
  status: string;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface ExecutiveOverview {
  strategy_rationale: string;
  key_challenges: string[];
  success_criteria: string[];
  total_estimated_effort: string;
  team_size_recommendation: string;
  prerequisites: string[];
}

export interface MigrationStep {
  step: number;
  phase?: string;
  title: string;
  description: string;
  effort: string;
  duration: string;
  owner?: string;
  files_involved?: string[];
  sub_tasks?: SubTask[];
  acceptance_criteria?: string[];
  dependencies?: string[];
  risks?: string[];
}

export interface SubTask {
  task: string;
  command_or_code?: string;
  notes?: string;
}

export interface FileLevelChange {
  file: string;
  action: 'modify' | 'create' | 'delete' | 'rename';
  reason: string;
  specific_changes?: SpecificChange[];
}

export interface SpecificChange {
  change_type: string;
  description: string;
  before_hint?: string;
  after_hint?: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
}

export interface ArchitectureComponent {
  name: string;
  type?: string;
  cloud_equivalent?: string;
  description?: string;
  scaling_strategy?: string;
}

export interface TargetArchitecture {
  description: string;
  pattern?: string;
  components?: ArchitectureComponent[];
  data_flow?: string;
  networking?: string;
  security_model?: string;
}

export interface ServiceMapping {
  current: string;
  target: string;
  cloud_service: string;
  rationale: string;
  migration_complexity?: 'low' | 'medium' | 'high';
  data_migration_required?: boolean;
  config_changes?: string[];
}

export interface IaCConfig {
  tool: string;
  key_resources?: string[];
  sample_snippet?: string;
  repository_structure?: string;
}

export interface CICDStage {
  stage: string;
  description: string;
  tools?: string[];
  sample_config?: string;
}

export interface CICDPipeline {
  recommended_tool: string;
  pipeline_stages?: CICDStage[];
}

export interface CostBreakdownItem {
  service: string;
  estimated_cost: string;
  notes?: string;
}

export interface CostConsiderations {
  estimated_monthly_cost: string;
  one_time_migration_cost?: string;
  cost_breakdown?: CostBreakdownItem[];
  cost_drivers?: string[];
  optimization_tips?: string[];
  cost_comparison?: string;
}

export interface TimelinePhase {
  name: string;
  duration: string;
  start_week: number;
  end_week: number;
  deliverables?: string[];
}

export interface Milestone {
  week: number;
  name: string;
  description: string;
  go_no_go_criteria?: string;
}

export interface TimelineEstimate {
  total_duration: string;
  phases?: TimelinePhase[];
  milestones?: Milestone[];
  critical_path?: string[];
}

export interface TestingStrategy {
  pre_migration?: string[];
  during_migration?: string[];
  post_migration?: string[];
  rollback_plan?: string;
}

export interface TeamAndSkills {
  required_skills?: string[];
  training_recommendations?: string[];
  external_support?: string;
}

export interface RiskMitigation {
  risk: string;
  category?: string;
  impact: string;
  probability: string;
  description?: string;
  mitigation: string;
  contingency?: string;
  owner?: string;
}

// ========== Dashboard Types ==========

export interface DashboardStats {
  total_projects: number;
  projects_completed: number;
  projects_in_progress: number;
  projects_failed: number;
  total_reports: number;
  avg_quality_score: number | null;
  avg_security_score: number | null;
  avg_cloud_readiness: number | null;
  avg_performance_score: number | null;
}

// ========== Upload Types ==========

export interface UploadResponse {
  project_id: string;
  file_name: string;
  file_size: number;
  status: string;
  message: string;
}

// ========== Generic Types ==========

export interface MessageResponse {
  message: string;
  success: boolean;
}

export interface ApiError {
  detail: string;
  error_code?: string;
}

// ========== Avatar & AI Assistant Types ==========

export interface AvatarConfig {
  enabled: boolean;
  character: string;
  style: string;
  voice: string;
  supports_realtime: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  avatar_script?: string;
  intent?: string;
  report_updates?: ReportUpdate[];
  sections_affected?: string[];
  timestamp: string;
  avatar_video?: AvatarVideo | null;
}

export interface ReportUpdate {
  section: string;
  action: 'replace' | 'merge' | 'append';
  data: Record<string, unknown>;
}

export interface AvatarVideo {
  status: string;
  video_url: string | null;
  audio_url: string | null;
  duration_ms: number | null;
  error: string | null;
  text: string;
}

export interface ChatResponse {
  session_id: string;
  reply_text: string;
  avatar_script: string;
  intent: string;
  report_updates: ReportUpdate[];
  sections_affected: string[];
  confidence: number;
  avatar_video: AvatarVideo | null;
}

export interface ExplainResponse {
  section: string;
  explanation: string;
  avatar_video: AvatarVideo | null;
}

export interface ReportUpdateResponse {
  report_id: string;
  section: string;
  updated_data: unknown;
  avatar_script: string;
  avatar_video: AvatarVideo | null;
}
