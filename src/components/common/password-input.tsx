"use client";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { EyeCloseIcon, EyeIcon } from "@/icons";
import { useTranslations } from "next-intl";
import { useState } from "react";

type PasswordInputProps = Omit<React.ComponentProps<typeof InputGroupInput>, "type">;

/** Password field with a show/hide toggle. */
export default function PasswordInput(props: PasswordInputProps) {
  const t = useTranslations("common");
  const [visible, setVisible] = useState(false);

  return (
    <InputGroup>
      <InputGroupInput {...props} type={visible ? "text" : "password"} />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          size="icon-xs"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t("hide") : t("show")}
          aria-pressed={visible}
          className="text-gray-500 dark:text-gray-400"
        >
          {visible ? <EyeIcon className="text-current" /> : <EyeCloseIcon className="text-current" />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
