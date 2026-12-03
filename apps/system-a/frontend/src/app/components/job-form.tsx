"use client";

import type { CreateJobDto, JobPosting, ScreeningQuestion } from "@bluetech/shared";
import { EMPLOYMENT_TYPES, WORK_SETUPS } from "@bluetech/shared";
import { useState } from "react";
import { errorText } from "@/lib/api";

interface DraftQuestion extends Omit<ScreeningQuestion, "id"> {
  id?: string;
  key: number;
}

let nextKey = 1;

/** Create/edit form for a job posting. `onSubmit` receives the API payload. */
export default function JobForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: JobPosting;
  submitLabel: string;
  onSubmit: (body: CreateJobDto) => Promise<void>;
  onCancel?: () => void;
}) {
  const [questions, setQuestions] = useState<DraftQuestion[]>(
    () => initial?.screening_questions.map((q) => ({ ...q, key: nextKey++ })) ?? [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const num = (name: string) => {
      const v = String(f.get(name) ?? "").trim();
      return v === "" ? null : Number(v);
    };
    const body: CreateJobDto = {
      title: String(f.get("title")).trim(),
      department: String(f.get("department")).trim(),
      location: String(f.get("location")).trim(),
      work_setup: f.get("work_setup") as CreateJobDto["work_setup"],
      employment_type: f.get("employment_type") as CreateJobDto["employment_type"],
      description: String(f.get("description")).trim(),
      requirements: String(f.get("requirements") ?? "")
        .split("\n")
        .map((r) => r.replace(/^[-•*]\s*/, "").trim())
        .filter(Boolean),
      salary_min: num("salary_min"),
      salary_max: num("salary_max"),
      closes_at: String(f.get("closes_at") ?? "") || null,
      screening_questions: questions
        .filter((q) => q.prompt.trim())
        .map(({ id, prompt, required }) => ({ ...(id ? { id } : {}), prompt: prompt.trim(), required }) as ScreeningQuestion),
    };
    if (body.salary_min != null && body.salary_max != null && body.salary_max < body.salary_min) {
      return setError("The maximum salary can’t be lower than the minimum.");
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(body);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const setQuestion = (key: number, patch: Partial<DraftQuestion>) =>
    setQuestions((qs) => qs.map((q) => (q.key === key ? { ...q, ...patch } : q)));

  return (
    <form className="panel form-grid" onSubmit={submit}>
      <label className="field span-2"><span>Job title *</span><input name="title" required maxLength={200} defaultValue={initial?.title} /></label>
      <label className="field"><span>Department *</span><input name="department" required maxLength={100} defaultValue={initial?.department} list="departments" /></label>
      <datalist id="departments"><option value="Logistics" /><option value="Finance" /><option value="Operations" /><option value="HR" /></datalist>
      <label className="field"><span>Location *</span><input name="location" required maxLength={200} defaultValue={initial?.location} placeholder="e.g. Makati City" /></label>
      <label className="field"><span>Work setup *</span><select name="work_setup" defaultValue={initial?.work_setup ?? "On-site"}>{WORK_SETUPS.map((w) => <option key={w}>{w}</option>)}</select></label>
      <label className="field"><span>Employment type *</span><select name="employment_type" defaultValue={initial?.employment_type ?? "Full-time"}>{EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
      <label className="field"><span>Monthly salary from (₱)</span><input name="salary_min" type="number" min={0} step="0.01" defaultValue={initial?.salary_min ?? ""} /></label>
      <label className="field"><span>Monthly salary to (₱)</span><input name="salary_max" type="number" min={0} step="0.01" defaultValue={initial?.salary_max ?? ""} /></label>
      <label className="field"><span>Applications close</span><input name="closes_at" type="date" defaultValue={initial?.closes_at ?? ""} /></label>
      <label className="field span-2"><span>Description *</span><textarea name="description" required rows={7} maxLength={20000} defaultValue={initial?.description} /><small className="hint">Leave a blank line between paragraphs.</small></label>
      <label className="field span-2"><span>Requirements</span><textarea name="requirements" rows={5} defaultValue={initial?.requirements.join("\n")} placeholder={"One per line, e.g.\n2+ years in a warehouse role\nForklift certification"} /></label>

      <fieldset className="field span-2 question-list">
        <legend>Screening questions</legend>
        {questions.length === 0 && <p className="muted-note">Optional. Applicants answer these when they apply.</p>}
        {questions.map((q, i) => (
          <div className="question-row" key={q.key}>
            <span className="question-index">{i + 1}</span>
            <input aria-label={`Question ${i + 1}`} value={q.prompt} maxLength={500} placeholder="e.g. Why are you interested in this role?" onChange={(e) => setQuestion(q.key, { prompt: e.target.value })} />
            <label className="checkbox"><input type="checkbox" checked={q.required} onChange={(e) => setQuestion(q.key, { required: e.target.checked })} /> Required</label>
            <button type="button" className="link-button danger" onClick={() => setQuestions((qs) => qs.filter((x) => x.key !== q.key))} aria-label={`Remove question ${i + 1}`}>Remove</button>
          </div>
        ))}
        {questions.length < 20 && (
          <button type="button" className="secondary-button small" onClick={() => setQuestions((qs) => [...qs, { key: nextKey++, prompt: "", required: false }])}>+ Add question</button>
        )}
      </fieldset>

      {error && <p className="form-error span-2" role="alert">{error}</p>}
      <div className="button-row span-2">
        <button className="search-button" type="submit" disabled={busy}>{busy ? "Saving…" : submitLabel}</button>
        {onCancel && <button className="secondary-button" type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
