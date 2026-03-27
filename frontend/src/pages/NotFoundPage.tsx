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
        <ExclamationTriangleIcon className="w-12 h-12 text-surface-300 mx-auto mb-3" />
        <h1 className="text-3xl font-bold text-surface-900 mb-1.5">404</h1>
        <p className="text-surface-500 mb-5 text-sm">The page you're looking for doesn't exist.</p>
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
