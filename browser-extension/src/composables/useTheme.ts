const HEX_FALLBACK = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function isCssColor(value: string): boolean {
  if (!value) return false;
  if (typeof CSS !== "undefined" && typeof CSS.supports === "function") {
    return CSS.supports("color", value);
  }
  return HEX_FALLBACK.test(value);
}

export function useTheme() {
  function applyPrimaryColor(value: string | null | undefined): void {
    const root = document.documentElement;
    if (value && isCssColor(value)) {
      root.style.setProperty("--atlas-primary", value);
      return;
    }
    root.style.removeProperty("--atlas-primary");
  }

  return { applyPrimaryColor };
}
