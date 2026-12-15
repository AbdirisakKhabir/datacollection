import { IconProps } from ".";

export function SquaresGridIcon(props: IconProps) {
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
      <rect x="3" y="3" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="9.5" y="3" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="16" y="3" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="3" y="9.5" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="9.5" y="9.5" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="16" y="9.5" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="3" y="16" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="9.5" y="16" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><rect x="16" y="16" width="5" height="5" rx="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
