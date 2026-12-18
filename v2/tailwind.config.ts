import type { Config } from "tailwindcss";

export default {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
      },
      keyframes: {
        // `translate`, not `transform`: it adds to a panel's centring
        // (-translate-x-1/2 ...) instead of replacing it while it plays
        "panel-in": {
          from: { opacity: "0", translate: "0 24px" },
          to: { opacity: "1", translate: "0 0" },
        },
      },
      animation: {
        "panel-in": "panel-in 0.35s ease-out",
      },
    },
  },
  plugins: [],
} satisfies Config;
