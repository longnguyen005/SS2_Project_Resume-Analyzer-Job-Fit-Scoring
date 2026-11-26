import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import HomePage from "../pages/HomePage";
import ResultPageConnected from "../pages/ResultPageConnected";
import UploadPage from "../pages/UploadPage";
import OAuthCallbackPage from "../pages/OAuthCallbackPage";
import { AuthProvider } from "../context/AuthContext";
import { buildContentQualityGradient } from "../lib/cvReadModels";

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState({}, "", "/");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Resume Analyzer UX & Security Upgrades", () => {
  it("navigates from HomePage 'See Example Report' to /result?demo=sample and switches interactive role presets without backend errors", async () => {
    const fetchMock = vi.fn(() => {
      throw new Error("Sample report must not call backend /cv/null/result");
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/result" element={<ResultPageConnected />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("link", { name: /See Example Report/i }));

    expect(
      await screen.findByRole("heading", { name: /Resume Analysis Report/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("88")).toBeInTheDocument();

    const pie = document.querySelector(".pie-circle");
    expect(pie).not.toBeNull();
    expect(pie.getAttribute("style")).toContain("conic-gradient");

    // Switch preset to Junior Frontend (68/100)
    fireEvent.click(
      screen.getByRole("button", { name: /Junior Frontend/i }),
    );
    expect(document.querySelector(".hero-score")).toHaveTextContent("68/100");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("guards /result when cvId is missing without requesting /cv/null/result", async () => {
    const fetchMock = vi.fn(() => {
      throw new Error("Should not call API when cvId is missing");
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/result"]}>
          <Routes>
            <Route path="/result" element={<ResultPageConnected />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    expect(
      await screen.findByText(/No CV result was selected/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /View Sample Report/i }),
    ).toHaveAttribute("href", "/result?demo=sample");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("computes dynamic conic-gradient angles from content_quality percentages", () => {
    const gradient = buildContentQualityGradient([
      { label: "Strong", value: "50%", tone: "green" },
      { label: "Good", value: "30%", tone: "blue" },
      { label: "Needs Work", value: "20%", tone: "orange" },
    ]);
    expect(gradient).toContain("180deg");
    expect(gradient).toContain("288deg");
  });

  it("supports drag-and-drop PDF/DOCX selection and rejects unsupported file types on UploadPage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ success: true, data: [] }),
      })),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/upload"]}>
          <UploadPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const dropzone = screen
      .getByText(/Drag and drop your resume here/i)
      .closest(".dropzone");
    expect(dropzone).not.toBeNull();

    const badFile = new File(["plain text"], "notes.txt", {
      type: "text/plain",
    });
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [badFile] },
    });
    expect(
      await screen.findByText(/Only PDF and DOCX files are supported/i),
    ).toBeInTheDocument();

    const validPdf = new File(["%PDF-1.4 resume"], "senior_fullstack_cv.pdf", {
      type: "application/pdf",
    });
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [validPdf] },
    });
    expect(
      await screen.findByText(/Selected file: senior_fullstack_cv\.pdf/i),
    ).toBeInTheDocument();
  });

  it("reads OAuth access_token from URL hash fragment and scrubs browser history", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            success: true,
            data: { id: "u1", email: "dev@example.com", full_name: "Dev" },
          }),
      })),
    );
    window.history.replaceState(
      {},
      "",
      "/oauth/callback#access_token=fragment-jwt-token&provider=google",
    );

    render(
      <StrictMode>
        <AuthProvider>
          <MemoryRouter initialEntries={["/oauth/callback"]}>
            <Routes>
              <Route path="/oauth/callback" element={<OAuthCallbackPage />} />
              <Route path="/" element={<div>Authenticated Home</div>} />
              <Route path="/login" element={<div>Login Fallback</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </StrictMode>,
    );

    expect(await screen.findByText("Authenticated Home")).toBeInTheDocument();
    expect(window.location.hash).toBe("");
  });
});
