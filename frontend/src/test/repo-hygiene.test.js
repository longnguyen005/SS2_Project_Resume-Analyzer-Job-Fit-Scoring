import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(process.cwd(), "..");

describe("Repository hygiene, CI pipeline, and English documentation", () => {
  it("removes the unused root-level package.json, legacy agent scaffolding, and duplicate component shims", () => {
    expect(fs.existsSync(path.join(repoRoot, "package.json"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, ".agent"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, ".ai-devkit.json"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, "docs", "ai"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, "docs", "week9-15-roadmap.md"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, "frontend", "src", "components", "TopNav.jsx"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, "frontend", "src", "components", "HistoryRow.jsx"))).toBe(false);
    expect(fs.existsSync(path.join(repoRoot, "frontend", ".dockerignore"))).toBe(true);
    expect(fs.existsSync(path.join(repoRoot, "backend", ".dockerignore"))).toBe(true);
  });

  it("defines a least-privilege dual-job GitHub Actions CI workflow with PostgreSQL 16 integration testing", () => {
    const ciPath = path.join(repoRoot, ".github", "workflows", "ci.yml");
    expect(fs.existsSync(ciPath)).toBe(true);
    const ci = fs.readFileSync(ciPath, "utf8");
    expect(ci).toContain("contents: read");
    expect(ci).toContain("postgres:16-alpine");
    expect(ci).toContain("alembic upgrade head");
    expect(ci).toContain("python -m unittest discover");
    expect(ci).toContain("npm test");
    expect(ci).toContain("npm run build");
  });

  it("provides docker-compose.inline.yml and up-to-date English README & API contract", () => {
    const inlineCompose = fs.readFileSync(
      path.join(repoRoot, "docker-compose.inline.yml"),
      "utf8",
    );
    expect(inlineCompose).toContain("PIPELINE_MODE");
    expect(inlineCompose).toContain("INLINE_AI_ALLOW_DETERMINISTIC_FALLBACK");

    const envExample = fs.readFileSync(path.join(repoRoot, ".env.example"), "utf8");
    expect(envExample).not.toContain("replace-with-your-provider-api-key");

    const readme = fs.readFileSync(path.join(repoRoot, "README.md"), "utf8");
    expect(readme).toContain("PIPELINE_MODE=inline");
    expect(readme).toContain("/result?demo=sample");
    expect(readme).toContain("/api/v1/auth/demo");
    expect(readme).toContain("/reanalyze");
    expect(readme).toContain("Keyword Gap Matrix");
    expect(readme).toContain("Version Comparison");
    expect(readme).toContain("SELECT ... FOR UPDATE");
    expect(readme).not.toMatch(/## 1\. Tong quan|## 2\. Muc tieu du an/);

    const apiContract = fs.readFileSync(path.join(repoRoot, "docs", "api-contract.md"), "utf8");
    expect(apiContract).toContain("POST `/auth/demo`");
    expect(apiContract).toContain("PATCH `/auth/me`");
    expect(apiContract).toContain("POST `/cv/{cv_id}/reanalyze`");
    expect(apiContract).toContain("DELETE `/cv/{cv_id}`");
    expect(apiContract).toContain("matched_keywords");
    expect(apiContract).toContain("PIPELINE_MODE=inline");
    expect(apiContract).not.toContain("stored_filename");
    expect(apiContract).not.toContain("storage_path");
    expect(apiContract).not.toContain("FROZEN as of Week 12");
  });
});
