import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 따뜻한 아이보리/크림 바탕
        cream: {
          DEFAULT: '#FAF8F5',
          50: '#FDFCFA',
          100: '#FAF8F5',
          200: '#F3EFE8',
          300: '#E7E0D5',
          400: '#D6CCBD',
        },
        // 딥 네이비 (본문 텍스트·헤더·강조)
        navy: {
          DEFAULT: '#1E293B',
          50: '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#334155',
          800: '#1E293B',
          900: '#0F172A',
        },
        // 딥 포레스트 그린 (포인트·액션)
        forest: {
          50: '#EEF6F1',
          100: '#D7EBDF',
          200: '#B3D7C2',
          300: '#86BC9F',
          400: '#579D7B',
          500: '#357D5D',
          600: '#246348',
          700: '#1B4D3A',
          800: '#143C2E',
          900: '#0F2E24',
        },
      },
      fontFamily: {
        sans: [
          'Pretendard Variable',
          'Pretendard',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Apple SD Gothic Neo"',
          '"Noto Sans KR"',
          'system-ui',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(30, 41, 59, 0.04), 0 8px 24px rgba(30, 41, 59, 0.06)',
        sheet: '0 -8px 32px rgba(15, 23, 42, 0.18)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
    },
  },
  plugins: [],
};

export default config;
