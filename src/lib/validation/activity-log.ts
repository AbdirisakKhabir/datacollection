import { z } from "zod";
import { paginationSchema } from "./common";

const optionalDate = z.preprocess(
  (v) => (v === "" || v === undefined || v === null ? undefined : v),
  z.coerce.date().optional().catch(undefined),
);

export const activityLogFilterSchema = z.object({
  userId: z.string().optional().catch(undefined),
  module: z.string().max(40).optional().catch(undefined),
  action: z.string().max(40).optional().catch(undefined),
  dateFrom: optionalDate,
  dateTo: optionalDate,
  search: z.string().trim().max(190).optional().catch(undefined),
});

export const activityLogListQuerySchema = paginationSchema.merge(
  activityLogFilterSchema,
);

export type ActivityLogFilter = z.output<typeof activityLogFilterSchema>;
export type ActivityLogListQuery = z.output<typeof activityLogListQuerySchema>;
