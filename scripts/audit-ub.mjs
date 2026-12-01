#!/usr/bin/env node
/**
 * ============================================================================
 * 🔍 ub-mode Automated Quality Lever (`npm run audit:ub`)
 * ============================================================================
 * Mide:
 *  1. Complejidad Ciclomática (CC) y LOC por función (candidatos Crapper: CC >= 10)
 *  2. Similitud estructural de funciones por shingles (candidatos DRYer: >= 0.80)
 *
 * Uso: node scripts/audit-ub.mjs [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
const tsPath = fs.existsSync(path.join(ROOT, 'landing-site', 'node_modules', 'typescript'))
  ? '../landing-site/node_modules/typescript'
  : '../frontend-react/node_modules/typescript';
const ts = require(tsPath);

const SCAN_ROOTS = [
  { dir: path.join(ROOT, 'src'), recursive: true, exts: ['.ts'] },
  { dir: path.join(ROOT, 'frontend-react', 'src'), recursive: true, exts: ['.ts', '.tsx'] },
  { dir: path.join(ROOT, 'landing-site', 'src'), recursive: true, exts: ['.ts', '.tsx'] },
  { dir: path.join(ROOT, 'cloud-simulator-api'), recursive: true, exts: ['.mjs'] },
];

function collectFiles(dir, recursive, exts, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (recursive) collectFiles(full, true, exts, out);
    } else if (exts.includes(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

function computeCyclomaticComplexity(node) {
  let cc = 1;
  const visit = (n) => {
    switch (n.kind) {
      case ts.SyntaxKind.IfStatement:
      case ts.SyntaxKind.ConditionalExpression:
      case ts.SyntaxKind.ForStatement:
      case ts.SyntaxKind.ForInStatement:
      case ts.SyntaxKind.ForOfStatement:
      case ts.SyntaxKind.WhileStatement:
      case ts.SyntaxKind.DoStatement:
      case ts.SyntaxKind.CaseClause:
      case ts.SyntaxKind.CatchClause:
        cc++;
        break;
      case ts.SyntaxKind.BinaryExpression: {
        const op = n.operatorToken.kind;
        if (
          op === ts.SyntaxKind.AmpersandAmpersandToken ||
          op === ts.SyntaxKind.BarBarToken ||
          op === ts.SyntaxKind.QuestionQuestionToken
        ) {
          cc++;
        }
        break;
      }
      default:
        break;
    }
    ts.forEachChild(n, visit);
  };
  ts.forEachChild(node, visit);
  return cc;
}

function buildTokenShingles(code, k = 5) {
  const tokens = code
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'[^']*'|"[^"]*"|`[^`]*`/g, 'STR')
    .replace(/\b\d+(\.\d+)?\b/g, 'NUM')
    .match(/[A-Za-z_$][A-Za-z0-9_$]*|[{}()[\];,.:?+-/*=<>!&|]+/g) || [];
  const shingles = new Set();
  for (let i = 0; i <= tokens.length - k; i++) {
    shingles.add(tokens.slice(i, i + k).join(' '));
  }
  return shingles;
}

function jaccardSimilarity(setA, setB) {
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const x of setA) {
    if (setB.has(x)) inter++;
  }
  return inter / (setA.size + setB.size - inter);
}

export function runUbAudit() {
  const files = [];
  for (const cfg of SCAN_ROOTS) {
    collectFiles(cfg.dir, cfg.recursive, cfg.exts, files);
  }

  const functions = [];
  for (const filePath of files) {
    const sourceText = fs.readFileSync(filePath, 'utf8');
    const relPath = path.relative(ROOT, filePath).replace(/\\/g, '/');
    const scriptKind = filePath.endsWith('.tsx')
      ? ts.ScriptKind.TSX
      : filePath.endsWith('.ts')
      ? ts.ScriptKind.TS
      : ts.ScriptKind.JS;
    const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.Latest, true, scriptKind);

    const inspect = (node) => {
      const isFn =
        ts.isFunctionDeclaration(node) ||
        ts.isMethodDeclaration(node) ||
        (ts.isVariableDeclaration(node) &&
          node.initializer &&
          (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)));

      if (isFn) {
        const fnNode = ts.isVariableDeclaration(node) ? node.initializer : node;
        const name = node.name ? node.name.getText(sf) : '<anonymous>';
        const startLine = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        const endLine = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
        const loc = endLine - startLine + 1;
        if (loc >= 12) {
          const cc = computeCyclomaticComplexity(fnNode);
          const bodyText = fnNode.getText(sf);
          functions.push({
            file: relPath,
            name,
            line: startLine,
            loc,
            cc,
            shingles: loc >= 20 ? buildTokenShingles(bodyText) : new Set(),
          });
        }
      }
      ts.forEachChild(node, inspect);
    };
    inspect(sf);
  }

  const highComplexity = functions
    .filter((f) => f.cc >= 15 || f.loc >= 150)
    .sort((a, b) => b.cc - a.cc || b.loc - a.loc)
    .map(({ shingles, ...rest }) => rest);

  const dupPairs = [];
  const dryCandidates = functions.filter((f) => f.shingles.size >= 25);
  for (let i = 0; i < dryCandidates.length; i++) {
    for (let j = i + 1; j < dryCandidates.length; j++) {
      const a = dryCandidates[i];
      const b = dryCandidates[j];
      const sim = jaccardSimilarity(a.shingles, b.shingles);
      if (sim >= 0.8) {
        dupPairs.push({
          similarity: Number(sim.toFixed(2)),
          a: `${a.file}:${a.name} (L${a.line}, ${a.loc} LOC)`,
          b: `${b.file}:${b.name} (L${b.line}, ${b.loc} LOC)`,
        });
      }
    }
  }
  dupPairs.sort((x, y) => y.similarity - x.similarity);

  return {
    scannedFiles: files.length,
    analyzedFunctions: functions.length,
    highComplexityCount: highComplexity.length,
    duplicationPairsCount: dupPairs.length,
    topComplexity: highComplexity.slice(0, 15),
    duplications: dupPairs.slice(0, 15),
  };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('audit-ub.mjs')) {
  const report = runUbAudit();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`\n=== ub-mode Quality Audit (Crapper & DRYer) ===`);
    console.log(`Files scanned: ${report.scannedFiles} | Functions (>=12 LOC): ${report.analyzedFunctions}`);
    console.log(`High-complexity hotspots (CC >= 15 or LOC >= 150): ${report.highComplexityCount}`);
    for (const h of report.topComplexity) {
      console.log(`  - [CC=${h.cc}, LOC=${h.loc}] ${h.file}:${h.name} (L${h.line})`);
    }
    console.log(`DRYer duplicates (similarity >= 0.80): ${report.duplicationPairsCount}`);
    for (const d of report.duplications) {
      console.log(`  - [${d.similarity}] ${d.a} <-> ${d.b}`);
    }
  }
  if (process.argv.includes('--strict') && report.duplicationPairsCount > 0) {
    console.error(
      `\n[ub-mode GATE FAILED] Detected ${report.duplicationPairsCount} DRYer duplicate pair(s) >= 0.80.`
    );
    process.exitCode = 1;
  }
}
