"use client";

import { useState } from "react";
import type { InterviewLocal, SurveyLocal } from "@/field/db";
import { phoneRegex, useAppSettings } from "@/field/app-settings";
import { cn } from "@/utils";
import BigButton from "../big-button";
import { useField } from "../context";
import Screen from "../screen";

interface DetailsStepProps {
  interview: InterviewLocal;
  survey: SurveyLocal;
  regionName: string;
  onNext: (respondent: InterviewLocal["respondent"]) => void;
}

/** Region (fixed by the assignment), customer type and phone, as the survey asks (spec §4.3). */
export default function DetailsStep({ interview, survey, regionName, onNext }: DetailsStepProps) {
  const { t } = useField();
  const rules = useAppSettings();
  const [type, setType] = useState(interview.respondent.customerType ?? "");
  const [phone, setPhone] = useState(interview.respondent.phone?.replace(/^\+252/, "") ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const ask = survey.settings;

  const next = () => {
    const e: Record<string, string> = {};
    if (ask.askCustomerType === "REQUIRED" && !type) e.type = t("interview.required");
    const full = phone.trim() ? `+252${phone.replace(/\D/g, "").replace(/^252/, "").replace(/^0/, "")}` : "";
    if (ask.askPhone === "REQUIRED" && !full) e.phone = t("interview.required");
    if (full && !phoneRegex(rules).test(full)) e.phone = t("interview.phoneInvalid");
    setErrors(e);
    if (Object.keys(e).length) return;
    onNext({ regionId: interview.respondent.regionId, customerType: (type || undefined) as "prepaid" | "postpaid" | undefined, phone: full || undefined });
  };

  return (
    <Screen title={t("interview.details")}>
      <div className="rounded-2xl border-2 border-gray-200 bg-gray-50 p-4 text-base">
        <span className="font-semibold">{t("interview.region")}:</span> {regionName}
      </div>
      {ask.askCustomerType !== "OFF" && (
        <fieldset className="space-y-2">
          <legend className="text-lg font-semibold text-gray-900">
            {t("interview.customerType")} {ask.askCustomerType === "OPTIONAL" && <span className="font-normal text-gray-500">{t("interview.optional")}</span>}
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(["prepaid", "postpaid"] as const).map((c) => (
              <button key={c} type="button" onClick={() => setType(type === c ? "" : c)} className={cn("min-h-14 rounded-xl border-2 text-lg font-semibold", type === c ? "border-status-live bg-status-live/10" : "border-gray-300")}>
                {t(`interview.${c}`)}
              </button>
            ))}
          </div>
          {errors.type && <p role="alert" className="text-base text-red-700">{errors.type}</p>}
        </fieldset>
      )}
      {ask.askPhone !== "OFF" && (
        <label className="block space-y-2 text-lg font-semibold text-gray-900">
          <span>
            {t("interview.phone")} {ask.askPhone === "OPTIONAL" && <span className="font-normal text-gray-500">{t("interview.optional")}</span>}
          </span>
          <div className="flex items-center rounded-xl border-2 border-gray-300 focus-within:border-status-live">
            <span className="px-3 text-gray-500" dir="ltr">+252</span>
            <input type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="63 4000 123" className="min-h-14 w-full border-0 bg-transparent text-lg focus:ring-0" />
          </div>
          {errors.phone && <p role="alert" className="text-base font-normal text-red-700">{errors.phone}</p>}
        </label>
      )}
      <BigButton onClick={next}>{t("interview.next")}</BigButton>
    </Screen>
  );
}
