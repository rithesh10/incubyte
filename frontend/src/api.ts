import type { ApiResponse } from "./types";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "");

export async function apiRequest(path: string, options: RequestInit = {}): Promise<ApiResponse> {
  const token = localStorage.getItem("gather-token");
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  let response: Response;
  try { response = await fetch(`${API_URL}${path}`, { ...options, headers }); }
  catch { throw new Error("Could not connect to the server. Check that the backend is running."); }
  const body = (await response.json().catch(() => ({}))) as ApiResponse;
  if (!response.ok) throw new Error(body.message || "Something went wrong. Please try again.");
  return body;
}

export const apiBaseUrl = API_URL;
