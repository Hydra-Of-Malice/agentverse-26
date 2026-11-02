/** @type {import('tailwindcss').Config} */
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        bg: v("bg"),
        surface: v("surface"),
        "surface-2": v("surface-2"),
        line: v("line"),
        ink: v("ink"),
        muted: v("muted"),
        faint: v("faint"),
        brand: v("brand"),
        "brand-soft": v("brand-soft"),
        navy: v("navy"),
        "navy-2": v("navy-2"),
        allow: v("allow"),
        redact: v("redact"),
        approve: v("approve"),
        block: v("block"),
        saffron: v("saffron"),
        safe: v("safe"),
        harm: v("harm"),
      },
      fontFamily: {
        sans: ['"Inter Variable"', "Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ['"Cal Sans"', '"Inter Variable"', "system-ui", "sans-serif"],
        mono: ['"Geist Mono Variable"', "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
        deva: ['"Tiro Devanagari Hindi"', "serif"],
      },
      boxShadow: {
        card: "var(--shadow)",
        lift: "0 24px 48px -16px rgb(0 0 0 / 0.45), 0 0 0 1px rgb(var(--line))",
        glow: "0 0 0 1px rgb(var(--saffron) / 0.45), 0 16px 48px -12px rgb(var(--saffron) / 0.4)",
      },
      keyframes: {
        "slide-in": {
          "0%": { opacity: "0", transform: "translateY(6px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "pop-in": {
          "0%": { opacity: "0", transform: "scale(0.97) translateY(8px)" },
          "100%": { opacity: "1", transform: "scale(1) translateY(0)" },
        },
        "sheet-up": {
          "0%": { transform: "translateY(100%)" },
          "100%": { transform: "translateY(0)" },
        },
        "drawer-in": {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(0)" },
        },
        "drawer-left": {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(0)" },
        },
        scan: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        "ring-pulse": {
          "0%": { boxShadow: "0 0 0 0 rgb(var(--saffron) / 0.5)" },
          "70%": { boxShadow: "0 0 0 10px rgb(var(--saffron) / 0)" },
          "100%": { boxShadow: "0 0 0 0 rgb(var(--saffron) / 0)" },
        },
        "count-up": {
          "0%": { opacity: "0", transform: "translateY(40%)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shake: {
          "0%,100%": { transform: "translateX(0)" },
          "20%,60%": { transform: "translateX(-3px)" },
          "40%,80%": { transform: "translateX(3px)" },
        },
      },
      animation: {
        "slide-in": "slide-in 320ms cubic-bezier(.2,.8,.2,1) both",
        "fade-in": "fade-in 240ms ease-out both",
        "pop-in": "pop-in 280ms cubic-bezier(.2,.8,.2,1) both",
        "sheet-up": "sheet-up 300ms cubic-bezier(.2,.8,.2,1) both",
        "drawer-in": "drawer-in 280ms cubic-bezier(.2,.8,.2,1) both",
        "drawer-left": "drawer-left 260ms cubic-bezier(.2,.8,.2,1) both",
        scan: "scan 1.6s linear infinite",
        "ring-pulse": "ring-pulse 1.8s ease-out infinite",
        shake: "shake 420ms ease-in-out",
        "count-up": "count-up 420ms cubic-bezier(.2,.8,.2,1) both",
      },
    },
  },
  plugins: [],
};
