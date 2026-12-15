"use client";

import { useField } from "@/components/ui/field";
import { CheckIcon, MinusIcon } from "@/icons";
import { cn } from "@/utils";
import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { cva, type VariantProps } from "class-variance-authority";

const checkboxVariants = cva(
  "peer relative flex shrink-0 cursor-pointer items-center justify-center border border-gray-300 bg-white shadow-theme-xs outline-hidden transition-colors group-has-focus-visible/field-label:ring-0 group-has-disabled/field:opacity-50 hover:border-brand-500 focus-visible:border-brand-500 focus-visible:ring-3 focus-visible:ring-brand-500/20 disabled:cursor-not-allowed disabled:border-gray-200 disabled:bg-gray-100/50 disabled:shadow-none aria-invalid:border-red-500 aria-invalid:ring-3 aria-invalid:ring-red-500/20 data-checked:border-brand-500 data-checked:bg-brand-500 data-checked:text-white data-checked:hover:border-brand-600 data-checked:hover:bg-brand-600 data-indeterminate:border-brand-500 data-indeterminate:bg-brand-500 data-indeterminate:text-white aria-invalid:data-checked:border-red-500 aria-invalid:data-checked:bg-red-500 data-disabled:data-checked:border-brand-300 data-disabled:data-checked:bg-brand-300 data-disabled:data-checked:text-white data-disabled:data-indeterminate:border-brand-300 data-disabled:data-indeterminate:bg-brand-300 data-disabled:data-indeterminate:text-white dark:border-gray-700 dark:bg-gray-900 dark:hover:border-brand-400 dark:focus-visible:border-brand-400 dark:focus-visible:ring-brand-500/30 dark:disabled:border-gray-800 dark:disabled:bg-gray-800/50 dark:aria-invalid:border-red-500/50 dark:aria-invalid:ring-red-500/40 dark:data-checked:border-brand-500 dark:data-checked:bg-brand-500 dark:data-checked:hover:border-brand-600 dark:data-checked:hover:bg-brand-600 dark:data-indeterminate:border-brand-500 dark:data-indeterminate:bg-brand-500 dark:data-disabled:data-checked:border-brand-500/40 dark:data-disabled:data-checked:bg-brand-500/40 dark:data-disabled:data-checked:text-white/80 dark:data-disabled:data-indeterminate:border-brand-500/40 dark:data-disabled:data-indeterminate:bg-brand-500/40 dark:data-disabled:data-indeterminate:text-white/80",
  {
    variants: {
      size: {
        // 16px box with a larger invisible hit area.
        default: "size-4 rounded-md after:absolute after:-inset-x-3 after:-inset-y-2 [&_svg]:size-3",
        // 20px box with a 40×40px hit area (permission matrix).
        lg: "size-5 rounded-md after:absolute after:-inset-2.5 [&_svg]:size-3.5",
      },
    },
    defaultVariants: { size: "default" },
  },
);

function Checkbox({
  className,
  id,
  size,
  ...props
}: CheckboxPrimitive.Root.Props & VariantProps<typeof checkboxVariants>) {
  const field = useField();
  const resolvedId = id ?? field?.id;

  return (
    <CheckboxPrimitive.Root
      id={resolvedId}
      data-slot="checkbox"
      className={cn(checkboxVariants({ size }), className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none"
      >
        {props.indeterminate ? (
          <MinusIcon className="stroke-[1.5px]" />
        ) : (
          <CheckIcon className="stroke-[1.5px]" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox, checkboxVariants };
