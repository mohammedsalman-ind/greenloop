import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught render error:", error, errorInfo);
    const isChunkError =
      /Failed to fetch dynamically imported module/i.test(error.message) ||
      /Loading chunk .* failed/i.test(error.message);
    if (isChunkError) {
      const lastReload = Number(sessionStorage.getItem("last_chunk_reload") || "0");
      if (Date.now() - lastReload > 8000) {
        sessionStorage.setItem("last_chunk_reload", String(Date.now()));
        window.location.reload();
      }
    }
  }

  public render() {
    if (this.state.hasError) {
      return (
        <main
          role="alert"
          aria-live="assertive"
          className="flex min-h-screen items-center justify-center bg-[#f6f5f0] px-6 text-[#26342b] dark:bg-[#101913] dark:text-[#f2f3ef]"
        >
          <div className="flex max-w-md flex-col items-center gap-4 rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-lg dark:border-gray-800 dark:bg-gray-900">
            <div className="flex size-12 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-950/50 dark:text-red-400 font-bold text-xl">
              !
            </div>
            <h1 className="font-archivo text-xl font-bold">Something went wrong</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {this.state.error?.message || "An unexpected error occurred while loading this view."}
            </p>
            <div className="mt-2 flex gap-3">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, error: null })}
                className="rounded-lg bg-loop-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-loop-700 transition"
              >
                Try again
              </button>
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  window.location.href = "/app/explore";
                }}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800 transition"
              >
                Go to Dashboard
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
