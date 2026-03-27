/**
 * 404 Not Found page
 */
import { useNavigate } from 'react-router-dom';
import { ExclamationTriangleIcon } from '@heroicons/react/24/outline';

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="text-center">
        <ExclamationTriangleIcon className="w-12 h-12 text-neutral-200 dark:text-neutral-700 mx-auto mb-3" />
        <h1 className="text-3xl font-bold text-neutral-900 dark:text-white mb-1.5">404</h1>
        <p className="text-sm text-neutral-400 mb-5">The page you're looking for doesn't exist.</p>
        <div className="flex gap-2.5 justify-center">
          <button onClick={() => navigate(-1)} className="btn-secondary">
            Go Back
          </button>
          <button onClick={() => navigate('/dashboard')} className="btn-primary">
            Dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
