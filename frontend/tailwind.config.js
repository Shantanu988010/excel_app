/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      boxShadow: {
        glow: '0 24px 80px rgba(15, 23, 42, 0.18)'
      },
      colors: {
        ink: {
          950: '#0f172a'
        }
      }
    }
  },
  plugins: []
};
