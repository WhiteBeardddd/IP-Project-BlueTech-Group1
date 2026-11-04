import ApplicationDetailView from "./application-detail";

export default async function RecruiterApplicationPage(props: PageProps<"/recruiter/applications/[id]">) {
  const { id } = await props.params;
  return <ApplicationDetailView id={id} />;
}
