import type { Prisma } from "@prisma/client";

const studentPurposes = ["student", "student visa"];

export function isStudentApplication(purpose: string) {
  return studentPurposes.includes(purpose.toLowerCase());
}

export function institutionAssignmentFor(userId: string): Prisma.ApplicationAssignmentWhereInput {
  return {
    application: { purpose: { in: studentPurposes, mode: "insensitive" } },
    organization: { kind: "INSTITUTION", members: { some: { userId } } },
  };
}

export function assignmentFor(userId: string): Prisma.ApplicationAssignmentWhereInput {
  return { OR: [{ assigneeId: userId }, institutionAssignmentFor(userId)] };
}

export const institutionAdmissionStatuses = ["ADMISSION_OFFERED", "ADMISSION_DECLINED"] as const;
