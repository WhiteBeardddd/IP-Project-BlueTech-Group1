import type { CareersChatSource } from '@bluetech/shared';

export interface ChatKnowledge extends CareersChatSource {
  text: string;
}

export const CHAT_KNOWLEDGE: ChatKnowledge[] = [
  {
    id: 'apply', title: 'How to apply', href: '/jobs',
    text: 'Anyone can browse published jobs. To apply, create an applicant account or sign in, open a job, upload your resume, add your contact details and cover letter if needed, answer its required screening questions, and submit. Active duplicate applications are blocked. After withdrawal, the same account may reapply to an open job up to 3 total submissions, including the first application. Applications are submitted through this website, not this chat.',
  },
  {
    id: 'resume', title: 'Resume requirements', href: '/jobs',
    text: 'A resume is required. Accepted formats are PDF, DOC and DOCX, at most 5 MB. The actual file contents must match its format; renaming another file to .pdf does not work. A cover letter is optional. Screening questions depend on the job; required questions must be answered.',
  },
  {
    id: 'track', title: 'Track an application', href: '/applications',
    text: 'Sign in and open My applications to view your applications, status timeline, interview details and offers. Status changes appear in website notifications. Email updates depend on email delivery being configured. This assistant cannot see a personal application, resume, interview date or hiring decision. Direct users to their application page for those details.',
  },
  {
    id: 'stages', title: 'The hiring process', href: '/applications',
    text: 'The recruitment stages are Applied, Screening, Initial Interview, Technical Exam, Final Interview, Offer and Hired. HR may skip intermediate stages or reject an open application. Interview dates and locations, when scheduled by HR, appear in the application tracker. A stage is not a promise of an interview or a job. No response deadline or fixed hiring timeline is published in this guide.',
  },
  {
    id: 'offer', title: 'Respond to an offer', href: '/applications',
    text: 'Open your application to review an offer with its basic salary, allowance and start date. Accept or decline from that page. Accepting an offer does not itself hire you: an HR Manager or HRMS Admin must complete the hire. Declining closes the application as Withdrawn. This assistant cannot accept, decline, negotiate or change an offer for you.',
  },
  {
    id: 'withdraw', title: 'Withdraw an application', href: '/applications',
    text: 'You can withdraw an unfinished application from My applications. A withdrawn application may reopen by applying again while the job is open, up to 3 total submissions per account and job, including the first application. Rejected and hired applications cannot reopen. The assistant cannot withdraw, reopen or change an application for you.',
  },
  {
    id: 'account', title: 'Your applicant account', href: '/register',
    text: 'Create an applicant account with your name, email and password. Existing users sign in at /login. Applicants can edit their profile at /profile. Applicant accounts and HRMS employee accounts are separate. A suspended applicant account cannot sign in; only a portal admin can reactivate it. There is no published password-recovery workflow in the current applicant portal. Never ask users to share passwords or government ID numbers in chat.',
  },
  {
    id: 'hired', title: 'After you are hired', href: '/applications',
    text: 'HR completes hiring after an accepted offer. The HRMS creates an employee record, initial salary and onboarding checklist, and creates an employee login if needed. New employee logins require a password change on first sign-in. Login email delivery depends on email configuration; HR handles delivery when email is unavailable. A hired application itself cannot reopen, but an existing employee can technically use their applicant account to apply to a different published job. This is not confirmation of company transfer policy: the current hiring flow does not transfer an existing employee between departments. Ask HR about internal opportunities, onboarding documents and employee login access.',
  },
  {
    id: 'employee-applications', title: 'Applying while already employed', href: '/jobs',
    text: 'The portal allows an existing employee to use their applicant account to apply to a different published job. This is a technical capability, not approval under BlueTech company policy. No employee-transfer or internal-mobility policy has been defined in the demo. An interview, accepted offer or new application does not automatically switch an existing employee to another department. The current HRMS hire action creates a new employee record and rejects an email that already belongs to an employee; it does not perform an internal transfer. Coordinate with HR about an internal move before proceeding. Do not promise eligibility, an interview, approval, a transfer process, department reassignment or new onboarding for an existing employee. Do not suggest another account or email to bypass this restriction. Distinguish applying to another role from reopening an application already marked Hired.',
  },
  {
    id: 'jobs', title: 'Find an open role', href: '/jobs',
    text: 'The Jobs page lists published openings with search and filters for department, work setup and employment type. The job detail page contains requirements and screening questions. Salary ranges and work setup vary by posting; missing salary data means it is not published. This guide does not promise remote work, benefits, eligibility, visa sponsorship or hiring outcomes.',
  },
  {
    id: 'demo-company', title: 'BlueTech: fictional demo company', href: '/about',
    text: 'Fictional demo assumption: For this classroom project, BlueTech is an example Cebu-based digital-services employer building websites, business applications and software integrations. Example teams include Engineering, Design, Quality Assurance and Operations; these are not claims that those teams have vacancies. BlueTech Careers is its example applicant-facing job board, while CubeTech HRMS is the separate HR system managing recruitment and employee records. This is a fictional teaching scenario, not a verified company description. The published company profile and actual job postings take priority if they differ. No real office address, telephone number or recruiting email is supplied by this scenario.',
  },
  {
    id: 'demo-culture', title: 'Sample company values (demo)', href: '/about',
    text: 'Fictional demo assumption: The example BlueTech employer values teamwork, clear communication, continuous learning, responsible handling of data and practical problem-solving. A classroom interview could discuss a project, a technical challenge and how the applicant worked with others. These sample values and interview themes are not verified company policy or guaranteed interview questions. They do not establish benefits, working hours, paid training or promotion promises.',
  },
  {
    id: 'demo-entry-level', title: 'Fresh graduates and students (demo)', href: '/jobs',
    text: 'Fictional demo assumption: The example employer welcomes fresh graduates for roles explicitly advertised as entry-level and students for roles explicitly advertised as internships. Coursework, capstone projects and personal projects can help illustrate relevant skills. This is the classroom scenario, not universal eligibility or a promise of acceptance. Check each actual posting for experience, education, availability and other requirements; a senior role is not automatically suitable for a fresh graduate. Do not claim an internship exists unless it is currently published.',
  },
  {
    id: 'eligibility', title: 'Am I qualified for this role?', href: '/jobs',
    text: 'Read the specific job requirements, responsibilities, employment type and screening questions. Compare them with your experience and skills; general interview or resume advice is not an HR eligibility decision. The assistant can explain a published requirement but cannot decide whether you passed screening, waive a requirement, rank applicants or guarantee an interview. If education, sponsorship or other eligibility details are missing, say they are not published rather than making up a rule.',
  },
  {
    id: 'pay-and-work', title: 'Salary, benefits and work setup', href: '/jobs',
    text: 'Use the salary range, location, work setup and employment type on the specific published job. On-site, Hybrid and Remote describe that posting, not every job at the company. Missing salary or benefits information means it is not published; never substitute a sample amount, an industry average or statutory guidance as the offered package. An actual offer can include basic salary, allowance and a start date. Working hours, equipment, benefits and remote-work conditions require confirmation from the employer when not stated.',
  },
  {
    id: 'multiple-applications', title: 'Apply to more than one role', href: '/jobs',
    text: 'An applicant can apply to different published jobs using the same applicant account. Each job application has its own reference and status. Another submission to the same job is blocked unless the previous application was withdrawn and fewer than 3 total submissions have been used for that account and job. Reapplying keeps the same reference and timeline. Rejected and hired applications cannot reopen. This does not establish a company-wide limit across different jobs or guarantee that applying to several roles improves your chances. Do not suggest creating another account to bypass these rules.',
  },
  {
    id: 'application-changes', title: 'Change a submitted application', href: '/applications',
    text: 'Review your resume, cover letter, contact details and screening answers before submitting. The applicant portal does not offer an edit or resume-replacement action on an active application. Editing your profile at /profile does not rewrite an existing application. After withdrawal, you may apply again while the job remains open, up to 3 total submissions per account and job: the first application plus 2 reapplications. Reapplying reopens the same record and reference, preserves its timeline, accepts a new resume and answers, and restarts at Application received. After 3 submissions, further reapplications are blocked. Do not suggest creating another account to bypass the limit. The assistant cannot submit, withdraw or change applications for you.',
  },
  {
    id: 'upload-help', title: 'Troubleshoot a resume upload', href: '/jobs',
    text: 'If a resume upload fails, confirm that the file is a genuine PDF, DOC or DOCX, is not empty and is no larger than 5 MB. Export the document again in an accepted format rather than just renaming its extension. Confirm you are signed in as an applicant and have answered required screening questions. After a timeout or unclear submission result, check My applications before trying again: the request may already have succeeded. Never paste your resume into this chat for troubleshooting.',
  },
  {
    id: 'no-updates', title: 'No status update or email?', href: '/applications',
    text: 'Check My applications and website notifications after signing in. An unchanged status does not prove rejection. The Job Board can display the last synchronized state while communication with HRMS is unavailable, so a change may take time to appear. Email delivery is optional and may be unconfigured in this classroom demo; missing email alone does not mean submission failed. If an email was expected, check spam as well. No fixed response time, support response target or hiring deadline is published.',
  },
  {
    id: 'interview-preparation', title: 'Prepare for an interview', href: '/applications',
    text: 'General preparation advice, not company policy: review the role, prepare a short introduction and examples of your work, and be ready to explain your contribution to a project. For online interviews, test your connection and microphone. The actual date and location come from the application tracker when HR schedules them; do not invent a meeting link, assessment format, required equipment or interview questions. This chat cannot book or reschedule an interview.',
  },
  {
    id: 'chat-privacy', title: 'What can the assistant access?', href: '/applications',
    text: 'The assistant receives public company and job context, approved FAQ text and recent conversation turns. It cannot access your private application, uploaded resume, employee record or payroll. When Gemini is configured, your chat messages are sent to Google for a reply. Chat turns are kept in browser memory and are cleared on reload or New conversation; this project does not store those turns in its database or integration logs. Do not share passwords, API keys, government IDs or private documents in chat. This description does not make claims about Google retention or training policies.',
  },
  {
    id: 'unavailable-role', title: 'A role is missing or unavailable', href: '/jobs',
    text: 'Browse the current Jobs page and try clearing filters if you cannot find a role. An unavailable page can reflect a closed or unpublished posting, a wrong link or a temporary connection problem; the assistant should not diagnose closure from missing data alone. No current openings means no matching published listings are available, not a promise of future openings. The fictional demo company description is not a set of actual job advertisements.',
  },
  {
    id: 'hiring-time', title: 'When will HR respond?', href: '/applications',
    text: 'No response deadline or fixed hiring timeline is published. Application stages describe progress, not a countdown. The fictional company scenario does not supply a two-day, one-week or other response guarantee. Check the tracker for the latest status and any scheduled next step. If an employer contact is actually published, you can use it for a polite follow-up; this assistant has no private recruiter contact or priority-processing option.',
  },
];

export const CHAT_SUGGESTIONS = ['How do I apply?', 'What resume can I upload?', 'How do I track my application?'];
