/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter Variable', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        app: '#F3F3F6',
        panel: '#F7F7F9',
        ink: {
          DEFAULT: '#191922',
          soft: '#5B5B6B',
          muted: '#8D8D9C',
          faint: '#B5B5C2',
        },
        accent: {
          DEFAULT: '#4F46E5',
          deep: '#4338CA',
          soft: '#EEEBFF',
          ring: '#C9BEFF',
          glow: '#7C6CF6',
        },
        line: '#ECECF2',
        success: '#22C55E',
        danger: '#EF4444',
      },
      boxShadow: {
        card: '0 1px 2px rgba(18,18,36,0.04), 0 10px 30px -14px rgba(18,18,36,0.14)',
        cardHover: '0 2px 4px rgba(18,18,36,0.04), 0 22px 44px -18px rgba(18,18,36,0.22)',
        float: '0 24px 64px -24px rgba(22,22,48,0.28), 0 4px 16px rgba(22,22,48,0.06)',
        node: '0 2px 6px rgba(18,18,36,0.14)',
        pill: '0 1px 3px rgba(18,18,36,0.08)',
        drawer: '-24px 0 60px -30px rgba(22,22,48,0.24)',
      },
      borderRadius: {
        '4xl': '28px',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'translateY(8px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        slideIn: {
          from: { opacity: '0', transform: 'translateX(24px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        toastIn: {
          from: { opacity: '0', transform: 'translateY(14px) scale(0.96)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 0.2s ease-out',
        popIn: 'popIn 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
        slideIn: 'slideIn 0.26s cubic-bezier(0.22, 1, 0.36, 1)',
        toastIn: 'toastIn 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
        pulseSoft: 'pulseSoft 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
