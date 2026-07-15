const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:8080";

export interface AlgoInfo {
  name: string;
  publicKeyLen: number;
  secretKeyLen: number;
  maxSigLen: number;
  securityLevel: string;
}

export interface KeygenResult {
  algorithm: string;
  publicKey: string;
  secretKey: string;
  timingMs: string;
}

export interface SignResult {
  algorithm: string;
  signature: string;
  sigLen: number;
  timingMs: string;
}

export interface VerifyResult {
  algorithm: string;
  valid: boolean;
  timingMs: string;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.error ?? `request to ${path} failed (${res.status})`);
  }
  return body as T;
}

export const api = {
  algorithms: () => req<AlgoInfo[]>("/api/algorithms"),
  keygen: (algorithm: string) =>
    req<KeygenResult>("/api/keygen", {
      method: "POST",
      body: JSON.stringify({ algorithm }),
    }),
  sign: (algorithm: string, secretKey: string, message: string) =>
    req<SignResult>("/api/sign", {
      method: "POST",
      body: JSON.stringify({ algorithm, secretKey, message }),
    }),
  verify: (algorithm: string, publicKey: string, message: string, signature: string) =>
    req<VerifyResult>("/api/verify", {
      method: "POST",
      body: JSON.stringify({ algorithm, publicKey, message, signature }),
    }),
};
