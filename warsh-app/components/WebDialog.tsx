import type { ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { useT } from "@i18n/index";
import { useLanguage } from "@services/language";
import { webShellMode } from "./WebPage";
import { Fonts, Radii, Spacing, WarshPalette } from "../constants/theme";

// The web dialog (Warsh Figma file › Components › "Web dialog"). From the
// tablet breakpoint up, web popups open as centred dialogs; phones and native
// keep their bottom sheets. BottomSheetModal draws the card; the pieces here
// are the parts every dialog shares.

/** Confirm: one decision, centred copy. Content: a left-aligned title over a list, settings or a form. */
export type DialogType = "confirm" | "content";

export const DIALOG_WIDTH = { confirm: 420, content: 560, wide: 720 } as const;

/** True when popups should open as centred dialogs (web, 768px and up). */
export function useWebDialog(): boolean {
  const { width } = useWindowDimensions();
  return webShellMode(width) !== "phone";
}

type DialogHeaderProps = {
  title: string;
  body?: string;
  eyebrow?: string;
  /** Shows the close button. Leave out when the dialog has its own way out below. */
  onClose?: () => void;
  closeDisabled?: boolean;
  /** Set when the title is content (a lesson name) rather than interface text. */
  rtl?: boolean;
};

/** Heading of a Content dialog. */
export function DialogHeader({ title, body, eyebrow, onClose, closeDisabled = false, rtl }: DialogHeaderProps) {
  const t = useT();
  const uiRtl = useLanguage() === "ur";
  const textDirection = rtl ?? uiRtl ? styles.rtlText : null;

  return (
    <View style={[styles.header, uiRtl && styles.headerRtl]}>
      <View style={styles.heading}>
        {eyebrow ? <Text style={[styles.eyebrow, textDirection]}>{eyebrow}</Text> : null}
        <Text style={[styles.title, textDirection]} accessibilityRole="header">{title}</Text>
        {body ? <Text style={[styles.body, textDirection]}>{body}</Text> : null}
      </View>
      {onClose ? (
        <Pressable
          onPress={onClose}
          disabled={closeDisabled}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          style={({ pressed }) => [styles.close, pressed && styles.pressed]}
        >
          <Ionicons name="close" size={22} color={WarshPalette.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Heading of a Confirm dialog: an optional icon disc over centred copy. */
export function DialogHeading({ title, body, icon }: { title: string; body?: string; icon?: ReactNode }) {
  const rtl = useLanguage() === "ur" ? styles.rtlDirection : null;
  return (
    <View style={styles.confirmHeading}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text style={[styles.title, styles.centered, rtl]} accessibilityRole="header">{title}</Text>
      {body ? <Text style={[styles.body, styles.centered, styles.confirmBody, rtl]}>{body}</Text> : null}
    </View>
  );
}

/** The quieter action under a dialog's main button. `danger` is for the choice that loses something. */
export function DialogTextButton({
  title,
  onPress,
  disabled = false,
  danger = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.textButton, pressed && styles.pressed]}
    >
      <Text style={[styles.textButtonLabel, danger && styles.textButtonDanger]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.md, marginBottom: Spacing.gutter },
  headerRtl: { flexDirection: "row-reverse" },
  heading: { flex: 1, gap: Spacing.sm },
  confirmHeading: { alignSelf: "stretch", alignItems: "center", marginBottom: Spacing.gutter },
  icon: { marginBottom: Spacing.lg },
  eyebrow: {
    color: WarshPalette.goldText,
    fontFamily: Fonts.bold,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: { color: WarshPalette.ink, fontFamily: Fonts.bold, fontSize: 20, lineHeight: 26 },
  body: { color: WarshPalette.bodyBrown, fontFamily: Fonts.regular, fontSize: 15, lineHeight: 22 },
  confirmBody: { marginTop: Spacing.sm },
  centered: { textAlign: "center" },
  // Centred copy keeps its alignment in Urdu; only the direction flips.
  rtlDirection: { writingDirection: "rtl" },
  rtlText: { textAlign: "right", writingDirection: "rtl" },
  close: { width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: Radii.full },
  textButton: {
    alignSelf: "stretch",
    minHeight: 48,
    marginTop: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radii.md,
  },
  textButtonLabel: { color: WarshPalette.navy, fontFamily: Fonts.semiBold, fontSize: 17 },
  textButtonDanger: { color: WarshPalette.wrongText },
  pressed: { backgroundColor: WarshPalette.parchmentSoft },
});
