import type { CreateUserInput } from "@/lib/validation/user";

/** Form values: the create schema's input (edit simply ignores the password fields). */
export type UserFormValues = Omit<CreateUserInput, "regionIds" | "generatePassword" | "phone"> & {
  regionIds: string[];
  generatePassword: boolean;
  phone: string;
};
