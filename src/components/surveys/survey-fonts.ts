import type { SurveyFont, TextSize } from "@/server/survey-engine";
import { Lato, Merriweather, Noto_Sans, Open_Sans, Outfit, Roboto } from "next/font/google";

// Self-hosted by next/font; only downloaded when a survey uses them.
const outfit = Outfit({ subsets: ["latin"], display: "swap", preload: false });
const roboto = Roboto({ subsets: ["latin"], weight: ["400", "500", "700"], style: ["normal", "italic"], display: "swap", preload: false });
const openSans = Open_Sans({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const notoSans = Noto_Sans({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", preload: false });
const lato = Lato({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], display: "swap", preload: false });
const merriweather = Merriweather({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], display: "swap", preload: false });

/** Font family names (proper nouns, not translated). */
export const FONT_LABELS: Record<SurveyFont, string> = {
  outfit: "Outfit",
  roboto: "Roboto",
  open_sans: "Open Sans",
  noto_sans: "Noto Sans",
  lato: "Lato",
  merriweather: "Merriweather",
};

export const FONT_CLASS: Record<SurveyFont, string> = {
  outfit: outfit.className,
  roboto: roboto.className,
  open_sans: openSans.className,
  noto_sans: notoSans.className,
  lato: lato.className,
  merriweather: merriweather.className,
};

/** Question text size in the web form. */
export const QUESTION_SIZE: Record<TextSize, string> = {
  sm: "text-sm",
  md: "text-base",
  lg: "text-lg",
};
