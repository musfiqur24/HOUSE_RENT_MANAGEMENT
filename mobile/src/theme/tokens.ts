export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;

export const lightTheme = {
  dark: false,
  colors: {
    background: "#ffffff",
    card: "#fffdf9",
    cardMuted: "#faf6ef",
    text: "#2f261f",
    textMuted: "#6b5d50",
    textFaint: "#b8a48b",
    primary: "#176b52",
    primaryDark: "#0b3528",
    primarySoft: "#eef5f1",
    border: "#e8dac5",
    danger: "#b3362d",
    dangerSoft: "#f9e9e6",
    warning: "#d9822b",
    warningSoft: "#fdf3e7",
    info: "#1d4ed8",
    infoSoft: "#eff6ff",
    success: "#176b52",
    successSoft: "#eef5f1",
    overlay: "rgba(47,38,31,0.45)",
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
