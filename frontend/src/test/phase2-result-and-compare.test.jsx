import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import HistoryPage from "../pages/HistoryPage";
import ProfilePage from "../pages/ProfilePage";
import ResultPageConnected from "../pages/ResultPageConnected";
import { AuthProvider } from "../context/AuthContext";
import { saveToken } from "../lib/auth";
import { activateBrowserDemo } from "../lib/demoStore";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Phase 2 Result Report, History 2-Version Comparison & Profile Polish", () => {
  it("renders Keyword Gap Matrix, ATS Inspector, Re-analyze bar, and Print/PDF support on ResultPageConnected", async () => {
    const demo = activateBrowserDemo();
    saveToken(demo.access_token);
    const printSpy = vi.fn();
    vi.stubGlobal("print", printSpy);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/result?cvId=demo-cv-fullstack-v1"]}>
          <Routes>
            <Route path="/result" element={<ResultPageConnected />} />
            <Route path="/processing" element={<div>Reanalyzing CV Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByRole("heading", { name: /Resume Analysis Report/i })).toBeInTheDocument();
    expect(screen.getByText(/Keyword Gap Matrix/i)).toBeInTheDocument();
    expect(screen.getByText("TypeScript")).toBeInTheDocument();
    expect(screen.getByText("Docker")).toBeInTheDocument();

    // ATS Inspector body stays mounted in DOM (collapsed on screen, expanded on print)
    expect(document.querySelector(".ats-inspector-body.is-collapsed")).not.toBeNull();

    // Toggle ATS Inspector
    fireEvent.click(screen.getByRole("button", { name: /What the ATS Sees/i }));
    expect(document.querySelector(".ats-inspector-body.is-collapsed")).toBeNull();
    expect(await screen.findByText(/Contact Information/i)).toBeInTheDocument();
    expect(screen.getByText(/Standard Section Headings/i)).toBeInTheDocument();
    expect(screen.getByText(/BrightPath Digital/i)).toBeInTheDocument();

    // Export PDF calls window.print()
    fireEvent.click(screen.getByRole("button", { name: /Export PDF/i }));
    expect(printSpy).toHaveBeenCalledTimes(1);

    // Re-score against Backend JD
    const jdSelect = screen.getByLabelText(/Target JD for re-scoring/i);
    fireEvent.change(jdSelect, { target: { value: "demo-jd-backend" } });
    fireEvent.click(screen.getByRole("button", { name: /Re-score Resume/i }));
    expect(await screen.findByText("Reanalyzing CV Screen")).toBeInTheDocument();

    // Verify @media print color preservation and unclipped raw preview in styles.css
    const css = fs.readFileSync(path.resolve(process.cwd(), "src", "styles.css"), "utf8");
    expect(css).toContain("@media print");
    expect(css).toContain("print-color-adjust: exact");
    expect(css).toContain("max-height: none !important");
  });

  it("compares CV v1 (71) vs CV v2 (89) with +18 delta, handles null jd_match_rate as N/A, and supports search & delete on HistoryPage", async () => {
    const demo = activateBrowserDemo();
    saveToken(demo.access_token);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/history"]}>
          <HistoryPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    expect((await screen.findAllByText("Alex_Rivera_Fullstack_CV_v2.pdf")).length).toBeGreaterThan(0);
    expect(screen.getByText("Alex_Rivera_Fullstack_CV_v1.pdf")).toBeInTheDocument();

    // Compare Latest 2 Versions (v1 71 -> v2 89 = +18)
    fireEvent.click(screen.getByRole("button", { name: /Compare Latest 2 Versions/i }));
    expect(await screen.findByText("+18 pts")).toBeInTheDocument();
    expect(screen.getByText(/Keywords Gained/i)).toBeInTheDocument();
    expect(screen.getByText("TypeScript")).toBeInTheDocument();

    // Close comparison panel, then verify search filter narrows visible rows
    fireEvent.click(screen.getByRole("button", { name: /Clear Comparison/i }));

    const searchInput = screen.getByPlaceholderText(/Search by filename or job title/i);
    fireEvent.change(searchInput, { target: { value: "Backend_Platform" } });
    expect(screen.getByText("Alex_Rivera_Backend_Platform_CV.pdf")).toBeInTheDocument();
    expect(screen.queryByText("Alex_Rivera_Fullstack_CV_v1.pdf")).not.toBeInTheDocument();

    // Delete filtered CV
    fireEvent.click(screen.getByRole("button", { name: /Delete Alex_Rivera_Backend_Platform_CV\.pdf/i }));
    await waitFor(() => {
      expect(screen.queryByText("Alex_Rivera_Backend_Platform_CV.pdf")).not.toBeInTheDocument();
    });
  });

  it("renders N/A safely when comparing a CV whose jd_match_rate is null (Review Focus #5)", async () => {
    saveToken("real-jwt-token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        const pathUrl = String(url);
        if (pathUrl.endsWith("/auth/me")) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                success: true,
                data: { id: "u-1", email: "dev@example.com", full_name: "Dev", is_active: true, created_at: "2026-11-20T00:00:00Z" },
              }),
          };
        }
        if (pathUrl.endsWith("/cv")) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                success: true,
                data: [
                  {
                    id: "cv-2",
                    job_description_id: null,
                    job_description_title: null,
                    filename: "Resume_No_JD.pdf",
                    file_type: "pdf",
                    file_size_bytes: 4096,
                    status: "completed",
                    created_at: "2026-11-26T10:00:00Z",
                    updated_at: "2026-11-26T10:00:00Z",
                    analysis_summary: { overall_score: 82, grade: "Very Good", jd_match_rate: null },
                  },
                  {
                    id: "cv-1",
                    job_description_id: "jd-1",
                    job_description_title: "Backend Engineer",
                    filename: "Resume_With_JD.pdf",
                    file_type: "pdf",
                    file_size_bytes: 4096,
                    status: "completed",
                    created_at: "2026-11-25T10:00:00Z",
                    updated_at: "2026-11-25T10:00:00Z",
                    analysis_summary: { overall_score: 76, grade: "Good", jd_match_rate: 75 },
                  },
                ],
              }),
          };
        }
        if (pathUrl.endsWith("/cv/cv-2/result")) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                success: true,
                data: {
                  cv_id: "cv-2",
                  filename: "Resume_No_JD.pdf",
                  analyzed_at: "2026-11-26T10:00:00Z",
                  overall_score: 82,
                  grade: "Very Good",
                  summary: "General evaluation.",
                  jd_match_rate: null,
                  matched_keywords: ["Python", "FastAPI"],
                  missing_keywords: [],
                  breakdown: [{ title: "Skills", score: 84, status: "Good", tone: "navy" }],
                  skill_chart: [],
                  content_quality: [],
                  strengths: [],
                  improvements: [],
                  suggestions: [],
                },
              }),
          };
        }
        if (pathUrl.endsWith("/cv/cv-1/result")) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                success: true,
                data: {
                  cv_id: "cv-1",
                  filename: "Resume_With_JD.pdf",
                  analyzed_at: "2026-11-25T10:00:00Z",
                  overall_score: 76,
                  grade: "Good",
                  summary: "Targeted evaluation.",
                  jd_match_rate: 75,
                  matched_keywords: ["Python"],
                  missing_keywords: ["FastAPI"],
                  breakdown: [{ title: "Skills", score: 75, status: "Good", tone: "navy" }],
                  skill_chart: [],
                  content_quality: [],
                  strengths: [],
                  improvements: [],
                  suggestions: [],
                },
              }),
          };
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, data: {} }) };
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/history"]}>
          <HistoryPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Compare Latest 2 Versions/i }));
    expect(await screen.findByText("+6 pts")).toBeInTheDocument();
    expect(screen.getAllByText(/N\/A/i).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toContain("NaN");
  });

  it("edits Full Name via PATCH /auth/me, formats dates in en-US, and signs out on ProfilePage", async () => {
    const demo = activateBrowserDemo();
    saveToken(demo.access_token);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/profile"]}>
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/" element={<div>Signed Out Landing</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    const nameInput = await screen.findByLabelText(/Full Name/i);
    fireEvent.change(nameInput, { target: { value: "Nguyen Thanh Long" } });
    fireEvent.click(screen.getByRole("button", { name: /Save Profile/i }));

    expect(await screen.findByText(/Profile updated successfully/i)).toBeInTheDocument();
    expect(screen.getByText(/Nov/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Sign Out/i }));
    expect(await screen.findByText("Signed Out Landing")).toBeInTheDocument();
  });
});
