import GridShape from "@/components/common/grid-shape";
import ThemeToggler from "@/components/common/theme-toggler";
import { ThemeProvider } from "@/context/theme-context";

/** Auth pages: a single centered card over a soft background. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <div className="relative z-1 flex min-h-screen items-center justify-center overflow-hidden bg-gray-50 px-4 py-10 dark:bg-gray-900">
        <GridShape />
        {children}
        <div className="fixed inset-e-6 bottom-6 z-50 hidden sm:block">
          <ThemeToggler />
        </div>
      </div>
    </ThemeProvider>
  );
}
