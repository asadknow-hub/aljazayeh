import type { DepartmentKey } from "@/lib/departments/catalog";

/** A company as the frame around the pages needs it. */
export type ShellCompany = {
  id: string;
  code: string;
  name: string;
  /** What the signed-in person is there: their profession, or their part. */
  role: string;
  /** The parts of the company this person may open. */
  tiles: DepartmentKey[];
};
