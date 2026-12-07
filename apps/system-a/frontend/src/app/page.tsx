"use client";

import { Briefcase, Buildings, CheckCircle, FileText, MagnifyingGlass, UserCircle } from "@phosphor-icons/react";
import type { HomeContent } from "@bluetech/shared";
import { JOB_BOARD_ROUTES, WORK_SETUPS } from "@bluetech/shared";
import Image from "next/image";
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
  const [department, setDepartment] = useState("");
  const h = home.data;
  const company = h?.company;
  const teams = company?.departments ?? [];

  function search(event: FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("search", query.trim());
    if (department) params.set("department", department);
    router.push(`/jobs${params.size ? `?${params}` : ""}`);
  }

  return (
    <main className="board-home">
      {h?.settings.announcement && <div className="announcement"><div className="container">{h.settings.announcement}</div></div>}
      <section className="board-hero">
        <div className="container">
          <div className="board-hero-grid">
            <div className="board-hero-copy">
              <span className="board-eyebrow">YOUR NEXT CHAPTER, AT BLUETECH</span>
              <h1>{h?.settings.hero_title ?? "Find work that moves you forward."}</h1>
              <p>{h?.settings.hero_subtitle ?? "Explore our opportunities. Find your fit. Build what comes next with us."}</p>
              <div className="hero-benefits"><span><CheckCircle size={17} aria-hidden="true" /> Apply directly</span><span><CheckCircle size={17} aria-hidden="true" /> Track every step</span></div>
            </div>
            <div className="board-hero-photo"><Image src="/images/careers-team.jpg" alt="Colleagues collaborating around a table" width={1100} height={733} priority sizes="(max-width: 760px) 100vw, 430px" /></div>
          </div>
          <form className="board-search" role="search" onSubmit={search}>
            <label className="board-search-field" htmlFor="home-search"><MagnifyingGlass size={23} aria-hidden="true" /><span><span className="search-field-label">What are you looking for?</span><input id="home-search" name="search" type="search" autoComplete="off" maxLength={100} placeholder="Job title, team or location…" value={query} onChange={event => setQuery(event.target.value)} /></span></label>
            <label className="board-search-team" htmlFor="home-department"><Buildings size={22} aria-hidden="true" /><span><span className="search-field-label">Choose a team</span><select id="home-department" name="department" value={department} onChange={event => setDepartment(event.target.value)}><option value="">All departments</option>{teams.map(team => <option key={team.name}>{team.name}</option>)}</select></span></label>
            <button type="submit" className="btn btn-primary">Find opportunities</button>
          </form>
          <div className="board-quick-links"><span>Explore your options</span>{WORK_SETUPS.map(setup => <Link key={setup} href={`/jobs?work_setup=${encodeURIComponent(setup)}`}>{setup}</Link>)}<Link href="/jobs">View all roles</Link></div>
        </div>
      </section>
      <section className="opportunities-section container" aria-labelledby="opportunities-heading">
        <header className="board-section-head"><div><h2 id="opportunities-heading">Find your next opportunity</h2><p>Explore the latest roles across our teams.</p></div><Link className="btn" href="/jobs">Browse all jobs{company && <span className="button-count">{company.open_roles}</span>}</Link></header>
        {teams.length > 0 && <nav className="department-shortcuts" aria-label="Browse jobs by department"><Link className="selected" href="/jobs">All departments</Link>{teams.slice(0, 6).map(team => <Link key={team.name} href={`/jobs?department=${encodeURIComponent(team.name)}`}>{team.name}<span>{team.open_roles}</span></Link>)}</nav>}
        {home.error && <LoadError error={home.error} onRetry={home.reload} />}
        {!h && !home.error && <JobListSkeleton rows={3} />}
        {h && !h.hrms_online && <StaleNotice />}
        {h && (h.featured.length > 0 ? <ul className="job-list home-job-grid">{h.featured.map(job => <JobRow key={job.id} job={job} />)}</ul> : <div className="board-empty"><span className="board-empty-icon"><Briefcase size={32} aria-hidden="true" /></span><div><h3>Your next opportunity could be on its way.</h3><p>No roles are open right now. Explore our teams and check back for new openings.</p></div><Link className="btn" href="/about">Get to know BlueTech</Link></div>)}
      </section>
      <section className="board-apply-section" id="how-to-apply"><div className="container">
        <div className="board-section-head"><div><h2>A simpler way to take the next step.</h2><p>One place to apply. A clear view of what happens next.</p></div></div>
        <ol className="application-steps">
          <li><UserCircle size={28} aria-hidden="true" /><div><h3>Make it yours</h3><p>Create your applicant account and add your details.</p></div></li>
          <li><FileText size={28} aria-hidden="true" /><div><h3>Find your fit</h3><p>Choose a role, upload your resume, and send your application.</p></div></li>
          <li><CheckCircle size={28} aria-hidden="true" /><div><h3>Stay in the loop</h3><p>See updates, interviews and offers in My applications.</p></div></li>
        </ol>
        <div className="board-account-banner"><div><h3>{account ? "Your next step is waiting." : "Good opportunities start with a first step."}</h3><p>{account ? "Keep your applications and upcoming steps together." : "Set up your account, then apply when you find the right role."}</p></div><Link className="btn btn-primary" href={account?.role === "APPLICANT" ? "/applications" : account ? "/jobs" : "/register"}>{account?.role === "APPLICANT" ? "My applications" : account ? "Explore roles" : "Create your account"}</Link></div>
      </div></section>
    </main>
  );
}
