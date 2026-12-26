import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";

export const EXPECTED_REUSABLES = [
  "semantic-release.yml",
  "calver-release.yml",
  "electron-build.yml",
  "android-capacitor.yml",
  "android-native.yml",
  "docker-ghcr.yml",
  "npm-publish.yml",
];

const PERMISSION_LEVELS = { none: 0, read: 1, write: 2 };

function permissionCovers(callerPerms, requiredPerms) {
  if (!requiredPerms) return [];
  const missing = [];
  for (const [scope, reqLevel] of Object.entries(requiredPerms)) {
    const callerLevel = callerPerms?.[scope] ?? "none";
    if ((PERMISSION_LEVELS[callerLevel] ?? 0) < (PERMISSION_LEVELS[reqLevel] ?? 0)) {
      missing.push(`${scope}: ${reqLevel} (caller has ${callerLevel})`);
    }
  }
  return missing;
}

export function validateRepository(rootDir = process.cwd()) {
  const WORKFLOWS_DIR = path.join(rootDir, ".github", "workflows");
  const CALLERS_DIR = path.join(rootDir, "starters", "callers");
  const STANDALONE_DIR = path.join(rootDir, "starters", "standalone");

  const errors = [];
  const warnings = [];

  const fail = (file, msg) => errors.push(`[ERROR] ${file}: ${msg}`);

  function listYamlFiles(dir) {
    if (!fs.existsSync(dir)) {
      fail(path.relative(rootDir, dir), "Directory does not exist");
      return [];
    }
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"))
      .sort()
      .map((f) => path.join(dir, f));
  }

  function validateJsonFile(relPath) {
    const full = path.join(rootDir, relPath);
    if (!fs.existsSync(full)) {
      fail(relPath, "File is missing");
      return;
    }
    try {
      JSON.parse(fs.readFileSync(full, "utf8"));
    } catch (err) {
      fail(relPath, `Invalid JSON: ${err.message}`);
    }
  }

  function checkWorkflowSecurityAndStyle(relPath, doc) {
    if (!doc || typeof doc !== "object") {
      fail(relPath, "Parsed YAML is empty or not a mapping");
      return;
    }
    if (!doc.name) fail(relPath, "Missing top-level 'name'");
    if (!doc.on) fail(relPath, "Missing top-level 'on'");
    if (!doc.jobs || typeof doc.jobs !== "object") {
      fail(relPath, "Missing top-level 'jobs'");
      return;
    }
    if (!doc.permissions) {
      fail(relPath, "Missing explicit top-level 'permissions' block");
    }

    for (const [jobId, job] of Object.entries(doc.jobs)) {
      if (!job || typeof job !== "object") continue;

      if (Array.isArray(job.steps)) {
        for (const [idx, step] of job.steps.entries()) {
          if (!step || typeof step !== "object") continue;

          if (typeof step.uses === "string") {
            if (/@(main|master|latest)$/i.test(step.uses)) {
              fail(relPath, `Job '${jobId}' step #${idx + 1} uses unpinned action '${step.uses}'`);
            }
            if (/actions\/(checkout|setup-node|upload-artifact|download-artifact)@v[123]\b/.test(step.uses)) {
              fail(relPath, `Job '${jobId}' step #${idx + 1} uses outdated action '${step.uses}'`);
            }
            if (step.uses.startsWith("raven-actions/actionlint") && typeof step.with?.files === "string") {
              const badLines = step.with.files
                .split("\n")
                .map((l) => l.trim())
                .filter((l) => l.length > 0 && l.endsWith("/"));
              if (badLines.length > 0) {
                fail(
                  relPath,
                  `Job '${jobId}' passes directory paths to actionlint (${badLines.join(", ")}); use file globs (e.g. '*.yml')`
                );
              }
            }
          }

          if (typeof step.run === "string") {
            const unsafePattern =
              /\$\{\{\s*(inputs\.|github\.event\.(issue|pull_request|comment|head_commit|commits)|secrets\.)/;
            if (unsafePattern.test(step.run)) {
              fail(
                relPath,
                `Job '${jobId}' step '${step.name || `#${idx + 1}`}' interpolates expression directly in 'run:'; pass via 'env:' instead`
              );
            }
          }
        }
      }
    }
  }

  // 1. Validate JSON config files
  validateJsonFile("package.json");
  validateJsonFile(".releaserc.json");
  validateJsonFile("configs/.releaserc.json");

  // 2. Parse and validate all workflow files
  const reusableContracts = new Map();

  for (const filePath of listYamlFiles(WORKFLOWS_DIR)) {
    const relPath = path.relative(rootDir, filePath);
    const name = path.basename(filePath);
    let doc;
    try {
      doc = YAML.parse(fs.readFileSync(filePath, "utf8"));
    } catch (err) {
      fail(relPath, `YAML parse error: ${err.message}`);
      continue;
    }

    checkWorkflowSecurityAndStyle(relPath, doc);

    if (EXPECTED_REUSABLES.includes(name)) {
      const wc = doc?.on?.workflow_call;
      if (!wc) {
        fail(relPath, "Expected reusable workflow to define 'on.workflow_call'");
        continue;
      }

      const inputs = wc.inputs || {};
      for (const [inName, spec] of Object.entries(inputs)) {
        if (!spec?.description) fail(relPath, `Input '${inName}' is missing 'description'`);
        if (!spec?.type) fail(relPath, `Input '${inName}' is missing 'type'`);
      }

      const secrets = wc.secrets || {};
      for (const [secName, spec] of Object.entries(secrets)) {
        if (!spec?.description) fail(relPath, `Secret '${secName}' is missing 'description'`);
      }

      reusableContracts.set(name, {
        inputs,
        secrets,
        outputs: wc.outputs || {},
        permissions: doc.permissions || {},
      });
    }
  }

  for (const expected of EXPECTED_REUSABLES) {
    if (!reusableContracts.has(expected)) {
      fail(`.github/workflows/${expected}`, "Expected reusable workflow is missing");
    }
  }

  // 3. Validate callers against reusable workflow contracts
  const callerFiles = listYamlFiles(CALLERS_DIR);
  const calledReusables = new Set();

  for (const filePath of callerFiles) {
    const relPath = path.relative(rootDir, filePath);
    const rawText = fs.readFileSync(filePath, "utf8");
    let doc;
    try {
      doc = YAML.parse(rawText);
    } catch (err) {
      fail(relPath, `YAML parse error: ${err.message}`);
      continue;
    }

    checkWorkflowSecurityAndStyle(relPath, doc);

    const jobTargets = new Map();

    for (const [jobId, job] of Object.entries(doc.jobs || {})) {
      if (typeof job?.uses !== "string") continue;
      const match = job.uses.match(
        /^ApenasGabs\/pipeline-templates\/\.github\/workflows\/([^@]+)@(.+)$/
      );
      if (!match) {
        fail(relPath, `Job '${jobId}' uses unexpected reference '${job.uses}'`);
        continue;
      }

      const [, targetFile, ref] = match;
      if (ref === "main" || ref === "master") {
        fail(relPath, `Job '${jobId}' pins to mutable branch '@${ref}'; use a version tag (e.g. '@v1')`);
      }

      const contract = reusableContracts.get(targetFile);
      if (!contract) {
        fail(relPath, `Job '${jobId}' references unknown reusable workflow '${targetFile}'`);
        continue;
      }

      calledReusables.add(targetFile);
      jobTargets.set(jobId, { targetFile, contract });

      for (const key of Object.keys(job.with || {})) {
        if (!(key in contract.inputs)) {
          fail(relPath, `Job '${jobId}' passes unknown input '${key}' to '${targetFile}'`);
        }
      }

      for (const [inName, spec] of Object.entries(contract.inputs)) {
        if (spec.required && !(inName in (job.with || {}))) {
          fail(relPath, `Job '${jobId}' is missing required input '${inName}' for '${targetFile}'`);
        }
      }

      if (job.secrets !== "inherit") {
        const passedSecrets = job.secrets || {};
        for (const [secName, spec] of Object.entries(contract.secrets)) {
          if (spec.required && !(secName in passedSecrets)) {
            fail(relPath, `Job '${jobId}' is missing required secret '${secName}' for '${targetFile}'`);
          }
        }
        for (const secName of Object.keys(passedSecrets)) {
          if (!(secName in contract.secrets)) {
            fail(relPath, `Job '${jobId}' passes unknown secret '${secName}' to '${targetFile}'`);
          }
        }
      }

      const effectivePerms = { ...(doc.permissions || {}), ...(job.permissions || {}) };
      const missingPerms = permissionCovers(effectivePerms, contract.permissions);
      if (missingPerms.length > 0) {
        fail(
          relPath,
          `Job '${jobId}' lacks permissions required by '${targetFile}': ${missingPerms.join(", ")}`
        );
      }
    }

    // Cross-check needs.<job>.outputs.<output> references against target reusable outputs
    for (const m of rawText.matchAll(/needs\.([a-zA-Z0-9_-]+)\.outputs\.([a-zA-Z0-9_-]+)/g)) {
      const [, refJob, refOut] = m;
      const targetInfo = jobTargets.get(refJob);
      if (targetInfo && !(refOut in targetInfo.contract.outputs)) {
        fail(
          relPath,
          `References unknown output 'needs.${refJob}.outputs.${refOut}' not declared in '${targetInfo.targetFile}'`
        );
      }
    }
  }

  for (const expected of EXPECTED_REUSABLES) {
    if (!calledReusables.has(expected)) {
      fail("starters/callers", `No caller starter references '${expected}'`);
    }
  }

  // 4. Validate standalone starters
  const standaloneFiles = listYamlFiles(STANDALONE_DIR);
  for (const filePath of standaloneFiles) {
    const relPath = path.relative(rootDir, filePath);
    let doc;
    try {
      doc = YAML.parse(fs.readFileSync(filePath, "utf8"));
    } catch (err) {
      fail(relPath, `YAML parse error: ${err.message}`);
      continue;
    }
    checkWorkflowSecurityAndStyle(relPath, doc);
  }

  for (const expected of EXPECTED_REUSABLES) {
    const standalonePath = path.join(STANDALONE_DIR, expected);
    if (!fs.existsSync(standalonePath)) {
      fail(`starters/standalone/${expected}`, "Expected standalone starter is missing");
    }
  }

  // 5. Verify README documents all 7 reusable workflows equally
  const readmePath = path.join(rootDir, "README.md");
  if (!fs.existsSync(readmePath)) {
    fail("README.md", "README.md is missing");
  } else {
    const readme = fs.readFileSync(readmePath, "utf8");
    for (const expected of EXPECTED_REUSABLES) {
      if (!readme.includes(expected)) {
        fail("README.md", `README.md does not document '${expected}'`);
      }
    }
    if (/\bb[oô]nus\b/i.test(readme)) {
      fail("README.md", "README.md should document all pipelines equally without 'bônus' labels");
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      reusables: reusableContracts.size,
      callers: callerFiles.length,
      standalones: standaloneFiles.length,
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const result = validateRepository(process.cwd());
  if (result.warnings.length > 0) {
    process.stdout.write(`${result.warnings.join("\n")}\n`);
  }
  if (!result.ok) {
    process.stderr.write(`\nValidation FAILED with ${result.errors.length} error(s):\n${result.errors.join("\n")}\n`);
    process.exit(1);
  }
  process.stdout.write(
    `Validation PASSED: ${result.stats.reusables} reusable workflows, ${result.stats.callers} callers, ${result.stats.standalones} standalones, JSON configs and README verified.\n`
  );
}
