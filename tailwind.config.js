/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#731B2A", // maroon
          dark: "#4E0F1A",
          light: "#A34B5D",
        },
        accent: {
          DEFAULT: "#E9C6CC", // blush
          soft: "#F3DADF",
        },
        chocolate: "#2A0C0F",
      },
      fontFamily: {
        display: ["Playfair Display", "ui-serif", "Georgia", "serif"],
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      boxShadow: {
        soft: "0 10px 30px rgba(115,27,42,0.15)",
      },
      backgroundImage: {
        'hero-corner': "radial-gradient(900px 900px at 105% 50%, rgba(115,27,42,0.2), transparent 60%)",
        'hero-top-left': "radial-gradient(600px 600px at -10% -10%, rgba(115,27,42,0.85), transparent 60%)",
        'section-wash': "radial-gradient(1200px 600px at 50% 0%, rgba(115,27,42,0.08), transparent 60%)",
      },
    },
  },
  plugins: [],
}


