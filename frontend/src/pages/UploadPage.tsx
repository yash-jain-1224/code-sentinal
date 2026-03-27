/**
 * Upload page — modern enterprise drag-and-drop ZIP upload with progress
 */
import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { api } from '@/services/api';
import { useAnalysisWebSocket, useUploadWebSocket } from '@/hooks';
import {
  ArrowUpTrayIcon,
  DocumentIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  CloudArrowUpIcon,
  SignalIcon,
  WifiIcon,
} from '@heroicons/react/24/outline';

type UploadStep = 'select' | 'configure' | 'uploading' | 'processing' | 'done' | 'error';

const ANALYSIS_STEPS = [
  'Extracting files',
  'Parsing code',
  'Analyzing quality',
  'Security scanning',
  'Cloud-readiness check',
  'LLM deep analysis',
  'Generating reports',
];

const UPLOAD_PHASES = {
  waiting:   'Preparing upload…',
  uploading: 'Uploading to cloud storage…',
  done:      'Upload complete — queuing analysis…',
  failed:    'Upload failed',
} as const;

// ─── SVG Illustrations ────────────────────────────────────────────────────────

function UploadIllustrationSVG() {
  return (
    <svg viewBox="0 0 320 220" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      {/* Background glow */}
      <ellipse cx="160" cy="180" rx="120" ry="20" fill="#EFF6FF" />
      {/* Cloud body */}
      <ellipse cx="160" cy="110" rx="80" ry="48" fill="#DBEAFE" />
      <ellipse cx="105" cy="125" rx="48" ry="35" fill="#BFDBFE" />
      <ellipse cx="215" cy="125" rx="48" ry="35" fill="#BFDBFE" />
      <ellipse cx="130" cy="92" rx="42" ry="32" fill="#DBEAFE" />
      <ellipse cx="190" cy="92" rx="42" ry="32" fill="#DBEAFE" />
      {/* Cloud highlight */}
      <ellipse cx="145" cy="82" rx="18" ry="10" fill="#EFF6FF" opacity="0.7" />
      {/* Upload arrow */}
      <line x1="160" y1="148" x2="160" y2="98" stroke="#3B82F6" strokeWidth="5" strokeLinecap="round"/>
      <polyline points="142,116 160,98 178,116" stroke="#3B82F6" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      {/* Left file */}
      <rect x="52" y="142" width="36" height="46" rx="5" fill="#93C5FD" />
      <rect x="52" y="142" width="36" height="14" rx="5" fill="#60A5FA" />
      <rect x="58" y="162" width="24" height="3" rx="1.5" fill="#DBEAFE" />
      <rect x="58" y="170" width="16" height="3" rx="1.5" fill="#DBEAFE" />
      <rect x="58" y="178" width="20" height="3" rx="1.5" fill="#DBEAFE" />
      {/* Right file */}
      <rect x="232" y="136" width="36" height="46" rx="5" fill="#818CF8" />
      <rect x="232" y="136" width="36" height="14" rx="5" fill="#6366F1" />
      <rect x="238" y="156" width="24" height="3" rx="1.5" fill="#E0E7FF" />
      <rect x="238" y="164" width="16" height="3" rx="1.5" fill="#E0E7FF" />
      <rect x="238" y="172" width="20" height="3" rx="1.5" fill="#E0E7FF" />
      {/* Floating dots */}
      <circle cx="80" cy="60" r="5" fill="#BFDBFE" />
      <circle cx="240" cy="55" r="7" fill="#C7D2FE" />
      <circle cx="60" cy="105" r="4" fill="#BAE6FD" />
      <circle cx="265" cy="100" r="4" fill="#BAE6FD" />
      {/* Sparkles */}
      <path d="M290 70 L292 76 L298 78 L292 80 L290 86 L288 80 L282 78 L288 76 Z" fill="#FCD34D" opacity="0.8"/>
      <path d="M32 88 L33.5 92 L38 93.5 L33.5 95 L32 99 L30.5 95 L26 93.5 L30.5 92 Z" fill="#FCD34D" opacity="0.6"/>
    </svg>
  );
}

function ZipFileSVG({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="4" width="28" height="34" rx="4" fill="#DBEAFE"/>
      <rect x="6" y="4" width="28" height="12" rx="4" fill="#93C5FD"/>
      <rect x="16" y="4" width="8" height="4" rx="1" fill="#60A5FA"/>
      <rect x="16" y="12" width="8" height="4" rx="1" fill="#60A5FA"/>
      <rect x="16" y="20" width="8" height="4" rx="1" fill="#93C5FD"/>
      <path d="M13 28 L27 28" stroke="#93C5FD" strokeWidth="2" strokeLinecap="round"/>
      <path d="M13 33 L27 33" stroke="#BFDBFE" strokeWidth="2" strokeLinecap="round"/>
    </svg>
  );
}

function TarFileSVG({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="6" width="28" height="32" rx="4" fill="#EDE9FE"/>
      <rect x="6" y="6" width="28" height="12" rx="4" fill="#C4B5FD"/>
      <rect x="10" y="10" width="20" height="2" rx="1" fill="#EDE9FE"/>
      <rect x="10" y="22" width="20" height="2" rx="1" fill="#C4B5FD"/>
      <rect x="10" y="27" width="14" height="2" rx="1" fill="#DDD6FE"/>
      <rect x="10" y="32" width="17" height="2" rx="1" fill="#DDD6FE"/>
    </svg>
  );
}

function GzipFileSVG({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="6" y="5" width="28" height="33" rx="4" fill="#D1FAE5"/>
      <rect x="6" y="5" width="28" height="12" rx="4" fill="#6EE7B7"/>
      <rect x="10" y="9" width="20" height="2" rx="1" fill="#D1FAE5"/>
      <path d="M14 22 Q20 18 26 22 Q20 26 14 22Z" fill="#6EE7B7"/>
      <rect x="10" y="29" width="20" height="2" rx="1" fill="#A7F3D0"/>
      <rect x="10" y="34" width="14" height="2" rx="1" fill="#A7F3D0"/>
    </svg>
  );
}

function AnalysisCompleteSVG() {
  return (
    <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <circle cx="60" cy="60" r="54" fill="#D1FAE5"/>
      <circle cx="60" cy="60" r="42" fill="#A7F3D0"/>
      <path d="M38 62 L52 76 L82 46" stroke="#059669" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="60" cy="60" r="54" stroke="#6EE7B7" strokeWidth="2" fill="none"/>
    </svg>
  );
}

function UploadConfigureIllustrationSVG({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 250" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      <ellipse cx="200" cy="200" rx="150" ry="30" fill="#F1F5F9" />
      <rect x="120" y="70" width="160" height="120" rx="12" fill="#DBEAFE" />
      <rect x="120" y="70" width="160" height="30" rx="12" fill="#93C5FD" />
      <rect x="135" y="80" width="10" height="10" rx="5" fill="#3B82F6" />
      <rect x="155" y="80" width="10" height="10" rx="5" fill="#3B82F6" />
      <rect x="175" y="80" width="10" height="10" rx="5" fill="#3B82F6" />
      <rect x="140" y="120" width="80" height="12" rx="4" fill="#60A5FA" />
      <rect x="140" y="140" width="120" height="12" rx="4" fill="#93C5FD" />
      <rect x="140" y="160" width="60" height="12" rx="4" fill="#60A5FA" />
      
      {/* Floating elements */}
      <circle cx="80" cy="120" r="15" fill="#BFDBFE" />
      <polygon points="320,80 340,110 300,110" fill="#C7D2FE" />
      <rect x="290" y="170" width="25" height="25" rx="4" fill="#BAE6FD" />
      
      {/* Settings gear */}
      <circle cx="280" cy="95" r="30" fill="#E2E8F0" opacity="0.8" />
      <path fillRule="evenodd" clipRule="evenodd" d="M280 85V80h-4v5l-5 1.5-3.5-3.5-3 3 3.5 3.5L266 280v4h4v-5l5-1.5 3.5 3.5 3-3-3.5-3.5L280 266v-4h-4v5l-5 1.5-3.5-3.5-3 3 3.5 3.5L266 280v4h4v-5l5-1.5 3.5 3.5 3-3-3.5-3.5L280 266z" fill="#94A3B8" opacity="0.3" transform="translate(14, -185) scale(0.9)"/>
      <circle cx="280" cy="95" r="12" fill="#F1F5F9" />
    </svg>
  );
}

function UploadFailedSVG() {
  return (
    <svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
      <circle cx="60" cy="60" r="54" fill="#FEE2E2"/>
      <circle cx="60" cy="60" r="42" fill="#FECACA"/>
      <path d="M42 42 L78 78M78 42 L42 78" stroke="#DC2626" strokeWidth="7" strokeLinecap="round"/>
      <circle cx="60" cy="60" r="54" stroke="#FCA5A5" strokeWidth="2" fill="none"/>
    </svg>
  );
}

export default function UploadPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState<UploadStep>('select');
  const [file, setFile] = useState<File | null>(null);
  const [projectName, setProjectName] = useState('');
  const [httpProgress, setHttpProgress] = useState(0);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // ── Upload WS ────────────────────────────────────────────────────────────
  const { progress: uploadProgress, connectionState: uploadConnState } = useUploadWebSocket({
    projectId,
    enabled: step === 'uploading',
    onDone: (phase) => {
      if (phase === 'failed') {
        setErrorMsg('Storage upload failed. Please try again.');
        setStep('error');
        toast.error('Upload to storage failed');
      } else if (phase === 'done') {
        setTimeout(() => setStep('processing'), 600);
      }
    },
  });

  const storagePercent = uploadProgress?.percent ?? 0;
  const displayProgress =
    step === 'uploading' && uploadProgress
      ? Math.min(50 + storagePercent / 2, 100)
      : httpProgress;

  const uploadPhaseLabel = uploadProgress
    ? UPLOAD_PHASES[uploadProgress.phase] ?? 'Uploading…'
    : httpProgress > 0
    ? 'Sending file to server…'
    : 'Starting upload…';

  // ── Analysis WS ──────────────────────────────────────────────────────────
  const { status: analysisStatus, connectionState } = useAnalysisWebSocket({
    projectId,
    enabled: step === 'processing',
    onComplete: (s) => {
      if (s.status === 'completed') {
        setStep('done');
        toast.success('Analysis complete!');
        setTimeout(() => navigate(`/projects/${projectId}`), 1800);
      } else if (s.status === 'failed') {
        setErrorMsg(s.error_message || 'Analysis failed after upload');
        setStep('error');
        toast.error('Analysis failed');
      }
    },
  });

  // ── Dropzone ─────────────────────────────────────────────────────────────
  const onDrop = useCallback(
    (accepted: File[]) => {
      if (accepted.length === 0) return;
      const f = accepted[0];
      setFile(f);
      if (!projectName) {
        setProjectName(f.name.replace(/\.(zip|tar\.gz|tgz)$/i, ''));
      }
      setStep('configure');
    },
    [projectName],
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/zip': ['.zip'],
      'application/x-zip-compressed': ['.zip'],
      'application/gzip': ['.gz', '.tgz'],
      'application/x-tar': ['.tar'],
    },
    maxFiles: 1,
    maxSize: 2048 * 1024 * 1024,
    onDropRejected: (rejections) => {
      const err = rejections[0]?.errors[0];
      if (err?.code === 'file-too-large') toast.error('File too large (max 2 GB)');
      else if (err?.code === 'file-invalid-type') toast.error('Only ZIP archives are supported');
      else toast.error('Invalid file');
    },
  });

  // ── Upload handler ────────────────────────────────────────────────────────
  const handleUpload = async () => {
    if (!file || !projectName.trim()) {
      toast.error('Please provide a project name');
      return;
    }
    setHttpProgress(0);
    setStep('uploading');
    try {
      const result = await api.quickUpload(
        projectName.trim(),
        file,
        (p) => setHttpProgress(Math.min(p, 50)),
      );
      setHttpProgress(50);
      setProjectId(result.project_id);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.detail || 'Upload failed');
      setStep('error');
      toast.error('Upload failed');
    }
  };

  const reset = () => {
    setStep('select');
    setFile(null);
    setProjectName('');
    setHttpProgress(0);
    setProjectId(null);
    setErrorMsg('');
  };

  return (
    <div className="animate-fade-in max-w-5xl mx-auto">
      <div className="mb-5">
        <h1 className="text-xl font-bold text-neutral-900 dark:text-white tracking-tight">Upload Code</h1>
        <p className="text-neutral-400 text-sm mt-0.5">Upload a ZIP archive of your codebase for AI-powered analysis</p>
      </div>

      <AnimatePresence mode="wait">

        {/* ─── Step 1: Select ─── */}
        {step === 'select' && (
          <motion.div key="select" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div className="bg-white dark:bg-dark-card rounded-xl border border-neutral-100 dark:border-dark-border shadow-sm overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-5 min-h-[420px]">

                {/* Left: Dropzone */}
                <div className="lg:col-span-3 p-5 lg:p-8">
                  <div
                    {...getRootProps()}
                    className={`h-full flex flex-col items-center justify-center rounded-xl border-2 border-dashed transition-all duration-150 cursor-pointer ${
                      isDragActive
                        ? 'border-neutral-400 dark:border-neutral-500 bg-neutral-50 dark:bg-dark-hover scale-[1.01]'
                        : 'border-neutral-200 dark:border-dark-border hover:border-neutral-300 dark:hover:border-neutral-600 hover:bg-neutral-50/50 dark:hover:bg-dark-hover/50'
                    } p-5 lg:p-6`}
                  >
                    <input {...getInputProps()} />

                    <div className="w-64 h-44 mb-4">
                      <UploadIllustrationSVG />
                    </div>

                    {isDragActive ? (
                      <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="text-center">
                        <p className="text-xl font-semibold text-primary-600 mb-1">Drop your file here</p>
                        <p className="text-sm text-primary-400">Release to upload</p>
                      </motion.div>
                    ) : (
                      <div className="text-center">
                        <p className="text-xl font-semibold text-neutral-900 dark:text-white mb-2">Drag & drop your archive here</p>
                        <p className="text-neutral-500 dark:text-neutral-400 mb-5">
                          or <span className="text-primary-600 font-medium hover:text-primary-700">browse files</span>
                        </p>
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-neutral-100 dark:bg-neutral-800 text-xs text-neutral-500 dark:text-neutral-400">
                          <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                            <path d="M10 2a8 8 0 100 16A8 8 0 0010 2zM5.5 9.5a.5.5 0 000 1h9a.5.5 0 000-1h-9z"/>
                          </svg>
                          ZIP, TAR.GZ supported · Max 2 GB
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Info panel */}
                <div className="lg:col-span-2 bg-neutral-50/70 dark:bg-neutral-900/70 border-t lg:border-t-0 lg:border-l border-neutral-100 dark:border-neutral-800 p-6 flex flex-col gap-6">

                  {/* Supported formats */}
                  <div>
                    <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-3">Supported Formats</h3>
                    <div className="space-y-2.5">
                      {[
                        { svg: <ZipFileSVG className="w-9 h-9" />, label: 'ZIP Archive', ext: '.zip' },
                        { svg: <GzipFileSVG className="w-9 h-9" />, label: 'GZIP Archive', ext: '.tar.gz / .tgz' },
                        { svg: <TarFileSVG className="w-9 h-9" />, label: 'TAR Archive', ext: '.tar' },
                      ].map(({ svg, label, ext }) => (
                        <div key={label} className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-dark-card border border-neutral-100 dark:border-neutral-800 hover:border-neutral-200 dark:border-neutral-700 transition-colors">
                          {svg}
                          <div>
                            <p className="text-sm font-semibold text-neutral-800 dark:text-neutral-200">{label}</p>
                            <p className="text-xs text-neutral-400 dark:text-neutral-500">{ext}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Languages */}
                  <div className="pt-4 border-t border-neutral-200 dark:border-neutral-700">
                    <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-3">Supported Languages</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {['Python', 'TypeScript', 'JavaScript', 'Java', 'C#', 'Go', 'Rust', 'C++'].map((lang) => (
                        <span key={lang} className="px-2 py-1 rounded-md bg-white dark:bg-dark-card border border-neutral-200 dark:border-neutral-700 text-xs text-neutral-600 dark:text-neutral-400 font-medium">{lang}</span>
                      ))}
                      <span
                        className="px-2 py-1 rounded-md bg-primary-50 border border-primary-100 text-xs text-primary-600 font-medium cursor-help"
                        title="Ruby, PHP, Swift, Kotlin, Scala, Dart, R, Perl, Lua, Haskell, Elixir, F#, COBOL, Fortran, Shell/Bash, PowerShell, SQL, HTML/CSS, SCSS/LESS, React, Angular, Vue, Svelte, Next.js, Django, Flask, FastAPI, Spring Boot, .NET, Node.js, Express, NestJS, Terraform, Bicep, Docker, GraphQL, Protocol Buffers"
                      >
                        +40 more
                      </span>
                    </div>
                  </div>

                  {/* What happens next */}
                  <div className="pt-4 border-t border-neutral-200 dark:border-neutral-700">
                    <h3 className="text-xs font-semibold text-neutral-500 dark:text-neutral-400 uppercase tracking-wider mb-3">What happens next</h3>
                    <div className="space-y-2">
                      {[
                        { icon: '🔍', text: 'Code structure parsed' },
                        { icon: '🛡️', text: 'Security scan & quality check' },
                        { icon: '☁️', text: 'Cloud-readiness assessment' },
                        { icon: '📊', text: 'Full report generated' },
                      ].map(({ icon, text }) => (
                        <div key={text} className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
                          <span className="text-base leading-none">{icon}</span>
                          <span>{text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ─── Step 2: Configure ─── */}
        {step === 'configure' && file && (
          <motion.div key="configure" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-5">
            <div className="flex justify-center mb-6">
              <UploadConfigureIllustrationSVG className="w-full max-w-sm h-auto opacity-90" />
            </div>

            {/* File card */}
            <div className="bg-white dark:bg-dark-card rounded-2xl border border-neutral-200/60 dark:border-neutral-700/60 shadow-lg shadow-neutral-200/30 dark:shadow-neutral-900/30 p-5 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 flex-shrink-0">
                  <ZipFileSVG className="w-14 h-14" />
                </div>
                <div>
                  <p className="font-semibold text-neutral-900 dark:text-white truncate max-w-xs">{file.name}</p>
                  <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB · Ready to upload
                  </p>
                </div>
              </div>
              <button onClick={reset} className="p-2.5 text-neutral-400 dark:text-neutral-500 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>

            {/* Project name */}
            <div className="bg-white dark:bg-dark-card rounded-2xl border border-neutral-200/60 dark:border-neutral-700/60 shadow-lg shadow-neutral-200/30 dark:shadow-neutral-900/30 p-6">
              <label className="block text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-2">
                Project Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="My Awesome Project"
                className="input"
                onKeyDown={(e) => e.key === 'Enter' && projectName.trim() && handleUpload()}
                autoFocus
              />
              <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-2">Give your project a descriptive name to identify it later.</p>
            </div>

            <div className="flex items-center gap-3">
              <button onClick={reset} className="btn-secondary">Back</button>
              <button
                onClick={handleUpload}
                disabled={!projectName.trim()}
                className="btn-primary flex items-center gap-2 flex-1 justify-center"
              >
                <ArrowUpTrayIcon className="w-5 h-5" />
                Upload & Analyze
              </button>
            </div>
          </motion.div>
        )}

        {/* ─── Step 3: Uploading ─── */}
        {step === 'uploading' && (
          <motion.div key="uploading" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div className="bg-white dark:bg-dark-card rounded-2xl border border-neutral-200/60 dark:border-neutral-700/60 shadow-lg shadow-neutral-200/30 dark:shadow-neutral-900/30 p-10 lg:p-14 text-center">
              <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-primary-50 flex items-center justify-center">
                <CloudArrowUpIcon className="w-12 h-12 text-primary-600 animate-bounce" />
              </div>
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-white mb-1">
                {displayProgress >= 100 ? 'Upload Complete' : 'Uploading…'}
              </h2>
              <p className="text-neutral-500 dark:text-neutral-400 text-sm mb-8">{file?.name}</p>

              <div className="max-w-md mx-auto">
                <div className="flex justify-between text-sm mb-2.5">
                  <span className="text-neutral-600 dark:text-neutral-400 font-medium truncate pr-4">{uploadPhaseLabel}</span>
                  <span className="font-bold text-primary-600">{Math.round(displayProgress)}%</span>
                </div>
                <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden relative">
                  {displayProgress === 0 && (
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-primary-400 to-transparent"
                      animate={{ x: ['-100%', '200%'] }}
                      transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  )}
                  {displayProgress > 0 && (
                    <motion.div
                      className={`h-full rounded-full ${displayProgress <= 50 ? 'bg-gradient-to-r from-primary-400 to-primary-500' : 'bg-gradient-to-r from-primary-500 to-emerald-500'}`}
                      initial={{ width: 0 }}
                      animate={{ width: `${displayProgress}%` }}
                      transition={{ duration: 0.4, ease: 'easeOut' }}
                    />
                  )}
                </div>
                <div className="flex justify-between text-xs text-neutral-400 dark:text-neutral-500 mt-2 px-0.5">
                  <span className={displayProgress >= 50 ? 'text-primary-600 font-medium' : ''}>Network</span>
                  <span className="w-px h-3 bg-neutral-200 dark:bg-neutral-700 self-center" />
                  <span className={displayProgress > 50 ? 'text-emerald-600 font-medium' : ''}>Cloud Storage</span>
                </div>

                {uploadConnState !== 'idle' && (
                  <div className="mt-4 inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full border border-green-200 bg-green-50 text-green-700">
                    {uploadConnState === 'live' ? (
                      <><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /><SignalIcon className="w-3.5 h-3.5" /> Live storage stream</>
                    ) : uploadConnState === 'fallback' ? (
                      <><WifiIcon className="w-3.5 h-3.5 text-blue-500" /><span className="text-blue-700">Syncing…</span></>
                    ) : (
                      <><ArrowPathIcon className="w-3.5 h-3.5 animate-spin" /> Connecting…</>
                    )}
                  </div>
                )}

                {uploadProgress && uploadProgress.totalBytes > 0 && (
                  <p className="text-xs text-neutral-400 dark:text-neutral-500 mt-2">
                    {(uploadProgress.bytesDone / 1024 / 1024).toFixed(1)} MB / {(uploadProgress.totalBytes / 1024 / 1024).toFixed(1)} MB
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ─── Step 4: Processing ─── */}
        {step === 'processing' && (
          <motion.div key="processing" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
            <div className="bg-white dark:bg-dark-card rounded-2xl border border-neutral-200/60 dark:border-neutral-700/60 shadow-lg shadow-neutral-200/30 dark:shadow-neutral-900/30 overflow-hidden">
              <div className="px-8 pt-8 pb-6 text-center border-b border-neutral-100 dark:border-neutral-800">
                <div className="w-20 h-20 mx-auto mb-5 rounded-2xl bg-primary-50 flex items-center justify-center">
                  <ArrowPathIcon className="w-10 h-10 text-primary-600 animate-spin" />
                </div>
                <h2 className="text-2xl font-bold text-neutral-900 dark:text-white mb-1">Analysing Code</h2>
                <p className="text-neutral-500 dark:text-neutral-400 text-sm mb-3">{projectName}</p>
                <div className="inline-flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full border border-green-200 bg-green-50 text-green-700">
                  {connectionState === 'live' ? (
                    <><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /><SignalIcon className="w-3.5 h-3.5" /> Live WebSocket</>
                  ) : connectionState === 'fallback' ? (
                    <><span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" /><WifiIcon className="w-3.5 h-3.5 text-blue-600" /><span className="text-blue-700">Polling</span></>
                  ) : (
                    <><ArrowPathIcon className="w-3.5 h-3.5 animate-spin" /> Connecting…</>
                  )}
                </div>
              </div>

              <div className="px-8 py-5">
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-neutral-600 dark:text-neutral-400 font-medium truncate pr-4">
                    {analysisStatus?.current_step ?? 'Connecting to analysis stream…'}
                  </span>
                  <span className="font-bold text-primary-600 flex-shrink-0">
                    {analysisStatus ? `${Math.round(analysisStatus.progress)}%` : '—'}
                  </span>
                </div>
                <div className="h-3 bg-neutral-100 dark:bg-neutral-800 rounded-full overflow-hidden relative">
                  {!analysisStatus && (
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-primary-400 to-transparent"
                      animate={{ x: ['-100%', '200%'] }}
                      transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  )}
                  {analysisStatus && (
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-primary-500 to-primary-600"
                      initial={{ width: 0 }}
                      animate={{ width: `${analysisStatus.progress}%` }}
                      transition={{ duration: 0.6, ease: 'easeOut' }}
                    />
                  )}
                </div>
              </div>

              <div className="px-8 pb-8">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ANALYSIS_STEPS.map((stepLabel, i) => {
                    const pct = ((i + 1) / ANALYSIS_STEPS.length) * 100;
                    const done = (analysisStatus?.progress ?? 0) >= pct;
                    const active =
                      (analysisStatus?.progress ?? 0) >= (i / ANALYSIS_STEPS.length) * 100 &&
                      (analysisStatus?.progress ?? 0) < pct;
                    return (
                      <div
                        key={stepLabel}
                        className={`flex items-center gap-2 text-xs rounded-lg px-3 py-2 transition-colors ${
                          done ? 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400' : active ? 'bg-primary-50 dark:bg-primary-800/20 text-primary-700 dark:text-primary-300 animate-pulse' : 'bg-neutral-50 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500'
                        }`}
                      >
                        {done ? (
                          <CheckCircleIcon className="w-4 h-4 flex-shrink-0" />
                        ) : active ? (
                          <ArrowPathIcon className="w-4 h-4 flex-shrink-0 animate-spin" />
                        ) : (
                          <span className="w-4 h-4 flex-shrink-0 rounded-full border border-current opacity-40" />
                        )}
                        <span className="truncate">{stepLabel}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-6 flex justify-center">
                  <button onClick={() => navigate(`/projects/${projectId}`)} className="btn-secondary inline-flex items-center gap-2 text-sm">
                    Open Project Page <ArrowRightIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ─── Step 5: Done ─── */}
        {step === 'done' && (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <div className="bg-white dark:bg-dark-card rounded-2xl border border-neutral-200/60 dark:border-neutral-700/60 shadow-lg shadow-neutral-200/30 dark:shadow-neutral-900/30 p-10 text-center">
              <div className="w-28 h-28 mx-auto mb-6">
                <AnalysisCompleteSVG />
              </div>
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">Analysis Complete!</h2>
              <p className="text-neutral-500 dark:text-neutral-400 mb-4 max-w-md mx-auto">Your code has been analysed. Redirecting to the project report…</p>
              <div className="flex items-center justify-center gap-2 text-sm text-primary-600 mb-8">
                <ArrowPathIcon className="w-4 h-4 animate-spin" />
                <span>Redirecting…</span>
              </div>
              <div className="flex items-center justify-center gap-3">
                <button onClick={reset} className="btn-secondary">Upload Another</button>
                <button onClick={() => navigate(`/projects/${projectId}`)} className="btn-primary inline-flex items-center gap-2">
                  View Project <ArrowRightIcon className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}

        {/* ─── Step 6: Error ─── */}
        {step === 'error' && (
          <motion.div key="error" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <div className="bg-white dark:bg-dark-card rounded-2xl border border-neutral-200/60 dark:border-neutral-700/60 shadow-lg shadow-neutral-200/30 dark:shadow-neutral-900/30 p-10 text-center">
              <div className="w-28 h-28 mx-auto mb-6">
                <UploadFailedSVG />
              </div>
              <h2 className="text-2xl font-bold text-neutral-900 dark:text-white mb-2">
                {projectId ? 'Analysis Failed' : 'Upload Failed'}
              </h2>
              <p className="text-red-500 mb-8 max-w-md mx-auto">{errorMsg || 'An unexpected error occurred.'}</p>
              <div className="flex items-center justify-center gap-3">
                {projectId && (
                  <button onClick={() => navigate(`/projects/${projectId}`)} className="btn-secondary inline-flex items-center gap-2">
                    View Project <ArrowRightIcon className="w-4 h-4" />
                  </button>
                )}
                <button onClick={reset} className="btn-primary inline-flex items-center gap-2">
                  <ArrowPathIcon className="w-4 h-4" /> Try Again
                </button>
              </div>
            </div>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}