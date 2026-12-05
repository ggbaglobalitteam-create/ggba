import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { allowAuthAttempt, hashAuthToken } from "@/lib/authThrottle";
import { prisma } from "@/lib/prisma";

const credentialsSchema = z.object({
  email: z.string().min(3),
  password: z.string().min(6).optional(),
  autoLoginToken: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});
const authSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;

type SessionUserExtras = {
  id?: string;
  role?: string;
  image?: string | null;
};

type TokenExtras = {
  credentialVersion?: string;
  signedInAt?: number;
  lastActiveAt?: number;
  userId?: string;
  role?: string;
  image?: string | null;
};

function credentialVersion(password: string | null) {
  return createHash("sha256").update(password ?? "").digest("hex");
}

function timeoutMs(value: string | undefined) {
  const minutes = Number(value);
  return Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : 0;
}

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

        if (autoLoginToken) {
          const consumed = await prisma.verificationToken.deleteMany({
            where: { identifier: `login:${normalizedEmail}`, token: hashAuthToken(autoLoginToken), expires: { gt: new Date() } },
          });
          if (consumed.count !== 1) return null;
        } else if (!password || !(await allowAuthAttempt("login-password", normalizedEmail, 15, 10 * 60_000))) return null;

        const user = autoLoginToken || isEmail
          ? await prisma.user.findUnique({ where: { email: normalizedEmail } })
          : await prisma.user.findFirst({ where: { phone: identifier } });
        if (!user || user.suspended || (!user.emailVerified && user.role !== "ADMIN")) return null;
        if (!autoLoginToken && (!user.password || !password || !(await bcrypt.compare(password, user.password)))) {
          return null;
        }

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
    async jwt({ token, user }) {
      const current = token as TokenExtras;
      const userId = user?.id ?? current.userId;
      if (!userId) return null;
      const now = Date.now();
      const idle = timeoutMs(process.env.SESSION_IDLE_MINUTES);
      const absolute = timeoutMs(process.env.SESSION_MAX_MINUTES);
      const account = await prisma.user.findUnique({
        where: { id: userId },
        select: { password: true, role: true, suspended: true, avatar: true },
      });
      if (!account || account.suspended) return null;

      const version = credentialVersion(account.password);
      if (user) {
        current.signedInAt = now;
        current.credentialVersion = version;
      } else if (current.credentialVersion !== version || !current.signedInAt || !current.lastActiveAt
        || (idle && now - current.lastActiveAt >= idle)
        || (absolute && now - current.signedInAt >= absolute)) {
        return null;
      }
      current.userId = userId;
      current.role = account.role;
      current.image = account.avatar;
      current.lastActiveAt = now;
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
