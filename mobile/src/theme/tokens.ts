export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const lightTheme = {
  dark: false,
  colors: {
    background: "#f2f4f3",
    card: "#ffffff",
    cardMuted: "#f8faf9",
    text: "#0f172a",
    textMuted: "#64748b",
    textFaint: "#94a3b8",
    primary: "#16795c",
    primaryDark: "#0a4636",
    primarySoft: "#eef6f2",
    border: "#e2e8e0",
    danger: "#dc2626",
    dangerSoft: "#fef2f2",
    warning: "#b45309",
    warningSoft: "#fffbeb",
    info: "#1d4ed8",
    infoSoft: "#eff6ff",
    success: "#15803d",
    successSoft: "#f0fdf4",
    overlay: "rgba(15,23,42,0.45)",
    white: "#ffffff",
  },
} as const;

export const darkTheme = {
  dark: true,
  colors: {
    ...lightTheme.colors,
    background: "#0b1410",
    card: "#13211b",
    cardMuted: "#0f1a15",
    text: "#e8f0ec",
    textMuted: "#a3b8ae",
    textFaint: "#6b857a",
    primary: "#4fae8c",
    primaryDark: "#b9d8ca",
    primarySoft: "#163027",
    border: "#243a31",
    dangerSoft: "#2a1414",
    warningSoft: "#2a2010",
    infoSoft: "#101c33",
    successSoft: "#0f2418",
    white: "#ffffff",
  },
} as const;

export type Theme = typeof lightTheme | typeof darkTheme;
