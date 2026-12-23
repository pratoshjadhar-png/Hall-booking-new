/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        brand: {
          red: "#C41E24",
          "red-dark": "#8F1418",
          navy: "#1B2A55",
          "navy-dark": "#101B37",
          cream: "#FDF8F2",
          green: "#1E8E3E",
          gold: "#D4A017",
          grey: "#6B7280",
        },
        primary: {
          DEFAULT: "#C41E24",
          foreground: "#FFFFFF",
          50: "#FEF2F2",
          100: "#FDE8E8",
          200: "#FBC8C8",
          500: "#EF4444",
          600: "#DC2626",
          700: "#C41E24",
          800: "#8F1418",
          900: "#6B0E12",
        },
        navy: {
          DEFAULT: "#1B2A55",
          50: "#F0F3F9",
          100: "#E1E7F3",
          500: "#3B528F",
          700: "#24376E",
          800: "#1B2A55",
          900: "#101B37",
        },
        cream: {
          DEFAULT: "#FDF8F2",
          50: "#FFFCF9",
          100: "#FDF8F2",
          200: "#F8EFE3",
        },
        secondary: {
          DEFAULT: "#1B2A55",
          foreground: "#FFFFFF",
        },
        accent: {
          DEFAULT: "#D4A017",
          foreground: "#FFFFFF",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      fontFamily: {
        heading: ['Poppins', 'Sora', 'sans-serif'],
        sora: ['Sora', 'sans-serif'],
        body: ['Inter', 'sans-serif'],
        devanagari: ['Noto Sans Devanagari', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: 0 },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: 0 },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
}