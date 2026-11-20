import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        surface: 'var(--bg-primary)',
        card: 'var(--bg-card)',
        elevated: 'var(--bg-elevated)',
        ink: 'var(--text-primary)',
        secondary: 'var(--text-secondary)',
        muted: 'var(--text-muted)',
        hairline: 'var(--border-hairline)',
        actionFill: 'var(--action-fill)',
        actionText: 'var(--action-text)',
        accent: 'var(--accent-primary)',
        accentSoft: 'var(--accent-soft)',
        accentSecondary: 'var(--accent-secondary)',
        accentSecondarySoft: 'var(--accent-secondary-soft)',
        optimal: 'var(--signal-optimal)',
        optimalSoft: 'var(--signal-optimal-soft)',
        caution: 'var(--signal-caution)',
        cautionSoft: 'var(--signal-caution-soft)',
        deviation: 'var(--signal-deviation)',
        deviationSoft: 'var(--signal-deviation-soft)',
      },
      fontFamily: {
        sans: [
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'SF Pro Text',
          'SF Pro Display',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: [
          'ui-monospace',
          'SF Mono',
          'Roboto Mono',
          'Menlo',
          'Consolas',
          'Liberation Mono',
          'monospace',
        ],
      },
      boxShadow: {
        card: '0 4px 20px -4px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04)',
        cta: '0 10px 24px -6px rgba(37, 99, 235, 0.36)',
      },
      transitionTimingFunction: {
        clinical: 'cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
