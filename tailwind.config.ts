import type { Config } from 'tailwindcss'

const semanticColor = (token: string): string => `rgb(var(--color-${token}) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        steam: {
          bg: semanticColor('bg'),
          bgSoft: semanticColor('bg-soft'),
          card: semanticColor('card'),
          cardHover: semanticColor('card-hover'),
          accent: semanticColor('accent'),
          accentHover: semanticColor('accent-hover'),
          cyan: semanticColor('cyan'),
          gold: semanticColor('gold'),
          green: semanticColor('success'),
          greenDark: semanticColor('success-strong'),
          text: semanticColor('text'),
          textDim: semanticColor('text-dim'),
          textMuted: semanticColor('text-muted'),
          textBright: semanticColor('text-bright'),
          border: semanticColor('border'),
          danger: semanticColor('danger'),
          warning: semanticColor('warning')
        }
      },
      fontFamily: {
        sans: ['Inter', '"Noto Sans SC"', '"PingFang SC"', '"Microsoft YaHei"', 'sans-serif']
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'bounce-in': 'bounceIn 0.5s cubic-bezier(0.68, -0.55, 0.265, 1.55)'
      },
      keyframes: {
        fadeIn: { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        slideUp: { '0%': { opacity: '0', transform: 'translateY(20px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        slideInRight: { '0%': { opacity: '0', transform: 'translateX(20px)' }, '100%': { opacity: '1', transform: 'translateX(0)' } },
        pulseGlow: { '0%, 100%': { boxShadow: '0 0 5px rgba(102, 192, 244, 0.3)' }, '50%': { boxShadow: '0 0 20px rgba(102, 192, 244, 0.6)' } },
        bounceIn: { '0%': { opacity: '0', transform: 'scale(0.3)' }, '50%': { opacity: '1', transform: 'scale(1.05)' }, '70%': { transform: 'scale(0.9)' }, '100%': { transform: 'scale(1)' } }
      }
    }
  },
  plugins: []
} satisfies Config
