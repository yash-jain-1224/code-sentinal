/**
* Main layout component with sidebar navigation
*/
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore, useThemeStore } from '@/store';
import {
  HomeIcon,
  FolderIcon,
  ArrowUpTrayIcon,
  ArrowRightOnRectangleIcon,
  SunIcon,
  MoonIcon,
} from '@heroicons/react/24/outline';
import applicationIcon from '@/assets/login/ct-logo.png';


const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: HomeIcon },
  { name: 'Projects', href: '/projects', icon: FolderIcon },
  { name: 'Upload', href: '/upload', icon: ArrowUpTrayIcon },
];

export default function Layout() {
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-surface-50">
      {/* Sidebar */}
      <aside className="w-56 bg-surface-0 border-r border-surface-200 flex flex-col fixed h-full z-10">
        {/* Logo */}
        <div className="px-4 py-4 border-b border-surface-200">
          <div className="flex items-center gap-2.5">
            <img className="w-8 h-8" src={applicationIcon} />            
            <div>
              <h1 className="font-semibold text-sm text-surface-900">Insider</h1>
              <p className="text-xs text-surface-500">AI Assessment Platform</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-2.5 py-3 space-y-0.5">
          {navigation.map((item) => (
            <NavLink
              key={item.name}
              to={item.href}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${isActive
                  ? 'bg-surface-900 text-surface-0'
                  : 'text-surface-500 hover:text-surface-900 hover:bg-surface-100'
                }`
              }
            >
              <item.icon className="w-4 h-4" />
              {item.name}
            </NavLink>
          ))}
        </nav>

        {/* Theme toggle + User section */}
        <div className="px-2.5 py-3 border-t border-surface-200 space-y-2">
          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="flex items-center gap-2.5 w-full px-3 py-2 text-sm text-surface-500 hover:text-surface-900 hover:bg-surface-100 rounded-lg transition-all duration-150"
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? <MoonIcon className="w-4 h-4" /> : <SunIcon className="w-4 h-4" />}
            {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>

          {/* User */}
          <div className="flex items-center gap-2.5 px-3 py-1.5">
            <div className="w-7 h-7 rounded-full bg-surface-900 text-surface-0 flex items-center justify-center text-xs font-medium overflow-hidden flex-shrink-0">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-surface-900 truncate">{user?.name || 'User'}</p>
              <p className="text-xs text-surface-500 truncate">{user?.email || ''}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2.5 w-full px-3 py-2 text-sm text-surface-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all duration-150"
          >
            <ArrowRightOnRectangleIcon className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 ml-56 min-w-0 overflow-x-hidden">
        <div className="max-w-7xl mx-auto px-5 py-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
