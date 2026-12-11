/**@type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Quiet Luxury Palette — valores via variáveis CSS (canais RGB em
        // index.css) para o tema claro redefinir a paleta sob html.light
        // sem tocar nas classes usadas pelas páginas.
        'paper': 'rgb(var(--c-paper) / <alpha-value>)',
        'paper-dark': 'rgb(var(--c-paper-dark) / <alpha-value>)',
        'charcoal': 'rgb(var(--c-charcoal) / <alpha-value>)',
        'charcoal-light': 'rgb(var(--c-charcoal-light) / <alpha-value>)',
        'charcoal-lighter': 'rgb(var(--c-charcoal-lighter) / <alpha-value>)',
        'rich-black': 'rgb(var(--c-rich-black) / <alpha-value>)',
        'near-black': 'rgb(var(--c-near-black) / <alpha-value>)',
        // Single Muted Accent: Warm Gold (escurecido no tema claro p/ contraste)
        'gold-accent': 'rgb(var(--c-gold-accent) / <alpha-value>)',
        'gold-muted': 'rgb(var(--c-gold-muted) / <alpha-value>)',
        'gold-light': 'rgb(var(--c-gold-light) / <alpha-value>)',
        // Utility Colors (muted, not saturated)
        'emerald-quiet': 'rgb(var(--c-emerald-quiet) / <alpha-value>)',
        'emerald-text': 'rgb(var(--c-emerald-text) / <alpha-value>)',
        'burgundy-quiet': 'rgb(var(--c-burgundy-quiet) / <alpha-value>)',
        'burgundy-text': 'rgb(var(--c-burgundy-text) / <alpha-value>)',
      },
      fontFamily: {
        'display': ['Playfair Display', 'serif'],
        'sans': ['Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        'xs': ['0.75rem', { lineHeight: '1rem' }],
        'sm': ['0.875rem', { lineHeight: '1.25rem' }],
        'base': ['1rem', { lineHeight: '1.5rem' }],
        'lg': ['1.125rem', { lineHeight: '1.75rem' }],
        'xl': ['1.25rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.5rem', { lineHeight: '2rem' }],
        '3xl': ['2rem', { lineHeight: '2.5rem' }],
        '4xl': ['2.5rem', { lineHeight: '3rem' }],
        '5xl': ['3rem', { lineHeight: '1.2' }],
      },
      letterSpacing: {
        'tight': '-0.02em',
        'normal': '0em',
        'wide': '0.05em',
        'wider': '0.1em',
      },
      boxShadow: {
        'gold-glow': '0 0 15px rgba(212, 175, 55, 0.3)',
        'gold-glow-lg': '0 0 25px rgba(212, 175, 55, 0.4)',
        'subtle': '0 2px 12px rgba(0, 0, 0, 0.15)',
        'subtle-lg': '0 10px 40px rgba(0, 0, 0, 0.2)',
        'inset-subtle': 'inset 0 1px 2px rgba(255, 255, 255, 0.03)',
      },
      transitionDuration: {
        '250': '250ms',
        '350': '350ms',
      },
    },
  },
  plugins: [],
  darkMode: 'class',
}

