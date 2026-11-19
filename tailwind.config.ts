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
        muted: 'var(--text-secondary)',
        hairline: 'var(--border-hairline)',
        actionFill: 'var(--action-fill)',
        actionText: 'var(--action-text)',
        accent: 'var(--accent-primary)',
        accentSoft: 'var(--accent-soft)',
        optimal: 'var(--signal-optimal)',
        optimalSoft: 'var(--signal-optimal-soft)',
        caution: 'var(--signal-caution)',
        cautionSoft: 'var(--signal-caution-soft)',
        deviation: 'var(--signal-deviation)',
        deviationSoft: 'var(--signal-deviation-soft)',
      },
      fontFamily: {
        sans: [
          'Plus Jakarta Sans',
          '-apple-system',
          'BlinkMacSystemFont',
          'SF Pro Display',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          'JetBrains Mono',
          'SF Mono',
          'Roboto Mono',
          'ui-monospace',
          'monospace',
        ],
      },
      boxShadow: {
        card: '0 4px 20px -4px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04)',
        cta: '0 10px 24px -6px rgba(79, 70, 229, 0.42)',
      },
      transitionTimingFunction: {
        clinical: 'cubic-bezier(0.2, 0, 0, 1)',
      },
    },
  },
  plugins: [],
};

export default config;
