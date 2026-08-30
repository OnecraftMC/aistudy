/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/client/**/*.{html,js,ts}',
    './src/client/display/**/*.{html,js,ts}',
    './src/client/controller/**/*.{html,js,ts}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#6C63FF',
          secondary: '#FF6584',
          accent: '#00D4FF',
          dark: '#1A1A2E',
          light: '#F0F0F7',
        }
      },
      fontFamily: {
        display: ['"Press Start 2P"', 'monospace'],
      },
    },
  },
  plugins: [],
}