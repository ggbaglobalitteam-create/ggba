import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getSessionUserId, jsonError, requireSession } from "@/lib/api/routeUtils";

const updateProfileSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  phone: z.string().nullable().optional(),
  avatar: z.string().max(1_500_000).refine((value) =>
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
    || /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  ).nullable().optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(6).optional(),
  // Agent-specific fields
  companyName: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  businessRegistrationNo: z.string().nullable().optional(),
  taxId: z.string().nullable().optional(),
  directorId: z.string().nullable().optional(),
});

export async function GET() {
  try {
    const session = await requireSession();
    if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

    const userId = getSessionUserId(session);
    const email = session.user?.email;

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          ...(userId ? [{ id: userId }] : []),
          ...(email ? [{ email: email.toLowerCase() }] : []),
        ],
      },
      include: {
        agent: true,
      },
    });

    if (!user) {
      return jsonError(404, "User not found", "USER_NOT_FOUND");
    }

    return NextResponse.json({
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatar: user.avatar,
      role: user.role,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt,
      agent: user.agent
        ? {
            id: user.agent.id,
            status: user.agent.status,
            companyName: user.agent.companyName,
            address: user.agent.address,
            businessRegistrationNo: user.agent.businessRegistrationNo,
            taxId: user.agent.taxId,
            directorId: user.agent.directorId,
          }
        : null,
    });
  } catch (error) {
    console.error("[Profile GET Error]", error);
    return jsonError(500, "Failed to load profile", "PROFILE_ERROR");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await requireSession();
    if (!session) return jsonError(401, "Unauthorized", "UNAUTHORIZED");

    const userId = getSessionUserId(session);
    const email = session.user?.email;

    const user = await prisma.user.findFirst({
      where: {
        OR: [
          ...(userId ? [{ id: userId }] : []),
          ...(email ? [{ email: email.toLowerCase() }] : []),
        ],
      },
      include: {
        agent: true,
      },
    });

    if (!user) {
      return jsonError(404, "User not found", "USER_NOT_FOUND");
    }

    const raw = await req.json().catch(() => null);
    const parsed = updateProfileSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(400, "Invalid request payload", "VALIDATION_ERROR");
    }

    const data = parsed.data;
    const userUpdateData: Record<string, unknown> = {};

    if (data.firstName !== undefined) userUpdateData.firstName = data.firstName;
    if (data.lastName !== undefined) userUpdateData.lastName = data.lastName;
    if (data.phone !== undefined) userUpdateData.phone = data.phone;
    if (data.avatar !== undefined) userUpdateData.avatar = data.avatar;

    // Handle Password Change if requested
    if (data.newPassword) {
      if (!data.currentPassword) {
        return jsonError(400, "Current password is required to set a new password", "CURRENT_PASSWORD_REQUIRED");
      }

      if (!user.password) {
        return jsonError(400, "No password currently set for this account", "NO_PASSWORD_SET");
      }

      const isCurrentValid = await bcrypt.compare(data.currentPassword, user.password);
      if (!isCurrentValid) {
        return jsonError(400, "The current password you entered is incorrect", "INVALID_CURRENT_PASSWORD");
      }

      userUpdateData.password = await bcrypt.hash(data.newPassword, 10);
    }

    // Update User record
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: userUpdateData,
      include: { agent: true },
    });

    // Update Agent details if user has AGENT role
    let updatedAgent = updatedUser.agent;
    if (user.role === "AGENT") {
      const agentData: Record<string, unknown> = {};
      if (data.companyName !== undefined) agentData.companyName = data.companyName;
      if (data.address !== undefined) agentData.address = data.address;
      if (data.businessRegistrationNo !== undefined) agentData.businessRegistrationNo = data.businessRegistrationNo;
      if (data.taxId !== undefined) agentData.taxId = data.taxId;
      if (data.directorId !== undefined) agentData.directorId = data.directorId;

      if (Object.keys(agentData).length > 0) {
        updatedAgent = await prisma.agent.upsert({
          where: { userId: user.id },
          update: agentData,
          create: {
            userId: user.id,
            status: "PENDING",
            companyName: data.companyName || null,
            address: data.address || null,
            businessRegistrationNo: data.businessRegistrationNo || null,
            taxId: data.taxId || null,
            directorId: data.directorId || null,
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        firstName: updatedUser.firstName,
        lastName: updatedUser.lastName,
        phone: updatedUser.phone,
        avatar: updatedUser.avatar,
        role: updatedUser.role,
        emailVerified: updatedUser.emailVerified,
        createdAt: updatedUser.createdAt,
        agent: updatedAgent
          ? {
              id: updatedAgent.id,
              status: updatedAgent.status,
              companyName: updatedAgent.companyName,
              address: updatedAgent.address,
              businessRegistrationNo: updatedAgent.businessRegistrationNo,
              taxId: updatedAgent.taxId,
              directorId: updatedAgent.directorId,
            }
          : null,
      },
    });
  } catch (error) {
    console.error("[Profile PATCH Error]", error);
    return jsonError(500, "Failed to update profile", "PROFILE_UPDATE_ERROR");
  }
}
