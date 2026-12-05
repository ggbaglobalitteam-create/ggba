import type { Config } from "tailwindcss";
import forms from "@tailwindcss/forms";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: "#0B3D91",    // Deep Tech Blue
        accent: "#2563EB",     // Brighter Blue
        dark: "#111827",       // Dark Gray/Black
        light: "#F9FAFB",      // Off White
        neutral: "#6B7280",    // Gray
        background: "var(--background)",
        foreground: "var(--foreground)",
      },
    },
  },
  plugins: [forms],
};
export default config;
