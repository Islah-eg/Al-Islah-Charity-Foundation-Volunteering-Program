/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Tajawal', 'Segoe UI', 'Tahoma', 'sans-serif']
      },
      colors: {
        emerald: {
          950: '#022c22',
          900: '#064e3b',
          800: '#065f46',
          700: '#047857',
          600: '#059669',
          500: '#10b981',
          100: '#d1fae5',
          50: '#ecfdf5'
        },
        gold: {
          700: '#926f13',
          600: '#b48a1e',
          500: '#c59b27',
          400: '#d4af37',
          200: '#f3e5ab',
          100: '#fbf5dc',
          50: '#fefcf3'
        }
      }
    }
  },
  plugins: []
};
