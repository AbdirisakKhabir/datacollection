"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "__all__";

export interface Option {
  value: string;
  label: string;
}

interface OptionSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  /** Label of the "no filter" choice; omit to make a value required. */
  allLabel?: string;
  placeholder?: string;
  ariaLabel?: string;
  id?: string;
  className?: string;
  size?: "sm" | "default" | "lg";
  disabled?: boolean;
  invalid?: boolean;
}

/** Single-choice dropdown over plain string options ("" = none/all). */
export default function OptionSelect({
  value,
  onChange,
  options,
  allLabel,
  placeholder,
  ariaLabel,
  id,
  className,
  size = "default",
  disabled,
  invalid,
}: OptionSelectProps) {
  const items: Record<string, string> = Object.fromEntries(options.map((o) => [o.value, o.label]));
  if (allLabel) items[ALL] = allLabel;

  return (
    <Select
      items={items}
      value={value || (allLabel ? ALL : null)}
      onValueChange={(next) => onChange(!next || next === ALL ? "" : String(next))}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        size={size}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        className={className}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allLabel && <SelectItem value={ALL}>{allLabel}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
