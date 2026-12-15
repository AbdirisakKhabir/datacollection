/**
 * Browser side of Phase 7 §3.4 and §9.2. The API client asks these when a
 * request needs a fresh password confirmation, an export reason, or an
 * approval. <SecurityPrompts /> (in the dashboard layout) registers the
 * dialogs; without it, the requests just fail with the server's message.
 */
export interface SecurityPromptHandlers {
  /** Resolves true when the password was confirmed. */
  stepUp: () => Promise<boolean>;
  /** Resolves the reason, or null when cancelled. */
  exportReason: (rows: number) => Promise<string | null>;
  /** Shows "ask for approval"; resolves true when a request was sent. */
  exportApproval: (info: { kind: string; surveyId: string | null }) => Promise<boolean>;
}

let handlers: SecurityPromptHandlers | null = null;
let pendingStepUp: Promise<boolean> | null = null;

export function registerSecurityPrompts(h: SecurityPromptHandlers | null) {
  handlers = h;
}

/** One dialog for parallel requests that all need a step-up. */
export function askStepUp(): Promise<boolean> {
  if (!handlers) return Promise.resolve(false);
  pendingStepUp ??= handlers.stepUp().finally(() => {
    pendingStepUp = null;
  });
  return pendingStepUp;
}

export function askExportReason(rows: number) {
  return handlers ? handlers.exportReason(rows) : Promise.resolve(null);
}

export function askExportApproval(info: { kind: string; surveyId: string | null }) {
  return handlers ? handlers.exportApproval(info) : Promise.resolve(false);
}
