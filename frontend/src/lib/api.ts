import i18n from "@/i18n";

// In-memory ETag cache mapping URL paths to their last known ETag and cached JSON data
const etagStore = new Map<string, { etag: string; data: unknown }>();

export interface ApiRequestOptions {
  skipEtag?: boolean;
  headers?: Record<string, string>;
}

export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  options?: ApiRequestOptions
): Promise<T> {
  const url = `/api${path}`;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-GreenLoop-Client": "web",
    ...(options?.headers || {}),
  };

  const cached = method === "GET" && !options?.skipEtag ? etagStore.get(url) : undefined;
  if (cached?.etag) {
    headers["If-None-Match"] = cached.etag;
  }

  const response = await fetch(url, {
    method,
    credentials: "same-origin",
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
  });

  // 304 Not Modified: Return cached response immediately without parsing or transferring body!
  if (response.status === 304 && cached) {
    return cached.data as T;
  }

  const result = await response.json().catch(() => ({ error: i18n.t("backend.serverUnavailable") }));
  if (!response.ok) throw new Error(result.error ?? "The request failed.");

  // If server provided an ETag header on a GET request, cache it
  if (method === "GET") {
    const etag = response.headers.get("ETag");
    if (etag) {
      etagStore.set(url, { etag, data: result });
    }
  }

  return result as T;
}

export function clearEtagCache() {
  etagStore.clear();
}

export async function uploadFile(file: File): Promise<string> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(i18n.t("backend.readFileFailed")));
    reader.readAsDataURL(file);
  });
  return (await api<{ ref: string }>("/uploads", "POST", { name: file.name, data })).ref;
}
