import RecruiterJobView from "./recruiter-job";

export default async function RecruiterJobPage(props: PageProps<"/recruiter/jobs/[id]">) {
  const { id } = await props.params;
  return <RecruiterJobView id={id} />;
}
