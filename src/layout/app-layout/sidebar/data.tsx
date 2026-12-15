import { AlertTriangleIcon, DocIcon, GaugeIcon, GearIcon, KeyIcon, MapIcon, PieChartIcon, InboxIcon, LayoutGridIcon, ListChecksIcon, LockIcon, SmartphoneIcon, TagIcon, TimeIcon, UsersIcon } from "@/icons";
import type { NavItem } from "./types";

export const navItems: NavItem[] = [
  {
    icon: <LayoutGridIcon className="size-6" />,
    key: "dashboard",
    path: "/",
    permission: "dashboard.view",
  },
  {
    icon: <DocIcon className="size-6" />,
    key: "docs",
    path: "/docs",
    permission: "dashboard.view",
  },
];

export const surveyItems: NavItem[] = [
  {
    icon: <ListChecksIcon className="size-6" />,
    key: "surveys",
    path: "/surveys",
    permission: "surveys.view",
  },
  {
    icon: <TagIcon className="size-6" />,
    key: "surveyCategories",
    path: "/surveys/categories",
    permission: "surveys.view",
  },
];

export const dataCollectionItems: NavItem[] = [
  {
    icon: <InboxIcon className="size-6" />,
    key: "responses",
    path: "/responses",
    permission: "responses.view",
  },
  {
    icon: <AlertTriangleIcon className="size-6" />,
    key: "dataQuality",
    path: "/data-quality",
    permission: "data_quality.view",
  },
  {
    icon: <SmartphoneIcon className="size-6" />,
    key: "fieldWork",
    path: "/field-assignments",
    permission: "field_assignments.view",
  },
];

export const analyticsItems: NavItem[] = [
  {
    icon: <PieChartIcon className="size-6" />,
    key: "reports",
    permission: "reports.view",
    subItems: [
      { key: "savedReports", path: "/reports", permission: "reports.view" },
      { key: "primaryAnalysis", path: "/reports/primary-analysis", permission: "reports.view" },
      { key: "surveyReport", path: "/reports/survey-report", permission: "reports.view" },
      { key: "responseReport", path: "/reports/response-report", permission: "reports.view" },
      { key: "insights", path: "/reports/insights", permission: "reports.view" },
    ],
  },
];

export const administrationItems: NavItem[] = [
  {
    icon: <UsersIcon className="size-6" />,
    key: "users",
    path: "/admin/users",
    permission: "users.view",
  },
  {
    icon: <LockIcon className="size-6" />,
    key: "roles",
    path: "/admin/roles",
    permission: "roles.view",
  },
  {
    icon: <TimeIcon className="size-6" />,
    key: "activityLog",
    path: "/admin/activity-log",
    permission: "activity_log.view",
  },
  {
    icon: <MapIcon className="size-6" />,
    key: "regions",
    path: "/admin/regions",
    permission: "regions.view",
  },
  {
    icon: <GearIcon className="size-6" />,
    key: "settings",
    path: "/admin/settings",
    permission: "settings.view",
  },
  {
    icon: <KeyIcon className="size-6" />,
    key: "privacy",
    path: "/admin/privacy",
    permission: "responses.delete",
  },
  {
    icon: <LockIcon className="size-6" />,
    key: "security",
    path: "/admin/security",
    permission: "security.view",
  },
  {
    icon: <GaugeIcon className="size-6" />,
    key: "system",
    path: "/admin/system",
    permission: "settings.view",
  },
];

const matches = (path: string, pathname: string) =>
  path === "/" ? pathname === "/" : pathname === path || pathname.startsWith(`${path}/`);

/**
 * True when `pathname` is the item's page or one of its sub-pages, unless a
 * more specific menu item matches (e.g. /surveys/categories is "Categories",
 * not "Surveys").
 */
export function isPathActive(itemPath: string, pathname: string) {
  if (!matches(itemPath, pathname)) return false;
  const all = [...navItems, ...surveyItems, ...dataCollectionItems, ...analyticsItems, ...administrationItems].flatMap((i) => [i.path, ...(i.subItems ?? []).map((s) => s.path)]);
  return !all.some((p) => p && p !== itemPath && p.length > itemPath.length && matches(p, pathname));
}
