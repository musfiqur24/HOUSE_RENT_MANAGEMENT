import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type ViewStyle } from "react-native";
import { useTheme } from "@/theme/ThemeProvider";
import { radius, spacing } from "@/theme/tokens";

type ButtonProps = PressableProps & {
  label: string;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  loading?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, variant = "primary", loading, disabled, compact, style, ...rest }: ButtonProps) {
  const theme = useTheme();
  const background = variant === "primary" ? theme.colors.primary : variant === "danger" ? theme.colors.danger : variant === "secondary" ? theme.colors.card : "transparent";
  const foreground = variant === "primary" || variant === "danger" ? "#fff" : variant === "secondary" ? theme.colors.text : theme.colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        {
          backgroundColor: background,
          borderColor: variant === "secondary" ? theme.colors.border : "transparent",
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
      {...rest}
    >
      {loading ? <ActivityIndicator color={foreground} /> : <Text style={[styles.buttonText, { color: foreground }]}>{label}</Text>}
    </Pressable>
  );
}

type InputProps = TextInputProps & { label?: string; error?: string };

export function Input({ label, error, style, ...rest }: InputProps) {
  const theme = useTheme();
  return (
    <View style={{ gap: 4 }}>
      {label ? <Text style={[styles.label, { color: theme.colors.textMuted }]}>{label}</Text> : null}
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.colors.textFaint}
        style={[
          styles.input,
          { backgroundColor: theme.colors.card, borderColor: error ? theme.colors.danger : theme.colors.border, color: theme.colors.text },
          style,
        ]}
        {...rest}
      />
      {error ? <Text style={{ color: theme.colors.danger, fontSize: 12 }}>{error}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  return <View style={[styles.card, { backgroundColor: theme.colors.card, borderColor: theme.colors.border }, style]}>{children}</View>;
}

export function Badge({ label, tone = "slate" }: { label: string; tone?: "green" | "amber" | "red" | "blue" | "slate" }) {
  const theme = useTheme();
  const map = {
    green: { background: theme.colors.successSoft, color: theme.colors.success },
    amber: { background: theme.colors.warningSoft, color: theme.colors.warning },
    red: { background: theme.colors.dangerSoft, color: theme.colors.danger },
    blue: { background: theme.colors.infoSoft, color: theme.colors.info },
    slate: { background: theme.colors.cardMuted, color: theme.colors.textMuted },
  } as const;
  return (
    <View style={{ backgroundColor: map[tone].background, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2, alignSelf: "flex-start" }}>
      <Text style={{ color: map[tone].color, fontSize: 11, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

export function statusTone(status: string): "green" | "amber" | "red" | "blue" | "slate" {
  if (status === "PAID" || status === "CONFIRMED" || status === "ACTIVE") return "green";
  if (status === "PARTIALLY_PAID" || status === "PENDING_CONFIRMATION") return "amber";
  if (status === "OVERDUE" || status === "REJECTED" || status === "REVERSED") return "red";
  if (status === "ISSUED") return "blue";
  return "slate";
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  const theme = useTheme();
  return (
    <View style={[styles.empty, { borderColor: theme.colors.border }]}>
      <Text style={{ color: theme.colors.textMuted, fontWeight: "600", textAlign: "center" }}>{title}</Text>
      {hint ? <Text style={{ color: theme.colors.textFaint, fontSize: 12, marginTop: 4, textAlign: "center" }}>{hint}</Text> : null}
    </View>
  );
}

export function Skeleton({ height = 16, width = "100%" }: { height?: number; width?: number | `${number}%` }) {
  const theme = useTheme();
  return <View style={{ height, width, borderRadius: radius.sm, backgroundColor: theme.colors.cardMuted }} />;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm }}>
      <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: "700" }}>{children}</Text>
      {right}
    </View>
  );
}

export function Divider() {
  const theme = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border, marginVertical: spacing.md }} />;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
  },
  buttonCompact: { minHeight: 36, paddingHorizontal: spacing.md },
  buttonText: { fontSize: 15, fontWeight: "600" },
  label: { fontSize: 12, fontWeight: "600" },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: 15,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
  },
  empty: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: "center",
  },
});
