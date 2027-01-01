import type { Migration } from "./index";

const APPROVAL = /^\s*-- destructive-ok:[ \t]*\S/m;

/** Loses data, or removes a name that the deployed code may still use. */
const DESTRUCTIVE = [
  /\bDROP\s+(?!NOT\s+NULL\b|DEFAULT\b)/i,
  /\bTRUNCATE\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bRENAME\b/i,
  /\bSET\s+DATA\s+TYPE\b/i,
  /\bALTER\s+COLUMN\s+\S+\s+TYPE\b/i,
];

const stripComments = (sql: string) => sql.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--.*$/gm, "");

function parseStatements(sql: string) {
  return sql
    .split(/--> statement-breakpoint|(?<=;)[ \t]*\n/)
    .map((raw) => ({ text: stripComments(raw).trim(), approved: APPROVAL.test(raw) }))
    .filter(({ text }) => text !== "")
    .map((statement) => ({
      ...statement,
      destructive: DESTRUCTIVE.some((pattern) => pattern.test(statement.text)),
    }));
}

/**
 * Returns the statements that can delete something and carry no
 * `-- destructive-ok: <reason>` comment right above them.
 */
export function findUnapprovedDestructiveStatements(sql: string): string[] {
  return parseStatements(sql)
    .filter(({ destructive, approved }) => destructive && !approved)
    .map(({ text }) => text);
}

export function mixesSafeAndDestructive(sql: string): boolean {
  return new Set(parseStatements(sql).map(({ destructive }) => destructive)).size > 1;
}

/**
 * Additions must exist before the new code runs. Deletions must wait until it
 * runs, because the version still live selects the column being dropped.
 */
export function splitPendingByDeploy(pending: Migration[]) {
  const isDeletion = ({ sql }: Migration) => parseStatements(sql).some((s) => s.destructive);
  return {
    beforeDeploy: pending.filter((m) => !isDeletion(m)).map(({ tag }) => tag),
    afterDeploy: pending.filter(isDeletion).map(({ tag }) => tag),
  };
}
