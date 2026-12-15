import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { metaFromHeaders } from "./request-context";
import { LoginError, verifyLogin } from "./services/auth";

class LoginFailed extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials, request) {
        try {
          const meta = metaFromHeaders(request.headers);
          const user = await verifyLogin(
            {
              email: String(credentials?.email ?? ""),
              password: String(credentials?.password ?? ""),
            },
            meta,
          );
          // Phase 7 §3.1: one session row per login; the JWT carries only its id.
          const { startWebSession } = await import("./security/login-session");
          const session = await startWebSession(user.id, meta);
          return { id: user.id, sessionVersion: user.sessionVersion, sessionId: session.id };
        } catch (error) {
          if (error instanceof LoginError) throw new LoginFailed(error.code);
          throw error;
        }
      },
    }),
  ],
});
