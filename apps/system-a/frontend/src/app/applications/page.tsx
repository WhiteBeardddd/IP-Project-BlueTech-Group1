"use client";

import { ArrowRight, CalendarBlank } from "@phosphor-icons/react";
import type { MyApplication, MyApplicationDetail } from "@bluetech/shared";
import { buildPath, isFinal, JOB_BOARD_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { firstName, formatDateTime, timeAgo } from "@/lib/format";
import { useResource } from "@/lib/use-resource";
import { EmptyState, LoadError, StatusPill } from "../components/ui";

export default function MyApplicationsPage() {
  const { request, account } = useAuth();
  const apps = useResource(() => request<MyApplication[]>(JOB_BOARD_ROUTES.me.applications), [], 5_000);
  const list = apps.data ?? [];
  const active = list.filter((a) => !isFinal(a.status));
  const closed = list.filter((a) => isFinal(a.status));
  // The mirror only knows the stage, so ask the live view whether each offer is still unanswered.
  const offerIds = list.filter((a) => a.status === "OFFER").map((a) => a.id);
  const offerKey = offerIds.join(",");
  const pendingOffers = useResource(
    () =>
      offerIds.length
        ? Promise.all(
            offerIds.map((id) =>
              request<MyApplicationDetail>(buildPath(JOB_BOARD_ROUTES.me.application, { id })).then(
                (d) => !d.live || d.live.offer?.status === "PENDING",
                () => true,
              ),
            ),
          ).then((waiting) => waiting.filter(Boolean).length)
        : Promise.resolve(0),
    [offerKey],
  );
  const offers = pendingOffers.data ?? 0;
  const upcoming = active.filter((a) => a.next_step_at && new Date(a.next_step_at) > new Date()).sort((a, b) => a.next_step_at!.localeCompare(b.next_step_at!));

  return (
    <main className="page container">
      <header className="page-head">
        <h1>Hi, {account ? firstName(account.full_name) : "there"}</h1>
        <p className="section-lede">
          {apps.data
            ? active.length
              ? `${active.length} active ${active.length === 1 ? "application" : "applications"}${offers ? `, ${offers} with an offer waiting for you` : ""}.`
              : "You have no active applications."
            : "Loading your applications"}
        </p>
      </header>

      {apps.error && <LoadError error={apps.error} onRetry={apps.reload} />}
      {!apps.data && !apps.error && <div className="skeleton-block" aria-label="Loading" />}

      {upcoming.length > 0 && (
        <section className="next-up" aria-label="Coming up">
          {upcoming.slice(0, 2).map((a) => (
            <Link key={a.id} href={`/applications/${a.id}`} className="next-up-card">
              <CalendarBlank size={22} aria-hidden="true" />
              <span><strong>{formatDateTime(a.next_step_at)}</strong>{a.job_title}</span>
              <StatusPill status={a.status} />
            </Link>
          ))}
        </section>
      )}

      {apps.data && list.length === 0 && (
        <EmptyState title="You haven’t applied yet" action={<Link className="btn btn-primary" href="/jobs">Browse open roles</Link>}>
          When you apply, you can follow each stage of your application here.
        </EmptyState>
      )}

      {active.length > 0 && <AppList title="In progress" items={active} />}
      {closed.length > 0 && <AppList title="Closed" items={closed} muted />}
    </main>
  );
}

function AppList({ title, items, muted }: { title: string; items: MyApplication[]; muted?: boolean }) {
  return (
    <section className="app-section">
      <h2 className="list-title">{title}</h2>
      <ul className={`app-list${muted ? " muted" : ""}`}>
        {items.map((a) => (
          <li key={a.id}>
            <Link className="app-row" href={`/applications/${a.id}`}>
              <span className="app-row-main">
                <strong>{a.job_title}</strong>
                <span>{a.department} <span className="mono">{a.reference_code}</span></span>
              </span>
              <StatusPill status={a.status} />
              <span className="app-row-time">Updated {timeAgo(a.updated_at)}</span>
              <ArrowRight size={18} aria-hidden="true" className="app-row-arrow" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
