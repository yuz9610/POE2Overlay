import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { BuildDraftConversionDiagnostic } from "../src/types";
import {
  conversionAnchorId,
  conversionFieldClassName,
  indexConversionDiagnostics,
  isOpenDiagnostic,
  severityForPath,
  worstSeverityForPrefix,
  type ConversionFieldSeverity,
  type ConversionDiagnosticsIndex,
} from "./conversionDiagnostics";

interface ConversionDiagnosticsContextValue {
  active: boolean;
  diagnostics: BuildDraftConversionDiagnostic[];
  openIssueCount: number;
  index: ConversionDiagnosticsIndex;
  severityForPath: (path: string) => ConversionFieldSeverity | null;
  severityForPrefix: (prefix: string) => ConversionFieldSeverity | null;
  clearPath: (path: string) => void;
  clearPrefix: (prefix: string) => void;
  fieldClassName: (path: string) => string | undefined;
  prefixClassName: (prefix: string) => string | undefined;
  scrollToPath: (path: string) => void;
}

const ConversionDiagnosticsContext =
  createContext<ConversionDiagnosticsContextValue | null>(null);

export function ConversionDiagnosticsProvider({
  diagnostics,
  children,
}: {
  diagnostics: BuildDraftConversionDiagnostic[];
  children: ReactNode;
}) {
  const [clearedPaths, setClearedPaths] = useState<Set<string>>(() => new Set());
  const index = useMemo(
    () => indexConversionDiagnostics(diagnostics),
    [diagnostics],
  );

  const clearPath = useCallback((path: string) => {
    setClearedPaths((previous) => {
      const next = new Set(previous);
      next.add(path);
      return next;
    });
  }, []);

  const clearPrefix = useCallback((prefix: string) => {
    setClearedPaths((previous) => {
      const next = new Set(previous);
      for (const item of diagnostics) {
        if (item.path.startsWith(prefix)) {
          next.add(item.path);
        }
      }
      return next;
    });
  }, [diagnostics]);

  const scrollToPath = useCallback((path: string) => {
    const element = document.getElementById(conversionAnchorId(path));
    element?.scrollIntoView({ behavior: "smooth", block: "center" });
    element?.classList.add("bd-conv-field--flash");
    window.setTimeout(() => {
      element?.classList.remove("bd-conv-field--flash");
    }, 1200);
  }, []);

  const value = useMemo<ConversionDiagnosticsContextValue>(() => {
    const severityAtPath = (path: string) =>
      severityForPath(index, path, clearedPaths);
    const severityAtPrefix = (prefix: string) =>
      worstSeverityForPrefix(index, prefix, clearedPaths);

    return {
      active: true,
      diagnostics,
      openIssueCount: diagnostics.filter(
        (item) => !clearedPaths.has(item.path) && isOpenDiagnostic(item),
      ).length,
      index,
      severityForPath: severityAtPath,
      severityForPrefix: severityAtPrefix,
      clearPath,
      clearPrefix,
      fieldClassName: (path: string) =>
        conversionFieldClassName(severityAtPath(path)),
      prefixClassName: (prefix: string) =>
        conversionFieldClassName(severityAtPrefix(prefix)),
      scrollToPath,
    };
  }, [clearedPaths, diagnostics, index, clearPath, clearPrefix, scrollToPath]);

  return (
    <ConversionDiagnosticsContext.Provider value={value}>
      {children}
    </ConversionDiagnosticsContext.Provider>
  );
}

export function useConversionDiagnostics(): ConversionDiagnosticsContextValue | null {
  return useContext(ConversionDiagnosticsContext);
}

export function ConversionFieldShell({
  path,
  children,
  className,
}: {
  path: string;
  children: ReactNode;
  className?: string;
}) {
  const ctx = useConversionDiagnostics();
  const severity = ctx?.severityForPath(path) ?? null;
  const fieldClass = ctx?.fieldClassName(path);

  return (
    <div
      id={conversionAnchorId(path)}
      className={[className, fieldClass].filter(Boolean).join(" ")}
      data-conv-path={path}
      data-conv-severity={severity ?? undefined}
    >
      {children}
    </div>
  );
}

export function useClearConversionPath() {
  const ctx = useConversionDiagnostics();
  return (path: string) => {
    ctx?.clearPath(path);
  };
}

export function useConversionPrefixClass(prefix: string): string | undefined {
  const ctx = useConversionDiagnostics();
  return ctx?.prefixClassName(prefix);
}
