/**
* Main layout component with sidebar navigation — enterprise minimal design
*/
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useAuthStore } from '@/store';
import { useThemeStore } from '@/store/themeStore';
import {
  HomeIcon,
  FolderIcon,
  ArrowUpTrayIcon,
  ArrowRightOnRectangleIcon,
  SunIcon,
  MoonIcon,
  Bars3Icon,
  XMarkIcon,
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
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="px-4 py-4 border-b border-neutral-100 dark:border-dark-border">
        <div className="flex items-center gap-2.5">
          <img className="w-8 h-8" src={applicationIcon} alt="Logo" />
          <div>
            <h1 className="font-semibold text-sm text-neutral-900 dark:text-white leading-tight">Insider</h1>
            <p className="text-xxs text-neutral-400 dark:text-neutral-500">AI Assessment Platform</p>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-2.5 space-y-0.5">
        {navigation.map((item) => (
          <NavLink
            key={item.name}
            to={item.href}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-2.5 py-[7px] rounded-md text-sm font-medium transition-all duration-150 relative ${
                isActive
                  ? 'bg-neutral-100 dark:bg-neutral-800/60 text-neutral-900 dark:text-white'
                  : 'text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-dark-hover'
              }`
            }
          >
            {({ isActive }: { isActive: boolean }) => (
              <>
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-neutral-900 dark:bg-white" />
                )}
                <item.icon className="w-4 h-4 flex-shrink-0" />
                <span>{item.name}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Theme toggle */}
      <div className="px-3 py-2">
        <button
          onClick={toggleTheme}
          className="flex items-center gap-2 w-full px-3 py-2 text-sm text-neutral-500 hover:text-neutral-900 hover:bg-neutral-50 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-dark-hover rounded-lg transition-all duration-150"
          aria-label="Toggle theme"
        >
          {theme === 'light' ? <MoonIcon className="w-4 h-4" /> : <SunIcon className="w-4 h-4" />}
          {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
        </button>
      </div>

      {/* User section */}
      <div className="px-3 py-3 border-t border-neutral-100 dark:border-dark-border">
        <div className="flex items-center gap-2.5 mb-2 px-1">
          <div className="w-7 h-7 rounded-full bg-neutral-900 dark:bg-white flex items-center justify-center text-xs font-semibold overflow-hidden flex-shrink-0">
            {user?.avatar ? (
              <img
                src={user.avatar}
                alt={user.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-white dark:text-neutral-900">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium truncate text-neutral-900 dark:text-white">{user?.name || 'User'}</p>
            <p className="text-xxs text-neutral-400 truncate">{user?.email || ''}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-2 w-full px-3 py-1.5 text-sm text-neutral-500 hover:text-red-600 hover:bg-red-50 dark:text-neutral-400 dark:hover:text-red-400 dark:hover:bg-red-900/20 rounded-lg transition-all duration-150"
        >
          <ArrowRightOnRectangleIcon className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen flex bg-white dark:bg-dark">
      {/* Mobile menu button */}
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="fixed top-3 left-3 z-50 lg:hidden p-2 rounded-lg bg-white dark:bg-dark-secondary border border-neutral-200 dark:border-dark-border shadow-sm"
      >
        {mobileOpen ? <XMarkIcon className="w-5 h-5" /> : <Bars3Icon className="w-5 h-5" />}
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/20 dark:bg-black/50 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          w-52 bg-white dark:bg-dark-secondary border-r border-neutral-100 dark:border-dark-border
          flex flex-col fixed h-full z-40
          transition-transform duration-200 ease-out
          lg:translate-x-0
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        {sidebarContent}
      </aside>

      {/* Main content */}
      <main className="flex-1 lg:ml-52 min-w-0 overflow-x-hidden">
        <div className="px-4 sm:px-6 lg:px-8 py-5 lg:py-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
