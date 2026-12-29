/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#F0F3FF',
          100: '#A1F5BB',
          200: '#95E9B0',
          300: '#D7E3F9',
          400: '#6F7A70',
          500: '#535F71',
          600: '#2563EB',
          700: '#0F6B3E',
          800: '#00512C',
          900: '#111C2D',
          950: '#00512C',
        }
      },
      boxShadow: {
        soft: '0 4px 12px rgba(0, 0, 0, 0.05)',
        fluent: '0 4px 12px rgba(0, 0, 0, 0.04)',
        cta: '0 4px 8px rgba(0, 81, 44, 0.25)',
      }
    },
  },
  plugins: [
    // require('@tailwindcss/forms')
  ],
};
