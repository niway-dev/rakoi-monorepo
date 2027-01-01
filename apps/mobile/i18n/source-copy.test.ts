import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const MOBILE_ROOT = join(__dirname, "..");
const SCANNED_DIRS = ["app", "components", "features"];
const SPANISH_MARK = /[áéíóúüñÁÉÍÓÚÜÑ¿¡]/;

/**
 * Visible copy lives in `i18n/{es,en}.ts`. No `.tsx` file may keep a string with
 * Spanish accents or Spanish question/exclamation marks; add an entry there
 * instead. Entries here are the allowed exceptions, with the reason.
 */
const EXCEPTIONS: string[] = [];

function tsxFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(join(MOBILE_ROOT, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...tsxFiles(path));
    else if (entry.name.endsWith(".tsx")) files.push(path);
  }
  return files;
}

function findings(): string[] {
  const findings: string[] = [];
  for (const dir of SCANNED_DIRS) {
    for (const file of tsxFiles(dir)) {
      const source = readFileSync(join(MOBILE_ROOT, file), "utf8");
      const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
      const add = (node: ts.Node, text: string) => {
        if (!SPANISH_MARK.test(text)) return;
        const { line } = ast.getLineAndCharacterOfPosition(node.getStart(ast));
        const entry = `${relative(MOBILE_ROOT, join(MOBILE_ROOT, file))}:${line + 1} ${JSON.stringify(text)}`;
        if (!EXCEPTIONS.includes(entry)) findings.push(entry);
      };
      const visit = (node: ts.Node) => {
        if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
          add(node, node.text);
        } else if (
          ts.isTemplateHead(node) ||
          ts.isTemplateMiddle(node) ||
          ts.isTemplateTail(node)
        ) {
          add(node, node.text);
        } else if (ts.isJsxText(node)) {
          add(node, node.text.trim());
        }
        ts.forEachChild(node, visit);
      };
      visit(ast);
    }
  }
  return findings;
}

describe("screen copy", () => {
  it("keeps Spanish accents and question marks out of .tsx files", () => {
    expect(findings()).toEqual([]);
  });
});
