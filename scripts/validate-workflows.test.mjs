import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateRepository } from "./validate-workflows.mjs";

function cloneRepoToTemp() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pipeline-templates-test-"));
  const entries = [
    ".github",
    "starters",
    "configs",
    ".releaserc.json",
    "package.json",
    "README.md",
  ];
  for (const entry of entries) {
    fs.cpSync(path.join(process.cwd(), entry), path.join(tmpDir, entry), { recursive: true });
  }
  return tmpDir;
}

test("current repository passes all contract, security and documentation checks", () => {
  const result = validateRepository(process.cwd());
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(result.stats.reusables, 7);
  assert.equal(result.stats.standalones, 7);
});

test("semantic-release and calver-release expose compatible chaining outputs", () => {
  const sr = fs.readFileSync(path.join(process.cwd(), ".github", "workflows", "semantic-release.yml"), "utf8");
  const cv = fs.readFileSync(path.join(process.cwd(), ".github", "workflows", "calver-release.yml"), "utf8");
  for (const out of ["published:", "version:", "tag:"]) {
    assert.ok(sr.includes(out), `semantic-release.yml missing output ${out}`);
    assert.ok(cv.includes(out), `calver-release.yml missing output ${out}`);
  }
});

test("rejects caller passing unknown input to reusable workflow", () => {
  const tmpDir = cloneRepoToTemp();
  try {
    const callerPath = path.join(tmpDir, "starters", "callers", "semantic-release.yml");
    const updated = fs
      .readFileSync(callerPath, "utf8")
      .replace('node-version: "24"', 'node-version: "24"\n      nonexistent-input: "oops"');
    fs.writeFileSync(callerPath, updated);

    const result = validateRepository(tmpDir);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => e.includes("unknown input 'nonexistent-input'")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("rejects direct expression interpolation in run block", () => {
  const tmpDir = cloneRepoToTemp();
  try {
    const wfPath = path.join(tmpDir, ".github", "workflows", "npm-publish.yml");
    const updated = fs
      .readFileSync(wfPath, "utf8")
      .replace('run: bash -eo pipefail -c "$INSTALL_CMD"', "run: echo ${{ inputs.node-version }}");
    fs.writeFileSync(wfPath, updated);

    const result = validateRepository(tmpDir);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => e.includes("interpolates expression directly in 'run:'")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("rejects caller with insufficient permissions for reusable workflow", () => {
  const tmpDir = cloneRepoToTemp();
  try {
    const callerPath = path.join(tmpDir, "starters", "callers", "docker-ghcr.yml");
    const updated = fs.readFileSync(callerPath, "utf8").replace("packages: write", "packages: read");
    fs.writeFileSync(callerPath, updated);

    const result = validateRepository(tmpDir);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => e.includes("lacks permissions required by 'docker-ghcr.yml'")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("rejects actionlint configured with directory paths instead of file globs", () => {
  const tmpDir = cloneRepoToTemp();
  try {
    const ciPath = path.join(tmpDir, ".github", "workflows", "ci.yml");
    const updated = fs
      .readFileSync(ciPath, "utf8")
      .replace(".github/workflows/*.yml", ".github/workflows/");
    fs.writeFileSync(ciPath, updated);

    const result = validateRepository(tmpDir);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((e) => e.includes("passes directory paths to actionlint")));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
