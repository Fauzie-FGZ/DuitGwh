import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#16A36A', dark: '#0F8456', soft: '#E7F6EF' },
        navy: { DEFAULT: '#172033', soft: '#2A3550' },
        surface: '#F8FAFC',
        warn: '#E59B36',
        expense: '#E05252',
      },
      fontFamily: { sans: ['var(--font-inter)', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
export default config;
