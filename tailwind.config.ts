import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./content/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        night: {
          0: "#030712",
          50: "#050814",
          100: "#0A0E1F",
          200: "#111729",
          300: "#1B2236",
          400: "#2A3348",
          500: "#3D4662",
        },
        neon: {
          cyan: "#00E5FF",
          emerald: "#10E5A4",
          amber: "#FFB01F",
          magenta: "#FF3DAA",
          violet: "#A78BFA",
          azure: "#3B82F6",
          rose: "#FF5577",
        },
      },
      fontFamily: {
        heading: ["var(--font-space-grotesk)", "system-ui", "sans-serif"],
        body: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 20px rgba(0, 229, 255, 0.35)",
        "glow-lg": "0 0 40px rgba(0, 229, 255, 0.45)",
      },
      keyframes: {
        flicker: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.92" },
        },
        scan: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
        "slide-up": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        flicker: "flicker 3s ease-in-out infinite",
        scan: "scan 8s linear infinite",
        "slide-up": "slide-up 400ms cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
export default config;
