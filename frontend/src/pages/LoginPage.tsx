/**
 * Login page with split-screen design
 */
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMsal } from '@azure/msal-react';
import { useAuthStore } from '@/store';
import toast from 'react-hot-toast';
import loginBackground from '@/assets/login/Gemini_Generated_Image_2z65gf2z65gf2z65-ezremove.png';
import applicationIcon from '@/assets/login/ct-logo.png';
import { loginRequest } from '@/auth/msalConfig';

const IS_DEV = import.meta.env.DEV;

function MicrosoftIcon({ className }: { readonly className?: string }) {
  return (
    <svg className={className} viewBox="0 0 21 21" xmlns="http://www.w3.org/2000/svg">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

export default function LoginPage() {
  const [email, setEmail] = useState('developer@example.com');
  const [name, setName] = useState('Dev User');
  const [role, setRole] = useState('admin');
  const [msalLoading, setMsalLoading] = useState(false);
  const { login, loginWithMicrosoft, isLoading, isAuthenticated } = useAuthStore();
  const { instance } = useMsal();
  const navigate = useNavigate();

  // Stable refs so the effect never needs to re-run due to reference changes
  const loginWithMicrosoftRef = useRef(loginWithMicrosoft);
  const navigateRef = useRef(navigate);
  useEffect(() => { loginWithMicrosoftRef.current = loginWithMicrosoft; }, [loginWithMicrosoft]);
  useEffect(() => { navigateRef.current = navigate; }, [navigate]);

  // Process the redirect response exactly once after MSAL redirects back.
  // Runs only on mount (empty deps) — instance is stable after initialize().
  useEffect(() => {
    instance
      .handleRedirectPromise()
      .then(async (result) => {
        if (!result) return; // normal page load, not a redirect callback

        // idToken → correct aud (clientId), validated by our backend
        // accessToken → Graph token (aud=00000003), only used for profile photo
        const idToken = result.idToken;
        if (!idToken) {
          toast.error('Microsoft sign-in failed: no id_token returned.');
          return;
        }

        setMsalLoading(true);
        try {
          await loginWithMicrosoftRef.current(idToken, result.accessToken ?? null);
          toast.success(`Welcome, ${result.account?.name ?? result.account?.username ?? 'User'}!`);
          navigateRef.current('/dashboard');
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          toast.error(`Sign-in failed: ${msg}`);
        } finally {
          setMsalLoading(false);
        }
      })
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.includes('user_cancelled')) {
          toast.error('Microsoft sign-in failed. Please try again.');
        }
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance]); // instance is stable — effect runs once

  if (isAuthenticated) {
    navigate('/dashboard');
    return null;
  }

  const handleMicrosoftLogin = () => {
    setMsalLoading(true);
    // loginRedirect navigates away; no return value to await.
    instance.loginRedirect(loginRequest).catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('user_cancelled')) {
        toast.error('Microsoft sign-in failed. Please try again.');
      }
      setMsalLoading(false);
    });
  };

  const handleDevSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await login(email, name, role);
      toast.success('Welcome back!');
      navigate('/dashboard');
    } catch {
      toast.error('Login failed. Please try again.');
    }
  };

  return (
    <div className="h-screen w-full flex overflow-hidden">
      {/* Left Panel */}
      <div
        className="hidden lg:flex lg:w-1/2 xl:w-[55%] h-full relative bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url(${loginBackground})` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-black/80 via-black/50 to-transparent" />
        <div className="relative z-10 flex flex-col justify-center px-12 xl:px-20">
          <div className="flex items-center gap-3 mb-5">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-transparent">
              <img className="w-12 h-12" src={applicationIcon} />
            </div>
            <div>
              <h1 className="text-3xl xl:text-4xl font-semibold text-white tracking-tight">
                Insider
              </h1>
              <p className="text-neutral-400 text-sm font-medium mt-0.5">
                AI Assessment Platform
              </p>
            </div>
          </div>
          <p className="text-neutral-300 text-lg max-w-md leading-relaxed">
            AI-powered code intelligence for faster, smarter engineering.
            From review to transformation — all in one platform.
          </p>
        </div>
      </div>

      {/* Right Panel */}
      <div className="w-full lg:w-1/2 xl:w-[45%] h-full flex items-center justify-center bg-[#0a0a0a] p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-md animate-slide-up max-h-[90vh] overflow-y-auto">

          {/* Mobile Logo */}
          <div className="lg:hidden text-center mb-6">
            <div className="inline-flex items-center justify-center w-10 h-10 bg-transparent">
              <img className="w-8 h-8" src={applicationIcon} />
            </div>
            <h1 className="text-xl font-semibold text-white">Insider</h1>
            <p className="text-neutral-500 text-sm">AI Assessment Platform</p>
          </div>

          <div className="bg-neutral-900/80 backdrop-blur-xl rounded-xl border border-neutral-800 shadow-2xl shadow-black/30 p-5 sm:p-6">

            {/* Microsoft Sign In Button */}
            <button
              type="button"
              onClick={handleMicrosoftLogin}
              disabled={msalLoading || isLoading}
              className="w-full flex items-center justify-center gap-3 bg-white hover:bg-neutral-100 text-black font-medium py-2.5 px-4 rounded-lg transition-all duration-200 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-white/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {msalLoading ? (
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-black border-t-transparent" />
              ) : (
                <MicrosoftIcon className="w-4 h-4" />
              )}
              {msalLoading ? 'Signing in...' : 'Sign in with Microsoft'}
            </button>

            {/* Dev-only email login */}
            {IS_DEV && (
              <>
                <div className="relative my-4">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-neutral-800" />
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className="px-3 bg-neutral-900/80 text-neutral-500 text-xs">Dev mode only</span>
                  </div>
                </div>

                <form onSubmit={handleDevSubmit} className="space-y-3">
                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-neutral-400 mb-1">Email</label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block w-full rounded-lg border border-neutral-700 bg-neutral-900/50 px-3.5 py-2 text-white placeholder-neutral-600 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-white/10 transition-all duration-200"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-neutral-400 mb-1">Name</label>
                    <input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="block w-full rounded-lg border border-neutral-700 bg-neutral-900/50 px-3.5 py-2 text-white placeholder-neutral-600 focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-white/10 transition-all duration-200"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="role" className="block text-sm font-medium text-neutral-400 mb-1">Role</label>
                    <select
                      id="role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="block w-full rounded-lg border border-neutral-700 bg-neutral-900/50 px-3.5 py-2 text-white focus:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-white/10 transition-all duration-200"
                    >
                      <option value="admin" className="bg-neutral-900">Admin</option>
                      <option value="developer" className="bg-neutral-900">Developer</option>
                      <option value="viewer" className="bg-neutral-900">Viewer</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 bg-white hover:bg-neutral-100 text-black font-medium py-2 px-4 rounded-lg transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <><div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-black border-t-transparent" />Signing in...</>
                    ) : 'Login (Dev)'}
                  </button>
                </form>
              </>
            )}

            <div className="mt-4 pt-4 border-t border-neutral-800">
              <p className="text-xs text-neutral-500 text-center leading-relaxed">
                Sign in with your Microsoft / Azure Entra ID account.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
