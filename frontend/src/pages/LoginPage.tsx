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
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900/80 via-slate-900/60 to-transparent" />
        <div className="relative z-10 flex flex-col justify-center px-12 xl:px-20">
          <div className="flex items-center gap-4 mb-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-transparent shadow-lg">
              <img className="w-16 h-16" src={applicationIcon} />
            </div>
            <div>
              <h1 className="text-3xl xl:text-4xl font-bold text-white tracking-tight">
                Insider
              </h1>
              <p className="text-primary-300 text-sm font-medium mt-0.5">
                AI Assessment Platform
              </p>
            </div>
          </div>
          <p className="text-slate-300 text-lg max-w-md leading-relaxed">
            AI-powered code intelligence for faster, smarter engineering.
            From review to transformation — all in one platform.
          </p>
        </div>
      </div>

      {/* Right Panel */}
      <div className="w-full lg:w-1/2 xl:w-[45%] h-full flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-md animate-slide-up max-h-[90vh] overflow-y-auto">

          {/* Mobile Logo */}
          <div className="lg:hidden text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 bg-transparent">
              <img className="w-8 h-8" src={applicationIcon} />
            </div>
            <h1 className="text-xl font-bold text-white">Insider</h1>
            <p className="text-slate-400 text-sm">AI Assessment Platform</p>
          </div>

          <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-2xl shadow-black/20 p-5 sm:p-6">

            {/* Microsoft Sign In Button */}
            <button
              type="button"
              onClick={handleMicrosoftLogin}
              disabled={msalLoading || isLoading}
              className="w-full flex items-center justify-center gap-3 bg-slate-700/50 hover:bg-slate-700 text-white font-medium py-2.5 px-4 rounded-xl border border-slate-600 transition-all duration-200 hover:shadow-lg hover:shadow-black/10 focus:outline-none focus:ring-2 focus:ring-primary-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {msalLoading ? (
                <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />
              ) : (
                <MicrosoftIcon className="w-5 h-5" />
              )}
              {msalLoading ? 'Signing in...' : 'Sign in with Microsoft'}
            </button>

            {/* Dev-only email login */}
            {IS_DEV && (
              <>
                <div className="relative my-4">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-600/50" />
                  </div>
                  <div className="relative flex justify-center text-sm">
                    <span className="px-3 bg-slate-800/50 text-slate-400 text-xs">Dev mode only</span>
                  </div>
                </div>

                <form onSubmit={handleDevSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-1.5">Email</label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="block w-full rounded-xl border border-slate-600 bg-slate-900/50 px-3.5 py-2.5 text-white placeholder-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-slate-300 mb-1.5">Name</label>
                    <input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="block w-full rounded-xl border border-slate-600 bg-slate-900/50 px-3.5 py-2.5 text-white placeholder-slate-500 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="role" className="block text-sm font-medium text-slate-300 mb-1.5">Role</label>
                    <select
                      id="role"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="block w-full rounded-xl border border-slate-600 bg-slate-900/50 px-3.5 py-2.5 text-white focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 transition-all duration-200"
                    >
                      <option value="admin" className="bg-slate-800">Admin</option>
                      <option value="developer" className="bg-slate-800">Developer</option>
                      <option value="viewer" className="bg-slate-800">Viewer</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full flex items-center justify-center gap-2 bg-white hover:bg-slate-100 text-slate-900 font-semibold py-2.5 px-4 rounded-xl transition-all duration-200 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isLoading ? (
                      <><div className="animate-spin rounded-full h-4 w-4 border-2 border-slate-900 border-t-transparent" />Signing in...</>
                    ) : 'Login (Dev)'}
                  </button>
                </form>
              </>
            )}

            <div className="mt-4 pt-4 border-t border-slate-700/50">
              <p className="text-xs text-slate-500 text-center leading-relaxed">
                Sign in with your Microsoft / Azure Entra ID account.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
