import { IconProps } from ".";

export function HashIcon(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M5 9h14" /><path d="M4 15h14" /><path d="M10 3 8 21" /><path d="M16 3l-2 18" />
    </svg>
  );
}
