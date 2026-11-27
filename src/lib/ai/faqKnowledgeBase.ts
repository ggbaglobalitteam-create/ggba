/**
 * Deterministic FAQ knowledge base. Answers are curated from the public site
 * and visa configs; the matcher never invents an answer. When nothing matches,
 * the widget routes the visitor to a human channel.
 */

export type FaqLink = { label: string; href: string };

export type FaqEntry = {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
  links?: FaqLink[];
};

export const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: "services",
    question: "What services does GGBA Global offer?",
    answer:
      "GGBA Global supports international visa applications, study abroad placement (including MBBS/MD programs), business and investment services, and relocation advisory. Each service is handled by a case team from the application centre.",
    keywords: ["services", "offer", "help", "do", "company", "ggba", "global", "consultancy"],
    links: [{ label: "About GGBA Global", href: "/pages/about-ggba-global" }],
  },
  {
    id: "visa-types",
    question: "Which visa types can I apply for?",
    answer:
      "The portal supports student, tourist and other visa categories for each destination we operate in. Available categories and their requirements are shown in the application gateway when you start an application.",
    keywords: ["visa", "types", "student", "tourist", "category", "apply", "requirements"],
    links: [{ label: "Start an application", href: "/portal/register?role=applicant" }],
  },
  {
    id: "georgia-student",
    question: "How do I apply for a Georgia student visa?",
    answer:
      "Register as an applicant, choose Georgia and the student purpose in the gateway, complete every form step, then upload the required academic and identity documents. Our team reviews the file and contacts you if anything is missing.",
    keywords: ["georgia", "student", "visa", "study", "apply", "university"],
    links: [
      { label: "Register", href: "/portal/register?role=applicant" },
      { label: "Georgia services", href: "/pages/s-b-georgia-llc" },
    ],
  },
  {
    id: "mbbs",
    question: "Do you help with MBBS or MD admission abroad?",
    answer:
      "Yes. We advise on university selection, eligibility, documentation and the student visa for medical programs. You can start from the MBBS/MD information page and speak to a counsellor about your profile.",
    keywords: ["mbbs", "md", "medical", "admission", "university", "study", "abroad"],
    links: [{ label: "MBBS/MD programs", href: "/pages/mbbs-md" }],
  },
  {
    id: "belarus",
    question: "What services are available for Belarus?",
    answer:
      "Our Belarus desk covers company formation, business support and related relocation services. Visit the Belarus page to see the current offering and request a consultation.",
    keywords: ["belarus", "company", "business", "relocation"],
    links: [{ label: "Belarus services", href: "/pages/llc-ggba-global" }],
  },
  {
    id: "documents",
    question: "Which documents do I need to upload?",
    answer:
      "Each visa category lists its required documents in the form and on the upload page. Typical items are a passport copy, a photograph, proof of funds and academic records. Only PDF, JPG or PNG files up to 5 MB are accepted.",
    keywords: ["documents", "upload", "required", "passport", "photo", "scan", "pdf"],
    links: [{ label: "Upload documents", href: "/portal/applicant/upload-documents" }],
  },
  {
    id: "document-rejected",
    question: "My document was rejected — what should I do?",
    answer:
      "Open the upload page, read the verification note next to the document and upload a clearer replacement. Remove the old file first if the page does not let you replace it, then re-upload and check that all corners and text are visible.",
    keywords: ["rejected", "document", "replace", "reupload", "note", "blurry"],
    links: [{ label: "Upload documents", href: "/portal/applicant/upload-documents" }],
  },
  {
    id: "processing-time",
    question: "How long does visa processing take?",
    answer:
      "Processing time depends on the destination, the visa category and how quickly documents are supplied. Your case team gives an estimate once the application and documents are complete; incomplete files are not submitted to the embassy.",
    keywords: ["how", "long", "processing", "time", "days", "weeks", "duration", "take"],
  },
  {
    id: "track-status",
    question: "How can I track my application?",
    answer:
      "Sign in to the portal and open Status from the sidebar. The status timeline shows the current stage, and Messages shows anything your case team has asked for.",
    keywords: ["track", "status", "application", "progress", "where", "timeline"],
    links: [{ label: "Application status", href: "/portal/applicant/status" }],
  },
  {
    id: "portal-account",
    question: "How do I create a portal account?",
    answer:
      "Choose Register in the top navigation, select Applicant or Agent, complete the form and verify the six-digit code sent to your email. You can then sign in from the portal login page.",
    keywords: ["account", "register", "sign", "up", "create", "login", "password"],
    links: [{ label: "Register", href: "/portal/register?role=applicant" }],
  },
  {
    id: "forgot-password",
    question: "I forgot my password. How do I reset it?",
    answer:
      "Use Forgot password on the portal login page. A reset link is emailed to the address on your account; the link expires for security, so request a new one if needed.",
    keywords: ["forgot", "password", "reset", "login", "locked"],
    links: [{ label: "Portal login", href: "/portal/login" }],
  },
  {
    id: "otp-not-arriving",
    question: "My verification code has not arrived",
    answer:
      "Check the spam folder first, then use Resend code on the verification screen. Codes expire after 10 minutes. If nothing arrives after two attempts, contact support with the email address you registered with.",
    keywords: ["otp", "code", "verification", "arrive", "email", "resend", "expired"],
    links: [{ label: "Contact support", href: "/pages/contact" }],
  },
  {
    id: "payments",
    question: "How do I pay for my application?",
    answer:
      "Payment options appear in Payment inside the portal once your application is ready. You can choose the services you need, review the total in EUR and pay by card or bank transfer.",
    keywords: ["pay", "payment", "fee", "fees", "cost", "price", "card", "bank", "transfer"],
    links: [{ label: "Payment", href: "/portal/applicant/payment" }],
  },
  {
    id: "refund",
    question: "Can I get a refund?",
    answer:
      "Government and embassy fees are non-refundable once filed. Service fees are assessed case by case; contact support with your application reference so the team can review the request.",
    keywords: ["refund", "cancel", "money", "back", "cancellation"],
    links: [{ label: "Contact support", href: "/pages/contact" }],
  },
  {
    id: "appointment",
    question: "How do I book an embassy or biometric appointment?",
    answer:
      "Open Book Appointment in the portal, pick an available slot and confirm. You will receive a confirmation with the date, time and what to bring. Slots are limited and shown in real time.",
    keywords: ["appointment", "slot", "booking", "biometric", "embassy", "date"],
    links: [{ label: "Book appointment", href: "/portal/applicant/booking" }],
  },
  {
    id: "agent-registration",
    question: "How does an agency become a GGBA partner?",
    answer:
      "Register as an Agent, complete the company profile and upload the business registration, tax and identity documents. Once our team verifies them, the partner account is activated with access to applicant management and the marketing vault.",
    keywords: ["agent", "agency", "partner", "become", "registration", "kyc", "verify"],
    links: [{ label: "Agent registration", href: "/portal/register?role=agent" }],
  },
  {
    id: "agent-documents",
    question: "Which documents does a partner agency need?",
    answer:
      "Three documents: business registration, tax registration (PAN) and the director's identity document. Upload them from the agent portal; each one is reviewed individually and can be replaced if rejected.",
    keywords: ["agent", "documents", "business", "registration", "tax", "pan", "identity", "director"],
    links: [{ label: "Upload agent documents", href: "/portal/agent/upload-documents/self" }],
  },
  {
    id: "agent-benefits",
    question: "What do partner agencies get?",
    answer:
      "Partners get a dashboard for their applicants, document checklists, certificates, marketing material and performance tiers. Higher tiers unlock priority review and additional partner benefits.",
    keywords: ["agent", "benefits", "partner", "tier", "rewards", "marketing"],
    links: [{ label: "Agent rewards", href: "/portal/agent/rewards" }],
  },
  {
    id: "certificate",
    question: "What is the agent certificate?",
    answer:
      "It is a verifiable GGBA Global partner certificate with a public verification link. You can view and download it from Certificate in the agent portal; anyone can validate it from the certificate URL.",
    keywords: ["certificate", "partner", "verify", "download", "verification"],
    links: [{ label: "Certificate", href: "/portal/agent/certificate" }],
  },
  {
    id: "visa-rejection",
    question: "What happens if my visa is rejected?",
    answer:
      "The decision belongs to the embassy. Our team reviews the refusal with you, explains the likely reason and advises on a re-application or an appeal where the destination allows it. Embassy fees are not refunded.",
    keywords: ["rejection", "rejected", "refused", "denied", "appeal", "visa"],
  },
  {
    id: "contact",
    question: "How do I contact GGBA Global?",
    answer:
      "Use the contact form for a written reply, or the phone and office details on the contact page. Include your application reference if you already have one so the team can find your file quickly.",
    keywords: ["contact", "support", "phone", "email", "office", "speak", "help"],
    links: [{ label: "Contact us", href: "/pages/contact" }],
  },
  {
    id: "offices",
    question: "Where are your offices?",
    answer:
      "GGBA Global operates from Tbilisi (Georgia) and Minsk (Belarus) with a support team in Kolkata. Office addresses and opening hours are listed on the contact page.",
    keywords: ["office", "location", "address", "tbilisi", "minsk", "kolkata", "where"],
    links: [{ label: "Contact us", href: "/pages/contact" }],
  },
  {
    id: "schengen",
    question: "Do you assist with Schengen visas?",
    answer:
      "Yes, Schengen tourist and business applications are supported for several destinations. Availability and document requirements are shown in the application gateway once you choose your destination.",
    keywords: ["schengen", "europe", "tourist", "business", "visa"],
  },
  {
    id: "application-edit",
    question: "Can I change my application after submitting it?",
    answer:
      "Once a file is submitted, changes are handled through your case team so the embassy receives consistent information. Send a message from the portal with the correction you need.",
    keywords: ["change", "edit", "submitted", "modify", "update", "application"],
    links: [{ label: "Messages", href: "/portal/applicant/messages" }],
  },
];

export const SUGGESTED_QUESTIONS = [
  "How do I apply for a student visa?",
  "Which documents do I need?",
  "How do I track my application?",
  "How much does it cost?",
  "How does an agency become a partner?",
  "How do I contact support?",
];

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "can", "do", "does", "for", "from", "how", "i",
  "in", "is", "it", "me", "my", "of", "on", "or", "the", "to", "we", "what", "when", "where",
  "which", "who", "why", "will", "with", "you", "your", "am", "need", "should",
]);

// Very small synonym map so common phrasing reaches the right entry.
const SYNONYMS: Record<string, string> = {
  cost: "fee",
  costs: "fee",
  pricing: "fee",
  price: "fee",
  charges: "fee",
  payment: "pay",
  paid: "pay",
  application: "apply",
  applying: "apply",
  applied: "apply",
  uploads: "upload",
  uploading: "upload",
  documents: "document",
  docs: "document",
  forms: "form",
  visas: "visa",
  agencies: "agent",
  agency: "agent",
  partners: "partner",
  status: "track",
  tracking: "track",
};

function stem(token: string) {
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && token.endsWith("es")) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1);
  return token;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token))
    .map((token) => {
      const stemmed = stem(token);
      return SYNONYMS[stemmed] ?? SYNONYMS[token] ?? stemmed;
    });
}

export type FaqMatch = { entry: FaqEntry; score: number };

export function matchFaq(query: string): FaqMatch | null {
  const queryTokens = Array.from(new Set(tokenize(query)));
  if (!queryTokens.length) return null;

  const normalizedQuery = query.toLowerCase().trim();
  let best: FaqMatch | null = null;

  for (const entry of FAQ_ENTRIES) {
    const entryTokens = new Set(tokenize(`${entry.question} ${entry.keywords.join(" ")}`));
    let score = 0;

    for (const token of queryTokens) {
      if (entryTokens.has(token)) score += 2;
      else if (token.length >= 4 && Array.from(entryTokens).some((candidate) => candidate.startsWith(token))) {
        score += 1;
      }
    }

    if (normalizedQuery.length > 5 && entry.question.toLowerCase().includes(normalizedQuery)) {
      score += 4;
    }

    if (score > (best?.score ?? 0)) best = { entry, score };
  }

  // Require a real overlap; a single weak hit is treated as "no answer".
  if (!best || best.score < 2) return null;
  return best;
}
