import type { NextAuthConfig } from "next-auth";

/**
 * Auth.js settings that don't touch the database, shared by the proxy
 * (which only needs to read the session cookie) and src/server/auth.ts.
 */
const secureCookies = process.env.APP_ENV === "production" || process.env.APP_ENV === "staging" || (process.env.AUTH_URL ?? "").startsWith("https://");

export const authConfig = {
  pages: { signIn: "/login" },
  trustHost: true,
  // Production (HTTPS): the __Host- prefix pins the cookie to this host and path / (Phase 7 §6.2).
  ...(secureCookies
    ? {
        cookies: {
          sessionToken: {
            name: "__Host-authjs.session-token",
            options: { httpOnly: true, sameSite: "lax" as const, path: "/", secure: true },
          },
        },
      }
    : {}),
  session: {
    strategy: "jwt",
    // Upper bound. The real inactivity limit is Settings › Security ›
    // session timeout (1–24 h), checked in getCurrentUser().
    maxAge: 24 * 60 * 60,
    updateAge: 5 * 60,
  },
  providers: [],
  callbacks: {
    // The JWT holds only userId and sessionVersion. Client-sent `update()`
    // data is ignored so a revoked token can't re-validate itself.
    // The JWT holds userId, sessionVersion and the session row id (Phase 7 §3.1);
    // revocation, idle and absolute limits are checked against that row.
    jwt({ token, user }) {
      if (user?.id) {
        return { userId: user.id, sessionVersion: user.sessionVersion ?? 0, sid: user.sessionId ?? "" };
      }
      return { userId: token.userId, sessionVersion: token.sessionVersion, sid: token.sid };
    },
    session({ session, token }) {
      session.userId = token.userId ?? "";
      session.sessionVersion = token.sessionVersion ?? -1;
      session.sessionId = token.sid ?? "";
      return session;
    },
  },
} satisfies NextAuthConfig;
