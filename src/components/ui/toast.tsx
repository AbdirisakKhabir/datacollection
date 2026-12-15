"use client";

import { CheckCircleIcon, InfoCircleIcon, OctagonAlertIcon, XIcon } from "@/icons";
import { cn } from "@/utils";
import { Toast } from "@base-ui/react/toast";

function ToastProvider({ children }: { children: React.ReactNode }) {
  return (
    <Toast.Provider timeout={5000}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed inset-e-4 bottom-4 z-999999 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 outline-none">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

const icons = {
  success: <CheckCircleIcon className="size-5 text-green-500" />,
  error: <OctagonAlertIcon className="size-5 text-red-500" />,
  info: <InfoCircleIcon className="size-5 text-brand-500" />,
};

function ToastList() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((toast) => (
    <Toast.Root
      key={toast.id}
      toast={toast}
      className={cn(
        "flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-theme-lg transition-all duration-200 data-ending-style:translate-y-2 data-ending-style:opacity-0 data-starting-style:translate-y-2 data-starting-style:opacity-0 dark:border-gray-800 dark:bg-gray-900",
      )}
    >
      <span className="mt-0.5 shrink-0">
        {icons[(toast.type as keyof typeof icons) ?? "info"] ?? icons.info}
      </span>
      <Toast.Content className="min-w-0 flex-1">
        <Toast.Title className="text-sm font-medium text-gray-800 dark:text-white/90" />
        <Toast.Description className="mt-0.5 text-sm text-gray-500 dark:text-gray-400" />
      </Toast.Content>
      <Toast.Close
        aria-label="Close"
        className="shrink-0 rounded-md p-0.5 text-gray-400 hover:text-gray-700 dark:hover:text-white"
      >
        <XIcon className="size-4" />
      </Toast.Close>
    </Toast.Root>
  ));
}

/** `toast.success("Saved")`, `toast.error(message)`. */
function useToast() {
  const manager = Toast.useToastManager();
  const add = (type: "success" | "error" | "info") => (title: string, description?: string) =>
    manager.add({ type, title, description });
  return { success: add("success"), error: add("error"), info: add("info") };
}

export { ToastProvider, useToast };
