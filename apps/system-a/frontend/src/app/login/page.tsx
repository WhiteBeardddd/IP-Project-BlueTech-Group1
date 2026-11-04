import type { Metadata } from "next";
import LoginForm from "./login-form";

export const metadata: Metadata = {
  title: "Recruiter sign in | BlueTech Careers",
};

export default function LoginPage() {
  return <LoginForm />;
}
