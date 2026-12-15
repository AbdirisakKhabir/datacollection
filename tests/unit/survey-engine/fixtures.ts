import type { OptionDef, QuestionDef, QuestionType, SurveyDefinition } from "@/shared/survey-engine";

export function opt(key: string, so: string, en: string, extra: Partial<OptionDef> = {}): OptionDef {
  return { key, value: key, isOther: false, labels: { so, en }, ...extra };
}

export function q(key: string, type: QuestionType, so: string, en: string, extra: Partial<QuestionDef> = {}): QuestionDef {
  return {
    key,
    type,
    isRequired: true,
    allowOther: false,
    texts: { so: { text: so }, en: { text: en } },
    options: [],
    rules: [],
    ...extra,
  };
}

/** A small survey with one question of each type. */
export function sampleSurvey(overrides: Partial<SurveyDefinition> = {}): SurveyDefinition {
  return {
    versionId: "v1",
    defaultLanguage: "so",
    languages: ["so", "en"],
    texts: {
      so: { intro: "Ku soo dhawoow sahankan.", thankYou: "Mahadsanid!" },
      en: { intro: "Welcome to this survey.", thankYou: "Thank you!" },
    },
    questions: [
      q("q_network", "SINGLE_CHOICE", "Sidee u qiimaysaa shabakadda?", "How do you rate the network?", {
        options: [opt("opt_good", "Fiican", "Good"), opt("opt_ok", "Dhexdhexaad", "Okay"), opt("opt_poor", "Liita", "Poor")],
      }),
      q("q_services", "MULTIPLE_CHOICE", "Adeegyadee isticmaashaa?", "Which services do you use?", {
        options: [opt("opt_zaad", "ZAAD", "ZAAD"), opt("opt_data", "Internet", "Data"), opt("opt_voice", "Wac", "Calls")],
        minSelections: 1,
        maxSelections: 3,
      }),
      q("q_comment", "TEXT", "Faallo?", "Any comment?", { isRequired: false, maxLength: 100 }),
      q("q_age", "NUMBER", "Da'daada?", "Your age?", { minValue: 15, maxValue: 99 }),
      q("q_rating", "RATING", "Qiimee adeegga", "Rate the service", {
        texts: {
          so: { text: "Qiimee adeegga", lowLabel: "Aad u liita", highLabel: "Aad u fiican" },
          en: { text: "Rate the service", lowLabel: "Very poor", highLabel: "Excellent" },
        },
      }),
      q("q_nps", "NPS", "Ma kula talin lahayd?", "Would you recommend us?"),
      q("q_again", "YES_NO", "Mar kale ma isticmaali lahayd?", "Would you use it again?"),
    ],
    ...overrides,
  };
}
