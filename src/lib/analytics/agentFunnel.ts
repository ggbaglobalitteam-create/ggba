export function applicationProgress(formData: unknown) {
  const fields = formData && typeof formData === "object" ? formData as Record<string, unknown> : {};
  const asStep = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 ? Math.min(50, value) : 0;
  return {
    step: Math.max(asStep(fields.__furthestStep), asStep(fields.currentStep)),
    submitted: typeof fields.__submittedAt === "string" && fields.__submittedAt.length > 0,
  };
}

export type AgentFunnelStage = "documents" | "payment" | "appointment";

export type AgentFunnelConfig = {
  formSteps: string[];
  requiredDocuments: string[];
  afterSubmission: AgentFunnelStage[];
};

type Application = {
  id: string;
  visaConfigKey: string;
  formData: unknown;
  status: string;
  updatedAt: Date;
  documents: { documentId: string; status: string; fileUrl: string | null; updatedAt: Date }[];
  payments: { status: string; createdAt: Date }[];
  appointments: { createdAt: Date }[];
};

const stageLabels: Record<AgentFunnelStage, string> = {
  documents: "Required documents uploaded",
  payment: "Payment recorded",
  appointment: "Appointment booked",
};

export function summarizeAgentFunnel(
  applications: Application[],
  configuration: Record<string, AgentFunnelConfig>,
  staleBefore: Date,
  latestBlocker: ReadonlyMap<string, Date> = new Map(),
) {
  const grouped = new Map<string, Application[]>();
  for (const application of applications) {
    const entries = grouped.get(application.visaConfigKey);
    if (entries) entries.push(application);
    else grouped.set(application.visaConfigKey, [application]);
  }

  return Array.from(grouped, ([key, entries]) => {
    const config = configuration[key];
    const formLength = config?.formSteps.length || Math.max(1, ...entries.map((item) => applicationProgress(item.formData).step + 1));
    const afterSubmission = config?.afterSubmission ?? [];
    const steps = [
      ...Array.from({ length: formLength }, (_, index) => config?.formSteps[index] ?? `Step ${index + 1}`),
      ...afterSubmission.map((stage) => stageLabels[stage]),
    ].map((label, index) => ({ index, label, reached: 0, advanced: 0, inProgress: 0, stalled: 0, closed: 0 }));
    let submitted = 0;
    let completed = 0;

    for (const application of entries) {
      const progress = applicationProgress(application.formData);
      const satisfied = afterSubmission.map((stage) => {
        if (stage === "payment") return application.payments.some((payment) => payment.status !== "FAILED");
        if (stage === "appointment") return application.appointments.length > 0;
        const uploaded = new Set(application.documents.filter((doc) =>
          doc.fileUrl && ["UPLOADED", "VERIFIED", "REJECTED"].includes(doc.status)
        ).map((doc) => doc.documentId));
        return config!.requiredDocuments.every((id) => uploaded.has(id));
      });

      if (progress.submitted) submitted++;
      const nextStage = satisfied.indexOf(false);
      const lastReached = progress.submitted
        ? nextStage === -1 ? steps.length : formLength + nextStage
        : Math.min(formLength - 1, progress.step);
      for (let index = 0; index <= lastReached && index < steps.length; index++) {
        steps[index].reached++;
        if (index < lastReached) steps[index].advanced++;
      }
      if (lastReached === steps.length) {
        completed++;
      } else if (application.status === "APPROVED" || application.status === "REJECTED") {
        steps[lastReached].closed++;
      } else {
        const lastActivity = Math.max(
          application.updatedAt.getTime(),
          latestBlocker.get(application.id)?.getTime() ?? 0,
          ...application.documents.map((doc) => doc.updatedAt.getTime()),
          ...application.payments.map((payment) => payment.createdAt.getTime()),
          ...application.appointments.map((appointment) => appointment.createdAt.getTime()),
        );
        if (lastActivity <= staleBefore.getTime()) steps[lastReached].stalled++;
        else steps[lastReached].inProgress++;
      }
    }

    return { key, started: entries.length, submitted, completed, knownConfiguration: Boolean(config), steps };
  });
}
