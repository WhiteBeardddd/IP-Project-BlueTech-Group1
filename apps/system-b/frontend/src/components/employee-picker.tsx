"use client";

import type { Employee, EmployeeSummary, Paginated } from "@bluetech/shared";
import { HRMS_ROUTES } from "@bluetech/shared";
import { useEffect, useId, useState } from "react";
import { useAuth } from "@/lib/auth";

/** Type-to-search employee field. Calls onChange with the chosen employee (or null when cleared). */
export default function EmployeePicker({ value, onChange, label = "Employee" }: { value: EmployeeSummary | null; onChange: (e: EmployeeSummary | null) => void; label?: string }) {
  const { request } = useAuth();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Employee[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      request<Paginated<Employee>>(HRMS_ROUTES.employees, { query: { search: query.trim(), pageSize: 8 }, signal: controller.signal })
        .then((page) => { setResults(page.data); setActive(0); })
        .catch(() => {});
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, open, request]);

  function choose(e: Employee) {
    onChange({ id: e.id, employee_id: e.employee_id, full_name: e.full_name, position: e.position, department: e.department });
    setOpen(false);
    setQuery("");
  }

  if (value) {
    return (
      <div className="field">
        <span>{label}</span>
        <div className="picked"><span><strong>{value.full_name}</strong> <span className="muted mono">{value.employee_id}</span></span><button type="button" className="link" onClick={() => onChange(null)}>Change</button></div>
      </div>
    );
  }

  return (
    <label className="field picker">
      <span>{label}</span>
      <input
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder="Search by name or EMP-…"
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && open && results[active]) { e.preventDefault(); choose(results[active]); }
        }}
      />
      {open && results.length > 0 && (
        <ul className="picker-list" id={listId} role="listbox">
          {results.map((e, i) => (
            <li key={e.id} role="option" aria-selected={i === active} className={i === active ? "active" : ""} onMouseDown={(ev) => { ev.preventDefault(); choose(e); }}>
              <strong>{e.full_name}</strong><span className="muted mono">{e.employee_id} · {e.department}</span>
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
