"use client";

import { useTheme } from "@/shared/hooks/useTheme";
import { cn } from "@/shared/utils/cn";

export default function ThemeToggle({ className, variant = "default" }) {
  const { theme, isDark, toggleTheme } = useTheme();

  const variants = {
    default: cn(
      "flex items-center justify-center size-8 rounded-full",
      "text-text-muted hover:text-text-main",
      "hover:bg-white/45 dark:hover:bg-white/8 transition-colors"
    ),
    card: cn(
      "flex items-center justify-center size-11 rounded-full",
      "lg-glass lg-interactive",
      "text-text-muted hover:text-brand-600",
      "group"
    ),
  };

  const getIcon = () => {
    if (theme === "dracula") return "palette";
    if (isDark) return "light_mode";
    return "dark_mode";
  };

  const getLabel = () => {
    if (theme === "light") return "Switch to dark mode";
    if (theme === "dark") return "Switch to Dracula mode";
    if (theme === "dracula") return "Switch to light mode";
    return `Switch to ${isDark ? "light" : "dark"} mode`;
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={cn(variants[variant], className)}
      aria-label={getLabel()}
      title={getLabel()}
    >
      <span
        className={cn(
          "material-symbols-outlined",
          variant === "card" && "transition-transform duration-300 group-hover:rotate-12"
        )}
        style={{ fontSize: "18px" }}
      >
        {getIcon()}
      </span>
    </button>
  );
}
