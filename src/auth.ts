import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z.string().min(3),
  password: z.string().min(6).optional(),
  autoLoginToken: z.string().min(16).optional(),
});
const authSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;

type SessionUserExtras = {
  id?: string;
  role?: string;
  image?: string | null;
};

type TokenExtras = {
  userId?: string;
  role?: string;
  image?: string | null;
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  secret: authSecret,
  trustHost: true,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/portal/login",
    error: "/portal/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
        autoLoginToken: { label: "AutoLoginToken", type: "text" },
      },
      async authorize(raw) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;

        const { email, password, autoLoginToken } = parsed.data;
        const identifier = email.trim();
        const isEmail = identifier.includes("@");
        const normalizedEmail = identifier.toLowerCase();

        // 1. Single-use Auto-Login Token (issued immediately upon OTP verification)
        if (autoLoginToken) {
          const verificationRecord = await prisma.verificationToken.findFirst({
            where: {
              identifier: normalizedEmail,
              token: autoLoginToken,
              expires: { gte: new Date() },
            },
          });

          if (!verificationRecord) return null;

          // Consume token immediately (single-use)
          await prisma.verificationToken.deleteMany({
            where: { token: autoLoginToken },
          });

          const user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
          });

          if (!user || user.suspended) return null;

          return {
            id: user.id,
            email: user.email,
            name: `${user.firstName} ${user.lastName}`.trim(),
            role: user.role,
            image: user.avatar,
          };
        }

        // 2. Standard Password Login
        if (!password) return null;

        const user = isEmail
          ? await prisma.user.findUnique({ where: { email: normalizedEmail } })
          : await prisma.user.findFirst({ where: { phone: identifier } });
        if (!user || !user.password) return null;
        if (user.suspended) return null;
        if (!user.emailVerified && user.role !== "ADMIN") return null;

        const ok = await bcrypt.compare(password, user.password);
        if (!ok) return null;

        // Login tracking for inactivity reminders. Best-effort: a logging
        // failure must never block sign-in.
        try {
          await prisma.userActivity.upsert({
            where: { userId: user.id },
            create: { userId: user.id, lastLoginAt: new Date() },
            update: { lastLoginAt: new Date() },
          });
        } catch (error) {
          console.error("[auth] failed to record last login", error);
        }

        return {
          id: user.id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`.trim(),
          role: user.role,
          image: user.avatar,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        const u = user as SessionUserExtras;
        if (u.id) (token as TokenExtras).userId = u.id;
        if (u.role) (token as TokenExtras).role = u.role;
        if (u.image) (token as TokenExtras).image = u.image;
      }
      if (trigger === "update" && (session as { image?: string | null })?.image !== undefined) {
        (token as TokenExtras).image = (session as { image?: string | null }).image;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const s = session.user as SessionUserExtras;
        const t = token as TokenExtras;
        s.id = t.userId;
        s.role = t.role;
        if (t.image !== undefined) session.user.image = t.image ?? undefined;
      }
      return session;
    },
  },
});
