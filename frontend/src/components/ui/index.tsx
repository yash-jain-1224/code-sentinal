/**
 * Reusable loading spinner component.
 */
export function Spinner({ size = 'md', className = '' }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizes = {
    sm: 'h-3.5 w-3.5 border-[1.5px]',
    md: 'h-6 w-6 border-2',
    lg: 'h-10 w-10 border-[3px]',
  };

  return (
    <div
      className={`animate-spin rounded-full border-surface-900 border-t-transparent dark:border-surface-0 dark:border-t-transparent ${sizes[size]} ${className}`}
    />
  );
}

/**
 * Full page or section loading state with skeleton option.
 */
export function LoadingState({ message }: { message?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 gap-3">
      <Spinner size="lg" />
      {message && <p className="text-sm text-surface-500">{message}</p>}
    </div>
  );
}

/**
 * Skeleton loader block for loading states.
 */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

/**
 * Empty state with icon, title, description, and optional action.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card p-10 text-center">
      <Icon className="w-10 h-10 text-surface-300 mx-auto mb-3" />
      <h3 className="text-lg font-medium text-surface-900 mb-1.5">{title}</h3>
      <p className="text-surface-500 mb-4 max-w-md mx-auto text-sm">{description}</p>
      {action}
    </div>
  );
}

/**
 * Error fallback UI.
 */
export function ErrorFallback({ title = 'Something went wrong', message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  return (
    <div className="card p-10 text-center">
      <div className="w-10 h-10 mx-auto mb-3 rounded-lg bg-red-50 dark:bg-red-900/20 flex items-center justify-center">
        <svg className="w-5 h-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
      </div>
      <h3 className="text-lg font-medium text-surface-900 mb-1">{title}</h3>
      {message && <p className="text-sm text-surface-500 mb-4">{message}</p>}
      {onRetry && (
        <button onClick={onRetry} className="btn-secondary text-sm">
          Try Again
        </button>
      )}
    </div>
  );
}

/**
 * Progress bar component.
 */
export function ProgressBar({
  value,
  max = 100,
  color = 'primary',
  showLabel = false,
}: {
  value: number;
  max?: number;
  color?: 'primary' | 'green' | 'yellow' | 'red';
  showLabel?: boolean;
}) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  const colorMap = {
    primary: 'bg-surface-900 dark:bg-surface-0',
    green: 'bg-green-500',
    yellow: 'bg-amber-500',
    red: 'bg-red-500',
  };

  return (
    <div className="w-full">
      <div className="h-1.5 bg-surface-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${colorMap[color]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      {showLabel && (
        <p className="text-xs text-surface-500 mt-1 text-right">{pct}%</p>
      )}
    </div>
  );
}

/**
 * Score badge with color-coded display.
 */
export function ScoreBadge({ score, label }: { score: number | null; label?: string }) {
  if (score === null) {
    return (
      <div className="text-center">
        <div className="text-2xl font-bold text-surface-300">—</div>
        {label && <div className="text-xs text-surface-400">{label}</div>}
      </div>
    );
  }

  const rounded = Math.round(score);
  const color =
    rounded >= 70
      ? 'text-green-600 dark:text-green-400'
      : rounded >= 40
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-red-600 dark:text-red-400';

  return (
    <div className="text-center">
      <div className={`text-2xl font-bold ${color}`}>{rounded}</div>
      {label && <div className="text-xs text-surface-500">{label}</div>}
    </div>
  );
}

/**
 * Confirmation modal — polished, animated, with icon variants.
 * Pass `loading` to show a spinner on the confirm button while the action runs.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'danger',
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  /** Show a spinner on the confirm button and block all interactions. */
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  const isDanger = variant === 'danger';

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop — blocked while loading */}
      <div
        className={`absolute inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm transition-opacity ${loading ? 'cursor-not-allowed' : ''}`}
        onClick={loading ? undefined : onCancel}
      />

      {/* Dialog */}
      <div className="relative bg-surface-0 rounded-xl shadow-lg w-full max-w-md overflow-hidden animate-scale-in border border-surface-200">
        {/* Top accent bar — animated shimmer while loading */}
        <div className={`h-1 w-full ${isDanger ? 'bg-red-500' : 'bg-surface-900'} ${loading ? 'animate-pulse' : ''}`} />

        <div className="p-5">
          {/* Icon */}
          <div className={`w-11 h-11 mx-auto mb-3 rounded-lg flex items-center justify-center ${isDanger ? 'bg-red-50 dark:bg-red-900/20' : 'bg-surface-100'}`}>
            {loading ? (
              /* Spinner replaces icon while action is in flight */
              <svg
                className={`w-5 h-5 animate-spin ${isDanger ? 'text-red-500' : 'text-surface-900'}`}
                viewBox="0 0 24 24" fill="none"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : isDanger ? (
              <svg className="w-5 h-5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
            ) : (
              <svg className="w-5 h-5 text-surface-900" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            )}
          </div>

          {/* Text */}
          <h3 className="text-lg font-semibold text-surface-900 text-center mb-1.5">{title}</h3>
          <p className={`text-sm text-center leading-relaxed mb-5 ${loading ? 'text-surface-400' : 'text-surface-500'}`}>
            {loading ? 'Please wait…' : message}
          </p>

          {/* Actions */}
          <div className="flex gap-2.5">
            <button
              onClick={onCancel}
              disabled={loading}
              className="flex-1 px-4 py-2 rounded-lg border border-surface-200 text-sm font-medium text-surface-700 hover:bg-surface-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {cancelLabel}
            </button>
            <button
              onClick={onConfirm}
              disabled={loading}
              className={`flex-1 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors flex items-center justify-center gap-2 disabled:cursor-not-allowed ${
                isDanger
                  ? 'bg-red-600 hover:bg-red-700 active:bg-red-800 disabled:bg-red-400'
                  : 'bg-surface-900 hover:bg-surface-800 disabled:bg-surface-400'
              }`}
            >
              {loading && (
                <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              )}
              {loading ? 'Working…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Freepik-style SVG Illustrations ──────────────────────────────────────────

/** Empty folder illustration — used for "no data" empty states */
export function IllustrationEmpty({ className = 'w-48 h-48' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Shadow */}
      <ellipse cx="100" cy="178" rx="52" ry="8" fill="#E2E8F0" />
      {/* Folder back */}
      <rect x="28" y="72" width="144" height="98" rx="10" fill="#CBD5E1" />
      {/* Folder tab */}
      <path d="M28 72 Q28 60 38 60 H82 Q88 60 91 66 L97 78 H28 V72Z" fill="#94A3B8" />
      {/* Folder front */}
      <rect x="28" y="78" width="144" height="92" rx="10" fill="#E2E8F0" />
      {/* Folder shine */}
      <rect x="36" y="86" width="48" height="6" rx="3" fill="white" fillOpacity="0.5" />
      {/* Empty papers sticking out */}
      <rect x="68" y="54" width="36" height="46" rx="4" fill="white" stroke="#CBD5E1" strokeWidth="1.5" transform="rotate(-8 86 77)" />
      <rect x="74" y="52" width="36" height="46" rx="4" fill="white" stroke="#CBD5E1" strokeWidth="1.5" transform="rotate(4 92 75)" />
      {/* Magnifier */}
      <circle cx="134" cy="118" r="22" fill="white" stroke="#94A3B8" strokeWidth="3" />
      <circle cx="134" cy="118" r="14" fill="#F1F5F9" />
      <path d="M151 135 L163 147" stroke="#94A3B8" strokeWidth="4" strokeLinecap="round" />
      {/* Question mark */}
      <text x="128" y="124" fontFamily="system-ui" fontSize="16" fontWeight="700" fill="#94A3B8">?</text>
    </svg>
  );
}

/** Error / warning illustration */
export function IllustrationError({ className = 'w-48 h-48' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Shadow */}
      <ellipse cx="100" cy="178" rx="52" ry="8" fill="#FEE2E2" />
      {/* Triangle */}
      <path d="M100 30 L176 158 H24 Z" fill="#FEF2F2" stroke="#FECACA" strokeWidth="3" strokeLinejoin="round" />
      <path d="M100 38 L170 156 H30 Z" fill="#FFF7F7" />
      {/* Exclamation bar */}
      <rect x="95" y="76" width="10" height="44" rx="5" fill="#F87171" />
      {/* Exclamation dot */}
      <circle cx="100" cy="134" r="6" fill="#F87171" />
      {/* Stars / sparks */}
      <circle cx="52" cy="52" r="4" fill="#FCA5A5" opacity="0.6" />
      <circle cx="148" cy="44" r="3" fill="#FCA5A5" opacity="0.5" />
      <circle cx="164" cy="92" r="3" fill="#FCA5A5" opacity="0.4" />
      <circle cx="36" cy="108" r="2.5" fill="#FCA5A5" opacity="0.4" />
    </svg>
  );
}

/** No security issues / success illustration */
export function IllustrationSuccess({ className = 'w-48 h-48' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Shadow */}
      <ellipse cx="100" cy="178" rx="52" ry="8" fill="#D1FAE5" />
      {/* Shield */}
      <path d="M100 24 L164 52 V108 C164 144 100 172 100 172 C100 172 36 144 36 108 V52 Z" fill="#D1FAE5" stroke="#6EE7B7" strokeWidth="3" />
      <path d="M100 36 L152 60 V110 C152 138 100 160 100 160 C100 160 48 138 48 110 V60 Z" fill="#ECFDF5" />
      {/* Checkmark */}
      <path d="M72 100 L90 118 L130 80" stroke="#10B981" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      {/* Sparkles */}
      <circle cx="164" cy="56" r="5" fill="#6EE7B7" opacity="0.6" />
      <circle cx="36" cy="72" r="4" fill="#6EE7B7" opacity="0.5" />
      <circle cx="168" cy="100" r="3" fill="#A7F3D0" opacity="0.6" />
    </svg>
  );
}

/** No data / chart empty illustration */
export function IllustrationNoData({ className = 'w-48 h-48' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Shadow */}
      <ellipse cx="100" cy="178" rx="52" ry="8" fill="#E2E8F0" />
      {/* Chart background */}
      <rect x="30" y="50" width="140" height="118" rx="10" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="2" />
      {/* Grid lines */}
      <line x1="30" y1="105" x2="170" y2="105" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="4 4" />
      <line x1="30" y1="130" x2="170" y2="130" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="4 4" />
      <line x1="30" y1="80" x2="170" y2="80" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="4 4" />
      {/* Bars (empty/gray) */}
      <rect x="50" y="120" width="18" height="28" rx="3" fill="#E2E8F0" />
      <rect x="80" y="110" width="18" height="38" rx="3" fill="#E2E8F0" />
      <rect x="110" y="126" width="18" height="22" rx="3" fill="#E2E8F0" />
      <rect x="140" y="116" width="18" height="32" rx="3" fill="#E2E8F0" />
      {/* X axis */}
      <line x1="30" y1="152" x2="170" y2="152" stroke="#CBD5E1" strokeWidth="2" />
      {/* No data badge */}
      <circle cx="100" cy="72" r="18" fill="white" stroke="#E2E8F0" strokeWidth="2" />
      <text x="92" y="78" fontFamily="system-ui" fontSize="18" fill="#94A3B8">∅</text>
    </svg>
  );
}

/** Security / lock illustration */
export function IllustrationSecurity({ className = 'w-48 h-48' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Shadow */}
      <ellipse cx="100" cy="178" rx="52" ry="8" fill="#FEF9C3" />
      {/* Lock body */}
      <rect x="56" y="96" width="88" height="72" rx="12" fill="#FEF3C7" stroke="#FDE68A" strokeWidth="2" />
      {/* Lock shackle */}
      <path d="M72 96 V72 A28 28 0 0 1 128 72 V96" stroke="#FDE68A" strokeWidth="8" strokeLinecap="round" fill="none" />
      {/* Keyhole */}
      <circle cx="100" cy="130" r="10" fill="white" stroke="#FCD34D" strokeWidth="2" />
      <rect x="96" y="136" width="8" height="14" rx="2" fill="white" stroke="#FCD34D" strokeWidth="2" />
      {/* Stars */}
      <circle cx="50" cy="62" r="4" fill="#FDE68A" opacity="0.7" />
      <circle cx="150" cy="58" r="3" fill="#FDE68A" opacity="0.6" />
      <circle cx="164" cy="104" r="3" fill="#FDE68A" opacity="0.5" />
    </svg>
  );
}
