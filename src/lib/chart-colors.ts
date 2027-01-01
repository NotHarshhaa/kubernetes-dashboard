/**
 * Series colors for charts that compare two measures. The default theme's chart tokens are shades of grey, which
 * cannot be told apart in a line chart. These two differ in lightness as well as in hue, in light and dark mode.
 */
export const CHART_COLORS = {
  first: "var(--foreground)",
  second: "var(--color-lime-600)",
} as const;
