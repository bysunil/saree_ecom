import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "rgb(var(--brand-maroon) / <alpha-value>)",
          hover: "rgb(var(--brand-maroon-deep) / <alpha-value>)",
        },
        "on-primary": "rgb(var(--on-primary) / <alpha-value>)",
        "primary-hover": "rgb(var(--brand-maroon-deep) / <alpha-value>)",
        accent: {
          DEFAULT: "rgb(var(--accent-gold) / <alpha-value>)",
          shimmer: "rgb(var(--accent-gold-shimmer) / <alpha-value>)",
        },
        "on-accent": "rgb(var(--on-accent) / <alpha-value>)",
        "gold-shimmer": "rgb(var(--accent-gold-shimmer) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--bg-ivory) / <alpha-value>)",
          container: "rgb(var(--surface-sandstone) / <alpha-value>)",
          hover: "rgb(var(--surface-parchment) / <alpha-value>)",
        },
        "on-surface": "rgb(var(--text-ink) / <alpha-value>)",
        "surface-container": "rgb(var(--surface-sandstone) / <alpha-value>)",
        "surface-hover": "rgb(var(--surface-parchment) / <alpha-value>)",
        "on-surface-variant": "rgb(var(--text-bronze) / <alpha-value>)",
        outline: {
          DEFAULT: "rgb(var(--outline-subtle) / <alpha-value>)",
          subtle: "rgb(var(--outline-subtle) / <alpha-value>)",
          strong: "rgb(var(--outline-strong) / <alpha-value>)",
        },
        "outline-subtle": "rgb(var(--outline-subtle) / <alpha-value>)",
        "outline-strong": "rgb(var(--outline-strong) / <alpha-value>)",
        foreground: {
          DEFAULT: "rgb(var(--text-ink) / <alpha-value>)",
          muted: "rgb(var(--text-bronze) / <alpha-value>)",
        },
        "ivory-silk": "rgb(var(--bg-ivory) / <alpha-value>)",
        "sandstone-card": "rgb(var(--surface-sandstone) / <alpha-value>)",
        "parchment-hover": "rgb(var(--surface-parchment) / <alpha-value>)",
        "kanjeevaram-maroon": "rgb(var(--brand-maroon) / <alpha-value>)",
        "deep-maroon": "rgb(var(--brand-maroon-deep) / <alpha-value>)",
        "maroon-deep": "rgb(var(--brand-maroon-deep) / <alpha-value>)",
        "antique-gold": "rgb(var(--accent-gold) / <alpha-value>)",
        "antique-zari-gold": "rgb(var(--accent-gold) / <alpha-value>)",
        "charcoal-ink": "rgb(var(--text-ink) / <alpha-value>)",
        "muted-bronze": "rgb(var(--text-bronze) / <alpha-value>)",
        "archived-charcoal": "rgb(var(--archived-charcoal) / <alpha-value>)",
        archived: "rgb(var(--archived-charcoal) / <alpha-value>)",
        success: "rgb(var(--color-success) / <alpha-value>)",
        "on-success": "rgb(var(--on-success) / <alpha-value>)",
        warning: "rgb(var(--color-warning) / <alpha-value>)",
        "on-warning": "rgb(var(--on-warning) / <alpha-value>)",
        error: "rgb(var(--color-error) / <alpha-value>)",
        "on-error": "rgb(var(--on-error) / <alpha-value>)",
        info: "rgb(var(--color-info) / <alpha-value>)",
        "on-info": "rgb(var(--on-info) / <alpha-value>)",
      },
      fontFamily: {
        serif: ["var(--font-cormorant)", "Georgia", "serif"],
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
      },
      borderRadius: {
        none: "0px",
        sm: "0.75rem",
        DEFAULT: "0.75rem",
        md: "0.75rem",
        lg: "0.75rem",
        xl: "0.75rem",
        "2xl": "0.75rem",
        "3xl": "0.75rem",
        full: "9999px",
      },
    },
  },
  plugins: [],
};

export default config;
