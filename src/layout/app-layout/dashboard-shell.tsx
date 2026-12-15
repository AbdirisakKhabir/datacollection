"use client";

import { ToastProvider } from "@/components/ui/toast";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import AppHeader from "@/layout/app-layout/header";
import AppSidebar from "@/layout/app-layout/sidebar";
import { PermissionsProvider, type ClientUser } from "@/lib/can";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export default function DashboardShell({
  user,
  children,
}: {
  user: ClientUser;
  children: React.ReactNode;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <PermissionsProvider user={user}>
        <ToastProvider>
          <SidebarProvider>
            <AppSidebar />
            <SidebarInset>
              <AppHeader />
              <div className="mx-auto w-full max-w-(--breakpoint-2xl) p-4 md:p-6">{children}</div>
            </SidebarInset>
          </SidebarProvider>
        </ToastProvider>
      </PermissionsProvider>
    </QueryClientProvider>
  );
}
