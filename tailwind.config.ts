import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        radio: {
          50: "#fbf7ee",
          100: "#f5edd5",
          200: "#ebd9aa",
          300: "#dec075",
          400: "#d3aa49",
          500: "#b98e34",
          600: "#9d6e29",
          700: "#7c5123",
          800: "#674222",
          900: "#573820",
          950: "#321d0f",
        },
        surface: {
          50: "rgba(255, 255, 255, 0.03)",
          100: "rgba(255, 255, 255, 0.06)",
          200: "rgba(255, 255, 255, 0.10)",
          300: "rgba(255, 255, 255, 0.15)",
          400: "rgba(255, 255, 255, 0.25)",
        }
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "monospace"],
      },
      keyframes: {
        "pulse-slow": {
          "0%, 100%": { opacity: "1", transform: "scale(1)" },
          "50%": { opacity: "0.85", transform: "scale(1.03)" },
        },
        "spin-slow": {
          from: { transform: "rotate(0deg)" },
          to: { transform: "rotate(360deg)" },
        },
        "wave-bar": {
          "0%, 100%": { height: "20%" },
          "50%": { height: "100%" },
        },
        "glow-pulse": {
          "0%, 100%": { opacity: "0.4" },
          "50%": { opacity: "0.75" },
        }
      },
      animation: {
        "pulse-slow": "pulse-slow 4s ease-in-out infinite",
        "spin-slow": "spin-slow 20s linear infinite",
        "glow-pulse": "glow-pulse 6s ease-in-out infinite",
      },
      boxShadow: {
        "glow-amber": "0 0 50px -10px rgba(245, 158, 11, 0.35)",
        "glow-cyan": "0 0 50px -10px rgba(6, 182, 212, 0.35)",
        "glow-emerald": "0 0 50px -10px rgba(16, 185, 129, 0.35)",
        "glow-rose": "0 0 50px -10px rgba(244, 63, 94, 0.35)",
        "glow-violet": "0 0 50px -10px rgba(139, 92, 246, 0.35)",
        "glass": "0 8px 32px 0 rgba(0, 0, 0, 0.37)",
      }
    },
  },
  plugins: [],
};
export default config;
