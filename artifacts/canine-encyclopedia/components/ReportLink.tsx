import React from "react";
import { Alert, Linking, Text, TouchableOpacity } from "react-native";

const REPORT_EMAIL = "onjjemgifts@gmail.com";

/** Small link under anything the AI wrote, so people can tell us if it's not OK. */
export function ReportLink({ content, color = "#8a7259" }: { content: string; color?: string }) {
  const report = async () => {
    const subject = encodeURIComponent("Report AI content: What's Up Dog!");
    const body = encodeURIComponent(`What's wrong with it?\n\n\n---\nThe AI wrote:\n${content}`);
    try {
      await Linking.openURL(`mailto:${REPORT_EMAIL}?subject=${subject}&body=${body}`);
    } catch {
      Alert.alert("Report AI content", `Please email ${REPORT_EMAIL} and tell us what was wrong.`);
    }
  };
  return (
    <TouchableOpacity onPress={report} accessibilityRole="link" hitSlop={8} style={{ alignSelf: "center", paddingVertical: 6 }}>
      <Text style={{ fontSize: 12, fontFamily: "Inter_500Medium", color, textDecorationLine: "underline" }}>Report AI content</Text>
    </TouchableOpacity>
  );
}
