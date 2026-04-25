import { createHash, randomUUID } from "node:crypto";
import { basename } from "node:path";

export function nowIso(): string {
  return new Date().toISOString();
}

export function generateId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

export function hashText(text: string): string {
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}

export function repoNameFromPath(rootPath: string): string {
  return basename(rootPath.replace(/[\\/]+$/, "")) || "repo";
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_./-]+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
}

export function summarizeStack(fileNames: string[]): string {
  const flags = [
    fileNames.some((name) => name === "package.json") ? "Node.js" : "",
    fileNames.some((name) => name === "tsconfig.json") ? "TypeScript" : "",
    fileNames.some((name) => name === "requirements.txt" || name === "pyproject.toml") ? "Python" : "",
    fileNames.some((name) => name === "Cargo.toml") ? "Rust" : "",
    fileNames.some((name) => name === "go.mod") ? "Go" : "",
    fileNames.some((name) => name === "next.config.js" || name === "next.config.ts") ? "Next.js" : "",
  ].filter(Boolean);
  return flags.length ? flags.join(" + ") : "Unclassified repo";
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
