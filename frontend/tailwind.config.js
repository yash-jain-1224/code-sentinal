/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      /* ── Compact "enterprise" scale (≈75% density) ── */
      fontSize: {
        'xxs':  ['0.625rem', { lineHeight: '0.875rem' }],
        'xs':   ['0.6875rem', { lineHeight: '1rem' }],
        'sm':   ['0.75rem', { lineHeight: '1.125rem' }],
        'base': ['0.8125rem', { lineHeight: '1.25rem' }],
        'lg':   ['0.9375rem', { lineHeight: '1.375rem' }],
        'xl':   ['1.0625rem', { lineHeight: '1.5rem' }],
        '2xl':  ['1.25rem', { lineHeight: '1.625rem' }],
        '3xl':  ['1.5rem', { lineHeight: '1.875rem' }],
        '4xl':  ['1.875rem', { lineHeight: '2.25rem' }],
      },
      colors: {
        surface: {
          DEFAULT: '#ffffff',
          secondary: '#fafafa',
          tertiary: '#f5f5f5',
          border: '#e5e5e5',
          hover: '#f0f0f0',
        },
        dark: {
          DEFAULT: '#0a0a0a',
          secondary: '#121212',
          tertiary: '#1a1a1a',
          border: '#262626',
          hover: '#1f1f1f',
          card: '#141414',
        },
        primary: {
          50: '#f5f5f5',
          100: '#e5e5e5',
          200: '#d4d4d4',
          300: '#a3a3a3',
          400: '#737373',
          500: '#525252',
          600: '#404040',
          700: '#262626',
          800: '#171717',
          900: '#0a0a0a',
          950: '#000000',
        },
        accent: {
          success: '#22c55e',
          'success-muted': '#dcfce7',
          warning: '#f59e0b',
          'warning-muted': '#fef9c3',
          error: '#ef4444',
          'error-muted': '#fee2e2',
          info: '#3b82f6',
          'info-muted': '#dbeafe',
        },
      },
      borderRadius: {
        'sm': '4px',
        'DEFAULT': '6px',
        'md': '8px',
        'lg': '10px',
        'xl': '12px',
        '2xl': '16px',
      },
      boxShadow: {
        'xs':   '0 1px 2px rgba(0,0,0,0.04)',
        'sm':   '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
        'DEFAULT': '0 2px 8px rgba(0,0,0,0.06)',
        'md':   '0 4px 12px rgba(0,0,0,0.07)',
        'lg':   '0 8px 24px rgba(0,0,0,0.08)',
        'xl':   '0 16px 48px rgba(0,0,0,0.1)',
        'dark-xs':  '0 1px 2px rgba(0,0,0,0.3)',
        'dark-sm':  '0 1px 3px rgba(0,0,0,0.4)',
        'dark':     '0 2px 8px rgba(0,0,0,0.5)',
        'dark-md':  '0 4px 12px rgba(0,0,0,0.5)',
        'dark-lg':  '0 8px 24px rgba(0,0,0,0.6)',
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.25s ease-out',
        'slide-in-right': 'slideInRight 0.25s ease-out',
        'pulse-slow': 'pulse 3s infinite',
        'scale-in': 'scaleIn 0.15s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'skeleton': 'shimmer 1.5s infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(8px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.92)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%':   { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
};
