import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn, getInitials } from "@/utils";

interface UserAvatarProps {
  name: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "default" | "lg" | "xl";
  className?: string;
}

export default function UserAvatar({ name, avatarUrl, size = "default", className }: UserAvatarProps) {
  return (
    <Avatar size={size} className={className}>
      {avatarUrl && <AvatarImage src={avatarUrl} alt={name} />}
      <AvatarFallback className={cn("bg-brand-50 font-medium text-brand-600 dark:bg-brand-500/15 dark:text-brand-400")}>
        {getInitials(name || "?")}
      </AvatarFallback>
    </Avatar>
  );
}
