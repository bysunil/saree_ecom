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
        primary: "#5B1422",
        "on-primary": "#FAF6F0",
        "primary-hover": "#3E0B15",
        accent: "#C59B27",
        "on-accent": "#1F1A18",
        "gold-shimmer": "#DFBE6F",
        surface: "#FAF6F0",
        "on-surface": "#1F1A18",
        "surface-container": "#F3ECE1",
        "surface-hover": "#EAE0D0",
        "on-surface-variant": "#6B5E55",
        outline: "#C59B27",
        "outline-subtle": "#D9CCB8",
        "ivory-silk": "#FAF6F0",
        "sandstone-card": "#F3ECE1",
        "parchment-hover": "#EAE0D0",
        "kanjeevaram-maroon": "#5B1422",
        "deep-maroon": "#3E0B15",
        "maroon-deep": "#3E0B15",
        "antique-gold": "#C59B27",
        "antique-zari-gold": "#C59B27",
        "charcoal-ink": "#1F1A18",
        "muted-bronze": "#6B5E55",
        "archived-charcoal": "#3A322D",
        error: "#93000A",
        "on-error": "#FAF6F0",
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
