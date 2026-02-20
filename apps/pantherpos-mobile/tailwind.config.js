/** @type {import('tailwindcss').Config} */
module.exports = {
    content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
    presets: [require("nativewind/preset")],
    theme: {
        extend: {
            colors: {
                // Primary: Emerald -> Deep Teal Gradients
                primary: "#10b981",    // Emerald 500
                "primary-hover": "#059669", // Emerald 600
                "primary-active": "#047857", // Emerald 700
                "primary-light": "rgba(16, 185, 129, 0.1)",

                // Accents
                accent: "#8b5cf6",     // Violet 500
                "accent-hover": "#7c3aed",
                warning: "#f59e0b",    // Amber 500
                danger: "#ef4444",     // Red 500
                info: "#3b82f6",       // Blue 500
                success: "#10b981",    // Emerald 500

                // Neutrals (Slate)
                bg: "#f8fafc",         // Slate 50 (Light Mode Bg)
                surface: "#ffffff",    // Pure White
                "surface-highlight": "#f1f5f9", // Slate 100
                border: "#e2e8f0",     // Slate 200
                "text-main": "#0f172a", // Slate 900
                "text-secondary": "#334155", // Slate 700
                "text-muted": "#64748b", // Slate 500
                "text-inverted": "#ffffff",

                // Dark Mode Support (Future proofing)
                "dark-bg": "#0f172a",
                "dark-surface": "#1e293b",
                "dark-border": "#334155",

                // Glass / Transparencies
                glass: "rgba(255, 255, 255, 0.7)",
                "glass-border": "rgba(255, 255, 255, 0.5)",
            },
            borderRadius: {
                xs: "4px",
                sm: "8px",
                md: "12px",
                lg: "16px",
                xl: "24px",
                "2xl": "32px",
                "3xl": "40px",
                full: "9999px",
            },
            boxShadow: {
                sm: "0 1px 2px 0 rgb(0 0 0 / 0.05)",
                DEFAULT: "0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)",
                md: "0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)",
                lg: "0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)",
                xl: "0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)",
                "2xl": "0 25px 50px -12px rgb(0 0 0 / 0.25)",
                inner: "inset 0 2px 4px 0 rgb(0 0 0 / 0.05)",
                glow: "0 0 15px rgba(16, 185, 129, 0.5)", // Primary Glow
                "glow-accent": "0 0 15px rgba(139, 92, 246, 0.5)",
            },
            fontFamily: {
                sans: ["Inter_400Regular", "System", "sans-serif"],
                heading: ["Inter_900Black", "System", "sans-serif"],
            }
        }
    },
    plugins: [],
};
