import type { QuestionDef, SurveyDefinition } from "../src/server/survey-engine/types";

type Content = Pick<SurveyDefinition, "texts" | "questions">;

const o = (key: string, so: string, en: string) => ({ key, value: key.replace(/^opt_/, ""), isOther: false, labels: { so, en } });
const q = (key: string, type: QuestionDef["type"], so: string, en: string, extra: Partial<QuestionDef> = {}): QuestionDef => ({
  key,
  type,
  isRequired: true,
  allowOther: false,
  texts: { so: { text: so }, en: { text: en } },
  options: [],
  rules: [],
  ...extra,
});

const texts = {
  so: {
    intro: "Telesom waxay rabtaa inay hagaajiso adeegyadeeda. Fadlan ka jawaab su'aalahan gaagaaban.",
    thankYou: "Mahadsanid waqtigaaga! Jawaabahaagu waxay naga caawinayaan inaan adeeg wanaagsan ku siino.",
    retry: null,
  },
  en: {
    intro: "Telesom wants to improve its services. Please answer these short questions.",
    thankYou: "Thank you for your time! Your answers help us serve you better.",
    retry: null,
  },
};

export const networkSurvey: Content = {
  texts,
  questions: [
    q("q_network_quality", "SINGLE_CHOICE", "Sidee u qiimaysaa tayada shabakadda Telesom?", "How do you rate Telesom's network quality?", {
      options: [o("opt_good", "Fiican", "Good"), o("opt_ok", "Dhexdhexaad", "Okay"), o("opt_poor", "Liita", "Poor")],
      rules: [
        {
          match: "ALL",
          action: "GO_TO",
          targetKey: "q_problems",
          conditions: [{ source: "answer", questionKey: "q_network_quality", operator: "is", value: "opt_poor" }],
        },
      ],
    }),
    q("q_area", "SINGLE_CHOICE", "Xaggee inta badan ka isticmaashaa?", "Where do you use it most?", {
      options: [o("opt_home", "Guriga", "Home"), o("opt_work", "Shaqada", "Work"), o("opt_travel", "Safarka", "Travelling")],
      rules: [{ match: "ALL", action: "GO_TO", targetKey: "q_speed", conditions: [] }],
    }),
    q("q_problems", "MULTIPLE_CHOICE", "Dhibaatooyinkee la kulantay?", "Which problems have you had?", {
      minSelections: 1,
      maxSelections: 3,
      options: [
        o("opt_drops", "Wicitaanno go'a", "Dropped calls"),
        o("opt_slow", "Internet gaabis ah", "Slow internet"),
        o("opt_nosignal", "Shabakad la'aan", "No signal"),
        o("opt_sms", "Fariimo aan gaarin", "SMS not delivered"),
      ],
    }),
    q("q_speed", "RATING", "Qiimee xawaaraha internetka", "Rate the internet speed", {
      texts: {
        so: { text: "Qiimee xawaaraha internetka", lowLabel: "Aad u liita", highLabel: "Aad u fiican" },
        en: { text: "Rate the internet speed", lowLabel: "Very poor", highLabel: "Excellent" },
      },
    }),
    q("q_nps", "NPS", "Intee la eg ayaad ugu talin lahayd Telesom saaxiibkaa?", "How likely are you to recommend Telesom to a friend?", {
      texts: {
        so: { text: "Intee la eg ayaad ugu talin lahayd Telesom saaxiibkaa?", lowLabel: "Ma dhici karto", highLabel: "Aad u badan" },
        en: { text: "How likely are you to recommend Telesom to a friend?", lowLabel: "Not likely", highLabel: "Very likely" },
      },
    }),
    q("q_postpaid_billing", "YES_NO", "Ma ku qanacsan tahay biilka postpaid-ka?", "Are you happy with postpaid billing?", {
      displayConditions: {
        match: "ALL",
        conditions: [{ source: "respondent", field: "customer_type", operator: "is", value: "postpaid" }],
      },
    }),
    q("q_comment", "TEXT", "Wax kale oo aad rabto inaad noo sheegto?", "Anything else you'd like to tell us?", {
      isRequired: false,
      maxLength: 250,
    }),
  ],
};

export const zaadSurvey: Content = {
  texts,
  questions: [
    q("q_zaad_use", "YES_NO", "Ma isticmaashaa ZAAD?", "Do you use ZAAD?", {
      rules: [
        {
          match: "ALL",
          action: "END",
          conditions: [{ source: "answer", questionKey: "q_zaad_use", operator: "is", value: "no" }],
        },
      ],
    }),
    q("q_zaad_freq", "SINGLE_CHOICE", "Intee jeer ayaad isticmaashaa ZAAD?", "How often do you use ZAAD?", {
      options: [o("opt_daily", "Maalin kasta", "Every day"), o("opt_weekly", "Toddobaadkii", "Every week"), o("opt_monthly", "Bishii", "Every month")],
    }),
    q("q_zaad_services", "MULTIPLE_CHOICE", "Maxaad ugu isticmaashaa ZAAD?", "What do you use ZAAD for?", {
      options: [
        o("opt_send", "Lacag dirid", "Sending money"),
        o("opt_bills", "Bixinta biilasha", "Paying bills"),
        o("opt_shop", "Wax iibsasho", "Shopping"),
        o("opt_airtime", "Kaarka hadalka", "Airtime"),
      ],
    }),
    q("q_zaad_ease", "RATING", "Sidee u fudud tahay isticmaalka ZAAD?", "How easy is ZAAD to use?", {
      texts: {
        so: { text: "Sidee u fudud tahay isticmaalka ZAAD?", lowLabel: "Aad u adag", highLabel: "Aad u fudud" },
        en: { text: "How easy is ZAAD to use?", lowLabel: "Very hard", highLabel: "Very easy" },
      },
    }),
    q("q_zaad_amount", "NUMBER", "Imisa jeer ayaad isticmaashay ZAAD toddobaadkan?", "How many times did you use ZAAD this week?", {
      minValue: 0,
      maxValue: 100,
    }),
    q("q_zaad_idea", "TEXT", "Sideen u hagaajin karnaa ZAAD?", "How could we improve ZAAD?", { isRequired: false, maxLength: 250 }),
  ],
};

export const bundleSurvey: Content = {
  texts,
  questions: [
    q("q_bundle_type", "SINGLE_CHOICE", "Xirmadee ayaad iibsataa inta badan?", "Which bundle do you buy most?", {
      options: [o("opt_daily", "Maalinle", "Daily"), o("opt_weekly", "Toddobaadle", "Weekly"), o("opt_monthly", "Bille", "Monthly")],
    }),
    q("q_bundle_value", "RATING", "Qiimee qiimaha xirmooyinka", "Rate the value of our bundles", {
      texts: {
        so: { text: "Qiimee qiimaha xirmooyinka", lowLabel: "Qaali", highLabel: "Jaban" },
        en: { text: "Rate the value of our bundles", lowLabel: "Expensive", highLabel: "Good value" },
      },
    }),
    q("q_bundle_enough", "YES_NO", "Xirmadu ma kugu filan tahay?", "Is your bundle enough for you?"),
    q("q_bundle_gb", "NUMBER", "Imisa GB ayaad isticmaashaa bishii?", "How many GB do you use per month?", { minValue: 0, maxValue: 500 }),
    q("q_bundle_nps", "NPS", "Intee la eg ayaad ugu talin lahayd xirmooyinkayaga?", "How likely are you to recommend our bundles?"),
    q("q_bundle_comment", "TEXT", "Faallo kale?", "Any other comments?", { isRequired: false, maxLength: 250 }),
  ],
};
