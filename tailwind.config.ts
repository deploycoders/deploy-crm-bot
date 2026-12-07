import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Core theme tokens powered by CSS RGB variables (supports Light & Dark + opacity modifiers)
        ink: "rgb(var(--c-bg) / <alpha-value>)",
        panel: "rgb(var(--c-panel) / <alpha-value>)",
        line: "rgb(var(--c-border) / <alpha-value>)",
        signal: "rgb(var(--c-accent) / <alpha-value>)",

        primary: "rgb(var(--c-accent) / <alpha-value>)",
        "primary-container": "rgb(var(--c-accent-hover) / <alpha-value>)",
        "on-primary": "rgb(var(--c-accent-fg) / <alpha-value>)",
        "on-primary-container": "rgb(var(--c-accent-fg) / <alpha-value>)",
        secondary: "rgb(var(--c-accent-hover) / <alpha-value>)",
        "secondary-container": "rgb(var(--c-accent) / <alpha-value>)",
        "on-secondary": "rgb(var(--c-accent-fg) / <alpha-value>)",
        tertiary: "rgb(var(--c-amber) / <alpha-value>)",
        "tertiary-container": "rgb(var(--c-amber) / <alpha-value>)",

        background: "rgb(var(--c-bg) / <alpha-value>)",
        surface: "rgb(var(--c-bg) / <alpha-value>)",
        "surface-container-lowest": "rgb(var(--c-sidebar) / <alpha-value>)",
        "surface-container-low": "rgb(var(--c-panel) / <alpha-value>)",
        "surface-container": "rgb(var(--c-elevated) / <alpha-value>)",
        "surface-container-high": "rgb(var(--c-hover) / <alpha-value>)",
        "surface-container-highest": "rgb(var(--c-border-strong) / <alpha-value>)",
        "surface-bright": "rgb(var(--c-border-strong) / <alpha-value>)",

        "on-surface": "rgb(var(--c-text) / <alpha-value>)",
        "on-surface-variant": "rgb(var(--c-text-secondary) / <alpha-value>)",
        outline: "rgb(var(--c-text-muted) / <alpha-value>)",
        "outline-variant": "rgb(var(--c-border) / <alpha-value>)",

        "active-nav": "rgb(var(--c-active-nav-bg) / <alpha-value>)",
        "active-nav-fg": "rgb(var(--c-active-nav-fg) / <alpha-value>)",

        error: "rgb(var(--c-error) / <alpha-value>)",
        "error-container": "rgb(var(--c-error-bg) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["'Inter'", "system-ui", "-apple-system", "sans-serif"],
        mono: ["'JetBrains Mono'", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        glow: "0 1px 2px rgba(0, 0, 0, 0.12)",
        card: "0 1px 3px rgba(0, 0, 0, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
