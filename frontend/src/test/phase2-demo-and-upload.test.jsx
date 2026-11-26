import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import DashboardPage from "../pages/DashboardPage";
import HomePage from "../pages/HomePage";
import JobDescriptionsPage from "../pages/JobDescriptionsPage";
import LoginPage from "../pages/LoginPage";
import UploadPage from "../pages/UploadPage";
import { AuthProvider } from "../context/AuthContext";
import { clearToken, getToken, saveToken } from "../lib/auth";
import { DEMO_TOKEN, handleDemoApiRequest, isBrowserDemoActive } from "../lib/demoStore";

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState({}, "", "/");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Phase 2 Hybrid Instant Demo, Inline JD Upload & JD Templates", () => {
  it("falls back to browser demoStore when backend /auth/demo is unreachable and isolates real auth tokens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/"]}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Try Instant Demo/i }));

    expect(await screen.findByRole("heading", { name: /Dashboard/i })).toBeInTheDocument();
    expect((await screen.findAllByText(/Alex_Rivera_Fullstack_CV_v2\.pdf/i)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Alex_Rivera_Fullstack_CV_v1\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Alex_Rivera_Backend_Platform_CV\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Demo Sandbox/i)).toBeInTheDocument();
    expect(getToken()).toBe(DEMO_TOKEN);
    expect(localStorage.getItem("resume-analyzer-token")).toBeNull();
    expect(isBrowserDemoActive()).toBe(true);

    // Deleting a JD in demoStore also nulls out job_description_id on stored results
    await handleDemoApiRequest("/jd/demo-jd-fullstack", { method: "DELETE" });
    const resultAfterJdDelete = await handleDemoApiRequest("/cv/demo-cv-fullstack-v2/result", { method: "GET" });
    expect(resultAfterJdDelete.job_description_id).toBeNull();
    expect(resultAfterJdDelete.job_description_title).toBeNull();

    // Review Focus #4: saving a real JWT immediately clears sandbox state
    saveToken("real-backend-jwt");
    expect(isBrowserDemoActive()).toBe(false);
    expect(getToken()).toBe("real-backend-jwt");

    clearToken();
    expect(getToken()).toBeNull();
  });

  it("supports Try Instant Demo directly from LoginPage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Backend offline");
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/login"]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/" element={<HomePage />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Try Instant Demo/i }));
    expect(await screen.findByRole("heading", { name: /Dashboard/i })).toBeInTheDocument();
    expect((await screen.findAllByText(/Alex_Rivera_Fullstack_CV_v2\.pdf/i)).length).toBeGreaterThan(0);
  });

  it("creates an inline Job Description on UploadPage and links its id to /cv/upload", async () => {
    saveToken("real-jwt-token");
    const calls = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, init = {}) => {
        calls.push({ url: String(url), method: init.method || "GET", body: init.body });
        if (String(url).endsWith("/auth/me")) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                success: true,
                data: { id: "u-1", email: "dev@example.com", full_name: "Dev User", is_active: true },
              }),
          };
        }
        if (String(url).endsWith("/jd") && (!init.method || init.method === "GET")) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ success: true, data: [] }),
          };
        }
        if (String(url).endsWith("/jd") && init.method === "POST") {
          const parsed = JSON.parse(init.body);
          return {
            ok: true,
            status: 201,
            text: async () =>
              JSON.stringify({
                success: true,
                data: { id: "jd-inline-99", title: parsed.title, description_text: parsed.description_text },
              }),
          };
        }
        if (String(url).endsWith("/cv/upload") && init.method === "POST") {
          return {
            ok: true,
            status: 201,
            text: async () =>
              JSON.stringify({
                success: true,
                data: { id: "cv-new-1", filename: "candidate.pdf", status: "pending" },
              }),
          };
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, data: {} }) };
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/upload"]}>
          <Routes>
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/processing" element={<div>Processing Screen</div>} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    fireEvent.click(await screen.findByRole("button", { name: /Paste New JD Inline/i }));
    fireEvent.change(screen.getByPlaceholderText(/e\.g\. Senior Fullstack Engineer/i), {
      target: { value: "Cloud Platform Engineer" },
    });
    fireEvent.change(screen.getByPlaceholderText(/Paste target role responsibilities/i), {
      target: { value: "Python, FastAPI, Docker, AWS, Terraform, and PostgreSQL." },
    });

    const dropzone = screen.getByText(/Drag and drop your resume here/i).closest(".dropzone");
    const pdfFile = new File(["%PDF-1.4 resume"], "candidate.pdf", { type: "application/pdf" });
    fireEvent.drop(dropzone, { dataTransfer: { files: [pdfFile] } });

    fireEvent.click(screen.getByRole("button", { name: /Start Analysis/i }));

    expect(await screen.findByText("Processing Screen")).toBeInTheDocument();
    const uploadCall = calls.find((item) => item.url.endsWith("/cv/upload"));
    expect(uploadCall).toBeDefined();
    expect(uploadCall.body.get("job_description_id")).toBe("jd-inline-99");
  });

  it("populates Title and Description from 1-click Role Templates on JobDescriptionsPage", async () => {
    saveToken("real-jwt-token");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url, init = {}) => {
        if (String(url).endsWith("/auth/me")) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              JSON.stringify({
                success: true,
                data: { id: "u-1", email: "dev@example.com", full_name: "Dev User", is_active: true },
              }),
          };
        }
        if (String(url).endsWith("/jd") && (!init.method || init.method === "GET")) {
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ success: true, data: [] }),
          };
        }
        if (String(url).endsWith("/jd") && init.method === "POST") {
          const parsed = JSON.parse(init.body);
          return {
            ok: true,
            status: 201,
            text: async () =>
              JSON.stringify({
                success: true,
                data: { id: "jd-tpl-1", title: parsed.title, description_text: parsed.description_text },
              }),
          };
        }
        return { ok: true, status: 200, text: async () => JSON.stringify({ success: true, data: {} }) };
      }),
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/job-descriptions"]}>
          <JobDescriptionsPage />
        </MemoryRouter>
      </AuthProvider>,
    );

    const templateBtn = await screen.findByRole("button", { name: /Senior Fullstack Engineer/i });
    fireEvent.click(templateBtn);

    const titleInput = screen.getByPlaceholderText(/Backend Engineer/i);
    expect(titleInput.value).toMatch(/Senior Fullstack Engineer/i);

    fireEvent.click(screen.getByRole("button", { name: /Save Job Description/i }));
    await waitFor(() => {
      expect(screen.getByText(/Job description saved/i)).toBeInTheDocument();
    });
  });
});
