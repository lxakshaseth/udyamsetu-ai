"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useState } from "react";
import type { AppMode } from "@/lib/api";

type AppContextValue = {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  language: "English" | "Hindi" | "Hinglish";
  setLanguage: (language: "English" | "Hindi" | "Hinglish") => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
  }));
  const [mode, setMode] = useState<AppMode>(
    process.env.NEXT_PUBLIC_DEFAULT_MODE === "live" ? "live" : "demo",
  );
  const [language, setLanguage] =
    useState<AppContextValue["language"]>("English");

  const value = useMemo(
    () => ({ mode, setMode, language, setLanguage }),
    [mode, language],
  );

  return (
    <QueryClientProvider client={queryClient}>
      <AppContext.Provider value={value}>{children}</AppContext.Provider>
    </QueryClientProvider>
  );
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
