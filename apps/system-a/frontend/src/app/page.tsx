"use client";

import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import type { HomeContent } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useResource } from "@/lib/use-resource";
import { JobListSkeleton, JobRow, LoadError, StaleNotice } from "./components/ui";

export default function HomePage() {
  const home = useResource(() => api<HomeContent>(JOB_BOARD_ROUTES.home), []);
  const { account } = useAuth();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const h = home.data;
  const company = h?.company;

  function search(e: FormEvent) {
    e.preventDefault();
    router.push(query.trim() ? `/jobs?search=${encodeURIComponent(query.trim())}` : "/jobs");
  }

  return (
    <main>
      {h?.settings.announcement && (
        <div className="announcement"><div className="container">{h.settings.announcement}</div></div>
      )}

      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy reveal">
            <h1>{h?.settings.hero_title ?? "Do the best work of your career at BlueTech"}</h1>
            <p className="lede">{h?.settings.hero_subtitle ?? "Apply in minutes and follow every step, from screening to offer, in one place."}</p>
            <form className="hero-search" role="search" onSubmit={search}>
              <label htmlFor="hero-q" className="sr-only">Search jobs</label>
              <MagnifyingGlass size={20} aria-hidden="true" />
              <input id="hero-q" type="search" placeholder="Job title, skill or department" value={query} onChange={(e) => setQuery(e.target.value)} />
              <button className="btn btn-primary" type="submit">Search</button>
            </form>
          </div>

          <div className="hero-panel reveal reveal-2" aria-labelledby="latest-heading">
            <div className="panel-head">
              <h2 id="latest-heading">Hiring now</h2>
              <Link className="text-link" href="/jobs">All roles <ArrowRight size={14} aria-hidden="true" /></Link>
            </div>
            {home.error && <LoadError error={home.error} onRetry={home.reload} />}
            {!h && !home.error && <JobListSkeleton rows={3} />}
            {h && (h.featured.length === 0 ? (
              <p className="panel-empty">No open roles right now. New postings appear here as soon as HR publishes them.</p>
            ) : (
              <ul className="job-list compact">{h.featured.slice(0, 4).map((job) => <JobRow key={job.id} job={job} />)}</ul>
            ))}
          </div>
        </div>
      </section>

      {h && !h.hrms_online && <div className="container"><StaleNotice /></div>}

      {company && (
        <section className="stats-band" aria-label="BlueTech at a glance">
          <div className="container stats-grid">
            <div><strong>{company.open_roles}</strong><span>open {company.open_roles === 1 ? "role" : "roles"}</span></div>
            <div><strong>{company.total_openings}</strong><span>{company.total_openings === 1 ? "position" : "positions"} to fill</span></div>
            <div><strong>{company.departments.filter((d) => d.open_roles > 0).length}</strong><span>teams hiring</span></div>
          </div>
        </section>
      )}

      {company && company.departments.some((d) => d.open_roles > 0) && (
        <section className="section">
          <div className="container">
            <h2 className="section-title">Browse by team</h2>
            <ul className="team-grid">
              {company.departments.filter((d) => d.open_roles > 0).map((d) => (
                <li key={d.name}>
                  <Link className="team-tile" href={`/jobs?department=${encodeURIComponent(d.name)}`}>
                    <strong>{d.name}</strong>
                    <span>{d.open_roles} open {d.open_roles === 1 ? "role" : "roles"}</span>
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="section section-alt">
        <div className="container process">
          <div>
            <h2 className="section-title">How applying works</h2>
            <p className="section-lede">Your application goes straight to the BlueTech hiring team. Every decision they make shows up here.</p>
          </div>
          <ol className="process-list">
            <li><strong>Create your account</strong><span>One account for every role you apply to.</span></li>
            <li><strong>Apply with your résumé</strong><span>Upload a PDF or Word file and answer a few short questions.</span></li>
            <li><strong>Follow each stage</strong><span>Screening, interviews, exam and offer. We email you whenever something changes.</span></li>
            <li><strong>Accept your offer online</strong><span>Review the package and respond without waiting for a phone call.</span></li>
          </ol>
        </div>
      </section>

      {!account && (
        <section className="section">
          <div className="container cta-band">
            <h2>Found a role that fits?</h2>
            <Link className="btn btn-primary btn-lg" href="/register">Create account</Link>
          </div>
        </section>
      )}
    </main>
  );
}
