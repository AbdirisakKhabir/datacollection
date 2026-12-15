"use client";

import type { PublicMessages } from "@/lib/public-messages";
import { cn } from "@/utils";
import type { PublicSurveyInfo } from "./types";

export interface DetailsValue {
  regionId: string;
  customerType: "" | "prepaid" | "postpaid";
  phone: string;
}

interface RespondentDetailsProps {
  info: PublicSurveyInfo;
  m: PublicMessages;
  value: DetailsValue;
  errors: Record<string, string>;
  onChange: (value: DetailsValue) => void;
}

const fieldClass =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 focus:border-status-live focus:ring-1 focus:ring-status-live";

function Label({ text, optional, m, htmlFor }: { text: string; optional: boolean; m: PublicMessages; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-gray-800">
      {text}
      {optional ? <span className="ms-1 font-normal text-gray-500">{m.optional}</span> : <span className="ms-1 text-red-600">*</span>}
    </label>
  );
}

function FieldError({ text }: { text?: string }) {
  return text ? (
    <p role="alert" className="mt-1.5 text-xs text-red-600">
      {text}
    </p>
  ) : null;
}

/** "About you": region, customer type and phone, as the survey asks. */
export default function RespondentDetails({ info, m, value, errors, onChange }: RespondentDetailsProps) {
  const askRegion = info.ask.region !== "OFF" && !info.presetRegion && info.regions.length > 0;
  const askType = info.ask.customerType !== "OFF";
  const askPhone = info.ask.phone !== "OFF";
  if (!askRegion && !askType && !askPhone) return null;

  return (
    <section className="space-y-5 rounded-lg border border-gray-200 bg-white p-5 shadow-theme-xs sm:p-6">
      <h2 className="text-base font-semibold text-gray-900">{m.aboutYou}</h2>

      {askRegion && (
        <div>
          <Label text={m.region} optional={info.ask.region === "OPTIONAL"} m={m} htmlFor="pd-region" />
          <select
            id="pd-region"
            value={value.regionId}
            onChange={(e) => onChange({ ...value, regionId: e.target.value })}
            className={cn(fieldClass, errors.regionId && "border-red-500")}
          >
            <option value="">{m.chooseRegion}</option>
            {info.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
          <FieldError text={errors.regionId} />
        </div>
      )}

      {askType && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-gray-800">
            {m.customerType}
            {info.ask.customerType === "OPTIONAL" ? (
              <span className="ms-1 font-normal text-gray-500">{m.optional}</span>
            ) : (
              <span className="ms-1 text-red-600">*</span>
            )}
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(["prepaid", "postpaid"] as const).map((type) => (
              <label
                key={type}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2.5 text-sm",
                  value.customerType === type ? "border-status-live bg-status-live/5 text-gray-900" : "border-gray-300 text-gray-700",
                )}
              >
                <input
                  type="radio"
                  name="pd-type"
                  checked={value.customerType === type}
                  onChange={() => onChange({ ...value, customerType: type })}
                  className="text-status-live focus:ring-status-live"
                />
                {m[type]}
              </label>
            ))}
          </div>
          <FieldError text={errors.customerType} />
        </fieldset>
      )}

      {askPhone && (
        <div>
          <Label text={m.phone} optional={info.ask.phone === "OPTIONAL"} m={m} htmlFor="pd-phone" />
          <div className={cn("flex items-center rounded-md border border-gray-300 bg-white focus-within:border-status-live focus-within:ring-1 focus-within:ring-status-live", errors.phone && "border-red-500")}>
            <span className="border-e border-gray-200 px-3 text-sm text-gray-500" dir="ltr">
              +252
            </span>
            <input
              id="pd-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              dir="ltr"
              placeholder="63 4000 123"
              value={value.phone}
              onChange={(e) => onChange({ ...value, phone: e.target.value })}
              className="w-full border-0 bg-transparent px-3 py-2.5 text-sm text-gray-800 focus:ring-0"
            />
          </div>
          <FieldError text={errors.phone} />
        </div>
      )}
    </section>
  );
}
