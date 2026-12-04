"use client";

import type { Department } from "@bluetech/shared";
import { HRMS_ROUTES } from "@bluetech/shared";
import { useAuth } from "./auth";
import { useResource } from "./use-resource";

/** Active department names for dropdowns (managed in Settings). */
export function useDepartments(): string[] {
  const { request } = useAuth();
  const res = useResource(() => request<Department[]>(HRMS_ROUTES.departments, { query: { active: true } }), []);
  return res.data?.map((d) => d.name) ?? [];
}
