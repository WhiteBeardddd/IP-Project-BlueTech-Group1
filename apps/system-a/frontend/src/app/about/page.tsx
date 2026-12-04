import type { Metadata } from "next";
import AboutView from "./about-view";

export const metadata: Metadata = {
  title: "About",
  description: "Who BlueTech is, and the teams hiring right now.",
};

export default function AboutPage() {
  return <AboutView />;
}
