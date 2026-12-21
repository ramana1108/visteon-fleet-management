/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  
    "node_modules/@material-tailwind/react/components/**/*.{js,ts,jsx,tsx}",
    "node_modules/@material-tailwind/react/theme/components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#FFF4EE',
          100: '#FFE4D6',
          200: '#FFC5AA',
          300: '#FF9E74',
          500: '#F4510B',
          600: '#F4510B',
          700: '#D94306',
          800: '#B53505',
        },
      },
    },
    keyframes: {
      fadeOut: {
        '0%': { opacity: 1 },
        '100%': { opacity: 0 },
      },
    },
    animation: {
      fadeOut: 'fadeOut 0.5s ease-out forwards',
    },
  },
  plugins: [],
}
