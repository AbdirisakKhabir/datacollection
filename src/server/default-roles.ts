import { ALL_PERMISSIONS, type Permission } from "./access";

export const SUPER_ADMIN_ROLE = "Super Admin";

export interface DefaultRole {
  name: string;
  description: string;
  isLocked: boolean;
  permissions: Permission[];
}

/** The five seeded roles (spec section 4.2). */
export const DEFAULT_ROLES: DefaultRole[] = [
  {
    name: SUPER_ADMIN_ROLE,
    description: "Full access to everything. Can't be changed.",
    isLocked: true,
    permissions: [...ALL_PERMISSIONS],
  },
  {
    name: "Admin",
    description: "Manages users, surveys and settings. Can view roles.",
    isLocked: false,
    permissions: ALL_PERMISSIONS.filter(
      (p) => !["roles.create", "roles.update", "roles.delete", "security.update"].includes(p),
    ),
  },
  {
    name: "Survey Manager",
    description: "Builds and sends surveys, reviews responses and reports.",
    isLocked: false,
    permissions: [
      "dashboard.view",
      "surveys.view",
      "surveys.create",
      "surveys.update",
      "surveys.delete",
      "surveys.publish",
      "distributions.view",
      "distributions.create",
      "distributions.update",
      "distributions.delete",
      "responses.view",
      "responses.update",
      "responses.export",
      "data_quality.view",
      "data_quality.approve",
      "field_assignments.view",
      "field_assignments.create",
      "field_assignments.update",
      "field_assignments.delete",
      "reports.view",
      "reports.export",
      "regions.view",
    ],
  },
  {
    name: "Field Agent",
    description: "Collects responses in the field for assigned surveys.",
    isLocked: false,
    permissions: [
      "dashboard.view",
      "surveys.view",
      "responses.view",
      "responses.create",
      "field_assignments.view",
    ],
  },
  {
    name: "Viewer",
    description: "Read-only access to surveys, responses and reports.",
    isLocked: false,
    permissions: [
      "dashboard.view",
      "surveys.view",
      "distributions.view",
      "responses.view",
      "data_quality.view",
      "field_assignments.view",
      "reports.view",
      "reports.export",
      "regions.view",
    ],
  },
];

export const DEFAULT_REGIONS = [
  { code: "AW", name: "Awdal" },
  { code: "MJ", name: "Maroodijeex" },
  { code: "SX", name: "Saaxil" },
  { code: "TG", name: "Togdheer" },
  { code: "SN", name: "Sanaag" },
  { code: "SL", name: "Sool" },
];
