"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * Which section of a page is on screen, kept in the address as `?section=`.
 * The sidebar changes it the same way, so the page and the sidebar always
 * agree, and a section can be linked to and gone back to.
 */
export function useSection<T extends string>(
  /** The section the server opened the page on. */
  initial: T,
  sections: readonly T[],
): [T, (next: T, more?: Record<string, string>) => void] {
  const searchParams = useSearchParams();
  const asked = searchParams.get("section") as T | null;
  const section = asked && sections.includes(asked) ? asked : initial;

  const select = useCallback((next: T, more: Record<string, string> = {}) => {
    const query = new URLSearchParams({ section: next, ...more });
    window.history.pushState(null, "", `?${query.toString()}`);
    window.scrollTo({ top: 0 });
  }, []);

  return [section, select];
}
