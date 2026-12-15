export interface CategoryRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  surveysCount: number;
  createdAt: string;
  updatedAt: string;
}
