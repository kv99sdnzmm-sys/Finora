/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        night: { DEFAULT: '#071329', 800: '#0c1d3a', 700: '#122a4f', 600: '#1b3a68' },
        emerald: { fin: '#19C995' },
        gold: { fin: '#F2C45E' },
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'] },
      keyframes: {
        fadeUp: { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        pulseSoft: { '0%,100%': { opacity: 1 }, '50%': { opacity: .6 } },
      },
      animation: { fadeUp: 'fadeUp .35s ease both', pulseSoft: 'pulseSoft 1.6s ease infinite' },
    },
  },
  plugins: [],
}
