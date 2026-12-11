import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        fg: {
          DEFAULT: 'var(--text)',
          heading: 'var(--text-h)',
        },
        bg: 'var(--bg)',
        border: 'var(--border)',
        'code-bg': 'var(--code-bg)',
        accent: {
          DEFAULT: 'var(--accent)',
          bg: 'var(--accent-bg)',
          border: 'var(--accent-border)',
        },
        cmd: {
          aw: 'var(--cmd-aw)',
          af: 'var(--cmd-af)',
          ae: 'var(--cmd-ae)',
          d: 'var(--cmd-d)',
          b: 'var(--cmd-b)',
          skill: 'var(--cmd-skill)',
        },
      },
      fontFamily: {
        sans: ['var(--sans)'],
        heading: ['var(--heading)'],
        mono: ['var(--mono)'],
      },
    },
  },
  plugins: [],
} satisfies Config;
