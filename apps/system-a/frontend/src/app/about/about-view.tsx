"use client";

import { ArrowRight } from "@phosphor-icons/react";
import type { HomeContent } from "@bluetech/shared";
import { JOB_BOARD_ROUTES } from "@bluetech/shared";
import Image from "next/image";
import Link from "next/link";
import { api } from "@/lib/api";
import { useResource } from "@/lib/use-resource";

const VALUES = [
  { title: "People first", body: "We listen, share context and make room for people to do their best work." },
  { title: "Own the outcome", body: "We follow through, learn from the details and take responsibility for what we deliver." },
  { title: "Keep improving", body: "We stay curious and make practical changes that help work go better tomorrow." },
];

export default function AboutView() {
  const home = useResource(() => api<HomeContent>(JOB_BOARD_ROUTES.home), []);
  const company = home.data?.company;
  const name = company?.company_name ?? "BlueTech";

  return (
    <main>
      <section className="about-hero">
        <div className="container about-grid">
          <div>
            <h1>{company?.tagline || `Working at ${name}`}</h1>
            <p className="lede">
              {company?.about ?? `${name} is a growing operations and technology company with teams across logistics, finance, operations and people services.`}
            </p>
            <Link className="btn btn-primary btn-lg" href="/jobs">See open roles <ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
          <Image className="about-photo" src="/images/careers-team.jpg" alt="People sharing ideas around a table" width={1100} height={733} sizes="(max-width: 760px) 100vw, 550px" priority />
        </div>
      </section>

      <section className="section">
        <div className="container values">
          <h2 className="section-title">What guides us</h2>
          <dl className="values-list">
            {VALUES.map((v) => <div key={v.title}><dt>{v.title}</dt><dd>{v.body}</dd></div>)}
          </dl>
        </div>
      </section>

      {company && company.departments.length > 0 && (
        <section className="section section-alt">
          <div className="container">
            <h2 className="section-title">Our teams</h2>
            <ul className="team-chips">
              {company.departments.map((d) => (
                <li key={d.name}>
                  <Link href={`/jobs?department=${encodeURIComponent(d.name)}`}>{d.name}{d.open_roles > 0 && <span>{d.open_roles} open</span>}</Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </main>
  );
}
