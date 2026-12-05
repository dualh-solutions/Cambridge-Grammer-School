/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Brand navy scale. DEFAULT is the main action/brand color.
        primary: {
          DEFAULT: '#183A82', // 700
          soft: '#EEF3FC', // kept for backward compatibility (== 50)
          50: '#EEF3FC',
          100: '#DCE6F8',
          200: '#B9CDF0',
          300: '#8DAAE3',
          400: '#5A82D0',
          500: '#3A62B8',
          600: '#254B9C',
          700: '#183A82',
          800: '#112C66',
          900: '#0B1F4B', // sidebar / top bars
          950: '#071536', // login panel, deepest surfaces
        },
        // Gold accent. Highlights only.
        accent: {
          50: '#FFF8E6',
          100: '#FDEBB8',
          200: '#F9DA85',
          300: '#F5C85A',
          400: '#F2B93B',
          500: '#E3A21A',
          600: '#C2850B',
          700: '#9A6508',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          page: '#F4F6FA', // app background (slightly blue-tinted)
          sunken: '#EEF1F6', // nested panels, table headers, segmented controls
        },
        ink: {
          DEFAULT: '#0E1A33',
          muted: '#55627A', // secondary text (>= 4.5:1 on white)
          subtle: '#77829A', // placeholders, disabled, decorative only
        },
        border: {
          DEFAULT: '#E3E8F0',
          strong: '#CBD3E1', // input borders, secondary button borders
        },
        status: {
          success: { DEFAULT: '#15803D', soft: '#ECFDF3', line: '#B7E4C7' },
          warning: { DEFAULT: '#B45309', soft: '#FFF6E5', line: '#F5D9A6' },
          danger: { DEFAULT: '#B42318', soft: '#FEF0EE', line: '#F6C5BE' },
          info: { DEFAULT: '#0369A1', soft: '#E8F4FB', line: '#B5D9EE' },
        },
      },
      borderColor: { DEFAULT: '#E3E8F0' },
      fontFamily: {
        sans: [
          '"Manrope Variable"',
          'Manrope',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        display: ['"Newsreader Variable"', 'Newsreader', 'Georgia', 'Cambria', 'serif'],
      },
      fontSize: {
        caption: ['12px', { lineHeight: '16px' }],
        small: ['13px', { lineHeight: '18px' }],
        body: ['14px', { lineHeight: '22px' }],
        lead: ['16px', { lineHeight: '24px' }],
        h3: ['15px', { lineHeight: '22px', fontWeight: '700' }],
        h2: ['18px', { lineHeight: '26px', fontWeight: '700' }],
        h1: ['28px', { lineHeight: '34px', letterSpacing: '-0.01em', fontWeight: '600' }],
        stat: ['30px', { lineHeight: '36px', letterSpacing: '-0.02em', fontWeight: '700' }],
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '8px',
        md: '10px',
        lg: '14px',
        xl: '20px',
        '2xl': '28px',
      },
      boxShadow: {
        xs: '0 1px 2px rgba(11,31,75,0.06)',
        card: '0 1px 2px rgba(11,31,75,0.05), 0 4px 12px -2px rgba(11,31,75,0.06)',
        lift: '0 2px 4px rgba(11,31,75,0.06), 0 10px 24px -6px rgba(11,31,75,0.14)',
        pop: '0 12px 32px -8px rgba(11,31,75,0.22), 0 2px 6px rgba(11,31,75,0.08)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg,#112C66 0%,#183A82 55%,#254B9C 100%)',
        'sidebar-gradient': 'linear-gradient(180deg,#0B1F4B 0%,#071536 100%)',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'modal-in': {
          from: { opacity: '0', transform: 'translateY(8px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'sheet-in': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(-8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s linear infinite',
        'fade-in': 'fade-in 150ms ease-out both',
        'modal-in': 'modal-in 180ms cubic-bezier(0.16,1,0.3,1) both',
        'sheet-in': 'sheet-in 220ms cubic-bezier(0.16,1,0.3,1) both',
        'toast-in': 'toast-in 180ms ease-out both',
      },
    },
  },
  plugins: [],
};
