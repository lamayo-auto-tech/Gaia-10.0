import ts from "typescript";
import { readdir, readFile } from "node:fs/promises";
import { resolve, relative } from "node:path";

/** Contextual guard for known artificial business data, not a proof of correctness. */
export async function scan(root = resolve(".")) {
  const issues = [];
  async function visit(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (
        [
          "node_modules",
          ".git",
          ".local",
          "tests",
          "artifacts",
          "playwright-report",
          "test-results",
          "docs",
          "dist",
        ].includes(entry.name)
      )
        continue;
      const path = resolve(dir, entry.name);
      const name = relative(root, path);
      if (entry.isDirectory()) {
        await visit(path);
        continue;
      }
      if (/^(seed-campaigns\.sql|test-flow\.sh)$/.test(entry.name))
        issues.push(`${name}: legacy simulation outside tests`);
      if (/^package\.json$/.test(entry.name)) {
        const pkg = JSON.parse(await readFile(path, "utf8"));
        for (const key of [
          ...Object.keys(pkg.dependencies || {}),
          ...Object.keys(pkg.devDependencies || {}),
        ])
          if (/^(aws-sdk|@aws-sdk\/)/.test(key))
            issues.push(`${name}: unexpected cloud runtime dependency`);
      }
      if (!/\.(ts|tsx|js|mjs|sql)$/.test(entry.name)) continue;
      const text = await readFile(path, "utf8");
      if (/\bTODO\b/.test(text))
        issues.push(`${name}: unfinished production code`);
      if (entry.name.endsWith(".sql")) {
        if (
          /metricas_simuladas|test_campaigns|demo_mode_sessions|s3_bucket/i.test(
            text
          )
        )
          issues.push(`${name}: demonstration or retired storage schema`);
        continue;
      }
      const source = ts.createSourceFile(
        name,
        text,
        ts.ScriptTarget.Latest,
        true,
        name.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
      );
      const add = (node, rule) =>
        issues.push(
          `${name}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${rule}`
        );
      function walk(node) {
        if (
          ts.isCallExpression(node) &&
          node.expression.getText(source) === "Math.random"
        )
          add(node, "unreviewed random production output");
        if (
          ts.isVariableDeclaration(node) &&
          /^(DEMO_|TEST_KEYS$|TEST_USERS$|sampleLogs$|sampleCode$|demoReport$|registeredUsers$)/.test(
            node.name.getText(source)
          )
        )
          add(node, "artificial business fixture");
        if (
          ts.isNewExpression(node) &&
          node.expression.getText(source) === "Promise" &&
          /setTimeout\(resolve/.test(node.getText(source))
        )
          add(node, "processing represented by a delay");
        if (
          ts.isPropertyAssignment(node) &&
          /^(impressions|impressoes|cliques|conversoes|receita|roi|ctr)$/.test(
            node.name.getText(source)
          ) &&
          ts.isNumericLiteral(node.initializer) &&
          Number(node.initializer.text) !== 0
        )
          add(node, "literal business measurement outside tests");
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          ["get", "post", "all"].includes(node.expression.name.text) &&
          node.arguments[0] &&
          ts.isStringLiteral(node.arguments[0]) &&
          /auth\/guest|test-mode/.test(node.arguments[0].text)
        )
          add(node, "demonstration endpoint");
        ts.forEachChild(node, walk);
      }
      walk(source);
    }
  }
  await visit(root);
  for (const directory of ["dist/public/assets", "server/dist"]) {
    async function bundle(dir) {
      for (const e of await readdir(dir, { withFileTypes: true }).catch(
        () => []
      )) {
        const p = resolve(dir, e.name);
        if (e.isDirectory()) await bundle(p);
        else if (
          /\.js$/.test(e.name) &&
          /DEMO_CAMPAIGNS|DEMO_METRICS|Seu CPC médio|Simulando vendas|visitante@gaia\.demo/.test(
            await readFile(p, "utf8")
          )
        )
          issues.push(`${relative(root, p)}: bundled demonstration data`);
      }
    }
    await bundle(resolve(root, directory));
  }
  return issues;
}
if (
  process.argv[1] &&
  import.meta.url === new URL(process.argv[1], "file://").href
) {
  const issues = await scan();
  if (issues.length) {
    console.error(issues.join("\n"));
    process.exitCode = 1;
  } else
    console.log(
      "No prohibited simulation patterns found in project source or built artifacts."
    );
}
