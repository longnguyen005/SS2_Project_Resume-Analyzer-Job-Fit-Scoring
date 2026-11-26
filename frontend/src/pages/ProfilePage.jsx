import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import TopNav from "../components/TopNav/TopNav";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/api";
import { formatCvDateTime } from "../lib/cvReadModels";

export default function ProfilePage() {
  const navigate = useNavigate();
  const { logout, refreshCurrentUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [fullName, setFullName] = useState("");
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState("");
  const [feedbackType, setFeedbackType] = useState("success");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    setIsLoading(true);
    setMessage("");

    try {
      const data = await apiRequest("/auth/me");
      setProfile(data);
      setFullName(data?.full_name || "");
    } catch (error) {
      if (error.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }

      setMessage(error.message || "Could not load your profile.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSaveProfile(event) {
    event.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      setFeedbackType("error");
      setFeedback("Full name must be at least 2 characters.");
      return;
    }

    setIsSaving(true);
    setFeedback("");
    try {
      const updated = await apiRequest("/auth/me", {
        method: "PATCH",
        body: JSON.stringify({ full_name: fullName.trim() }),
      });
      setProfile(updated);
      setFullName(updated.full_name);
      await refreshCurrentUser();
      setFeedbackType("success");
      setFeedback("Profile updated successfully.");
    } catch (error) {
      if (error.status === 401) {
        logout();
        navigate("/login", { replace: true });
        return;
      }
      setFeedbackType("error");
      setFeedback(error.message || "Unable to update profile.");
    } finally {
      setIsSaving(false);
    }
  }

  function handleLogout() {
    logout();
    navigate("/", { replace: true });
  }

  return (
    <div className="site-page">
      <TopNav
        actions={[
          { label: "Dashboard", to: "/dashboard", variant: "ghost" },
          { label: "History", to: "/history", variant: "secondary" },
        ]}
        compact
      />
      <main className="section-spacer">
        <div className="shell narrow-shell">
          <div className="page-intro center">
            <h1>Your Profile</h1>
            <p>Manage your account details and active workspace session.</p>
          </div>

          <section className="profile-card">
            {isLoading ? <p className="page-feedback">Loading your profile...</p> : null}
            {!isLoading && message ? (
              <div className="empty-state">
                <strong>{message}</strong>
                <button type="button" className="nav-button secondary" onClick={loadProfile}>
                  Retry
                </button>
              </div>
            ) : null}
            {!isLoading && profile ? (
              <form className="jd-form-stack" onSubmit={handleSaveProfile}>
                <label className="auth-field">
                  <span>Full Name</span>
                  <input
                    value={fullName}
                    onChange={(event) => setFullName(event.target.value)}
                    placeholder="Enter your full name"
                  />
                </label>

                <div className="profile-grid">
                  <div className="profile-item">
                    <small>Email</small>
                    <strong>{profile.email}</strong>
                  </div>
                  <div className="profile-item">
                    <small>User ID</small>
                    <strong>{profile.id}</strong>
                  </div>
                  <div className="profile-item">
                    <small>Status</small>
                    <strong>{profile.is_active ? "Active" : "Inactive"}</strong>
                  </div>
                  <div className="profile-item">
                    <small>Created At</small>
                    <strong>{formatCvDateTime(profile.created_at)}</strong>
                  </div>
                </div>

                {feedback ? <p className={`page-feedback ${feedbackType}`}>{feedback}</p> : null}

                <div className="jd-form-actions">
                  <button type="submit" className="nav-button primary" disabled={isSaving}>
                    {isSaving ? "Saving..." : "Save Profile"}
                  </button>
                  <button type="button" className="nav-button secondary" onClick={handleLogout}>
                    Sign Out
                  </button>
                </div>
              </form>
            ) : null}
          </section>
        </div>
      </main>
    </div>
  );
}
