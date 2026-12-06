import type { CareersChatSource } from '@bluetech/shared';

export interface ChatKnowledge extends CareersChatSource {
  text: string;
}

export const CHAT_KNOWLEDGE: ChatKnowledge[] = [
  {
    id: 'apply', title: 'How to apply', href: '/jobs',
    text: 'Anyone can browse published jobs. To apply, create an applicant account or sign in, open a job, upload your resume, add your contact details and cover letter if needed, answer its required screening questions, and submit. An applicant cannot apply twice to the same job. Applications are submitted through this website, not this chat.',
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
    text: 'You can withdraw an unfinished application from My applications. Withdrawn, rejected and hired applications are closed; they cannot be reopened through the applicant workflow. The assistant cannot withdraw or change an application.',
  },
  {
    id: 'account', title: 'Your applicant account', href: '/register',
    text: 'Create an applicant account with your name, email and password. Existing users sign in at /login. Applicants can edit their profile at /profile. Applicant accounts and HRMS employee accounts are separate. A suspended applicant account cannot sign in; only a portal admin can reactivate it. There is no published password-recovery workflow in the current applicant portal. Never ask users to share passwords or government ID numbers in chat.',
  },
  {
    id: 'hired', title: 'After you are hired', href: '/applications',
    text: 'HR completes hiring after an accepted offer. The HRMS creates an employee record, initial salary and onboarding checklist, and creates an employee login if needed. New employee logins require a password change on first sign-in. Login email delivery depends on email configuration; HR handles delivery when email is unavailable. Ask HR about onboarding documents and employee login access, not the applicant portal.',
  },
  {
    id: 'jobs', title: 'Find an open role', href: '/jobs',
    text: 'The Jobs page lists published openings with search and filters for department, work setup and employment type. The job detail page contains requirements and screening questions. Salary ranges and work setup vary by posting; missing salary data means it is not published. This guide does not promise remote work, benefits, eligibility, visa sponsorship or hiring outcomes.',
  },
];

export const CHAT_SUGGESTIONS = ['How do I apply?', 'What resume can I upload?', 'How do I track my application?'];
