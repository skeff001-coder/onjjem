// The app's colours and lettering, matched to onjjem.com.
export const ACCENT = "#D6304A";
export const INK = "#1C1A18";
export const MUTED = "#57504A";
export const LINE = "#E5DED3";
export const SOFT = "#F1ECE3";
export const SAND = "#F5F1EA";
export const PAPER = "#FCFBF8";
export const WHITE = "#FFFFFF";
export const GREEN = "#2F6B4F";
export const STAR = "#B8640A";
export const BUTTON = ["#C5213D", "#D6304A", "#E2455B"] as const;

export const F = {
  head: "PlayfairDisplay_600SemiBold",
  headItalic: "PlayfairDisplay_500Medium_Italic",
  text: "Figtree_400Regular",
  medium: "Figtree_500Medium",
  semi: "Figtree_600SemiBold",
};

// How far words can grow when someone turns up the text size on their phone. Headings are
// already big, so they grow less. This is what stops names being cut off or left on their own.
export const GROW = 1.25;
export const GROW_NAME = 1.15;
export const GROW_HEAD = 1.1;
