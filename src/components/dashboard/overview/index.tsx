import { ListChecksIcon, LockIcon, UserCircleIcon, UsersIcon } from "@/icons";
import { useTranslations } from "next-intl";
import RecentActivity from "./recent-activity";
import StatCard from "./stat-card";

interface OverviewProps {
  /** Each card is null when the user may not see it. */
  users: number | null;
  surveys: number | null;
  respondents: number | null;
  roles: number | null;
  activity: { id: string; userName: string; description: string; createdAt: Date }[] | null;
  /** Live survey numbers (spec Phase 4 §4). */
  analytics?: React.ReactNode;
}

export default function Overview({ users, surveys, respondents, roles, activity, analytics }: OverviewProps) {
  const t = useTranslations("dashboard");
  const anyCard = [users, surveys, respondents, roles].some((v) => v !== null);

  return (
    <div className="space-y-6">
      {anyCard && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-6">
          {users !== null && (
            <StatCard tone="blue" label={t("cards.users")} value={users} icon={<UsersIcon />} href="/admin/users" />
          )}
          {surveys !== null && (
            <StatCard tone="green" label={t("cards.surveys")} value={surveys} icon={<ListChecksIcon />} href="/surveys" />
          )}
          {respondents !== null && (
            <StatCard tone="amber" label={t("cards.respondents")} value={respondents} icon={<UserCircleIcon />} hint={t("cards.respondentsHint")} href="/responses" />
          )}
          {roles !== null && (
            <StatCard tone="purple" label={t("cards.roles")} value={roles} icon={<LockIcon />} href="/admin/roles" />
          )}
        </div>
      )}

      {analytics}

      {activity && <RecentActivity items={activity} />}
    </div>
  );
}
