import type { Migration } from "./index";

const APPROVAL = /^-- destructive-ok:[ \t]*\S/;

/** Loses data, or removes a name that the deployed code may still use. */
const DESTRUCTIVE = [
  /\bDROP\s+(?!NOT\s+NULL\b|DEFAULT\b)/i,
  /\bTRUNCATE\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bRENAME\b/i,
  /\bSET\s+SCHEMA\b/i,
  /\bSET\s+DATA\s+TYPE\b/i,
  /\bALTER\s+(?:COLUMN\s+)?(?!COLUMN\b)\S+\s+TYPE\b/i,
];

// Line comment, block comment, E'' string with backslash escapes, string, quoted name, $$ body, or end of statement.
const TOKEN =
  /--[^\n]*|\/\*[\s\S]*?\*\/|\b[eE]'(?:\\[\s\S]|[^'\\]|'')*'|'(?:[^']|'')*'|"(?:[^"]|"")*"|\$(\w*)\$[\s\S]*?\$\1\$|;/g;

type Statement = { text: string; approved: boolean; destructive: boolean };

function parseStatements(sql: string): Statement[] {
  const statements: Statement[] = [];
  let text = "";
  // Same statement with names and strings blanked, so their content is not read as SQL.
  let code = "";
  let approved = false;
  let position = 0;

  const closeStatement = () => {
    if (text.trim() !== "") {
      const destructive = DESTRUCTIVE.some((pattern) => pattern.test(code));
      statements.push({ text: text.trim(), approved, destructive });
    }
    text = "";
    code = "";
    approved = false;
  };

  for (const match of sql.matchAll(TOKEN)) {
    const [token] = match;
    const before = sql.slice(position, match.index);
    position = match.index + token.length;
    text += before;
    code += before;

    if (token.startsWith("--") || token.startsWith("/*")) {
      if (APPROVAL.test(token)) approved = true;
      text += " ";
      code += " ";
      continue;
    }
    text += token;
    // A $$ body is executable code, so it stays visible.
    code += /^(?:E?'|")/i.test(token) ? '"_"' : token;
    if (token === ";") closeStatement();
  }
  text += sql.slice(position);
  code += sql.slice(position);
  closeStatement();

  return statements;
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
