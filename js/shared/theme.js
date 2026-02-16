const THEME_KEY = "itHelpDeskTheme";

export function initThemeToggle() {
  applyInitialTheme();
  const toggle = document.getElementById("themeToggle");
  if (!toggle) return;

  updateToggleLabel(toggle, currentTheme());
  toggle.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    setTheme(next);
    updateToggleLabel(toggle, next);
  });
}

function applyInitialTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") {
    setTheme(saved);
    return;
  }

  const systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  setTheme(systemDark ? "dark" : "light");
}

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem(THEME_KEY, theme);
}

function updateToggleLabel(toggle, theme) {
  toggle.textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
}
