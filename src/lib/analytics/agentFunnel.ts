export function applicationProgress(formData: unknown) {
  const fields = formData && typeof formData === "object" ? formData as Record<string, unknown> : {};
  const asStep = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
  return {
    step: Math.max(asStep(fields.__furthestStep), asStep(fields.currentStep)),
    submitted: typeof fields.__submittedAt === "string" && fields.__submittedAt.length > 0,
  };
}

export function summarizeAgentFunnel(
  applications: { visaConfigKey: string; formData: unknown; updatedAt: Date }[],
  configuration: Record<string, string[]>,
  staleBefore: Date,
) {
  const cohorts = new Map<string, ReturnType<typeof applicationProgress>[]>();
  const stalled = new Map<string, number>();
  for (const application of applications) {
    const progress = applicationProgress(application.formData);
    const entries = cohorts.get(application.visaConfigKey) ?? [];
    entries.push(progress);
    cohorts.set(application.visaConfigKey, entries);
    if (!progress.submitted && application.updatedAt <= staleBefore) {
      const key = `${application.visaConfigKey}:${progress.step}`;
      stalled.set(key, (stalled.get(key) ?? 0) + 1);
    }
  }
  return Array.from(cohorts, ([key, entries]) => {
    const labels = configuration[key] ?? [];
    const lastIndex = Math.min(50, Math.max(labels.length - 1, ...entries.map((item) => item.step)));
    return {
      key,
      started: entries.length,
      submitted: entries.filter((item) => item.submitted).length,
      steps: Array.from({ length: lastIndex + 1 }, (_, index) => ({
        index,
        label: labels[index] ?? `Step ${index + 1}`,
        reached: entries.filter((item) => item.submitted || item.step >= index).length,
        stalled: stalled.get(`${key}:${index}`) ?? 0,
      })),
    };
  });
}
