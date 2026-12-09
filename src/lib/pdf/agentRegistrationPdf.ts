import { createFormPdf, displayFormValue, type FormPdfSection } from "./formPdf";

type AgentRegistration = {
  id: string;
  status: string;
  createdAt: Date;
  companyName: string | null;
  address: string | null;
  businessRegistrationNo: string | null;
  taxId: string | null;
  directorId: string | null;
  user: { firstName: string; lastName: string; email: string; phone: string | null; emailVerified: Date | null };
  documents: { type: string; label: string; fileName: string; status: string; createdAt: Date }[];
};

export function createAgentRegistrationPdf(agent: AgentRegistration) {
  const sections: FormPdfSection[] = [
    { title: "Registration", groups: [{ rows: [
      ["Agent reference", agent.id],
      ["Registered", agent.createdAt.toISOString()],
      ["Review status", agent.status],
    ] }] },
    { title: "Representative and contact details", groups: [{ rows: [
      ["First name", agent.user.firstName],
      ["Last name", agent.user.lastName],
      ["Email", agent.user.email],
      ["Phone", displayFormValue(agent.user.phone)],
      ["Email verified", displayFormValue(Boolean(agent.user.emailVerified))],
    ] }] },
    { title: "Agency details", groups: [{ rows: [
      ["Company name", displayFormValue(agent.companyName)],
      ["Registered office address", displayFormValue(agent.address)],
      ["Business registration number", displayFormValue(agent.businessRegistrationNo)],
      ["Tax ID / PAN", displayFormValue(agent.taxId)],
      ["Director identification ID", displayFormValue(agent.directorId)],
    ] }] },
    { title: "Submitted verification documents", groups: agent.documents.length ? agent.documents.map((doc) => ({
      title: doc.label,
      rows: [
        ["Document type", doc.type.replaceAll("_", " ")],
        ["File name", doc.fileName],
        ["Review status", doc.status],
        ["Uploaded", doc.createdAt.toISOString()],
      ],
    })) : [{ rows: [["Documents", "No verification files have been submitted."]] }] },
  ];
  return createFormPdf("Agent registration and KYC form", sections);
}
