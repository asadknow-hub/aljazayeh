/** One thing waiting on the signed-in person. */
export type MyTask = {
  kind: "job" | "leave" | "form" | "notice";
  href: string;
  title: string;
  detail: string;
  /** What opening it leads to: "Open and sign". */
  action: string;
};
