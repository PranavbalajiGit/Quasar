"use client";

import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  function toggle() {
    const root = document.documentElement;
    const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    if (next === "dark") root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
    try {
      localStorage.setItem("quasar-theme", next);
    } catch {
      // Storage can be unavailable in private contexts; the toggle still works.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="icon-btn"
      aria-label="Toggle light and dark theme"
      title="Toggle theme"
    >
      <Sun className="theme-icon-light size-[17px]" aria-hidden />
      <Moon className="theme-icon-dark size-[17px]" aria-hidden />
    </button>
  );
}
