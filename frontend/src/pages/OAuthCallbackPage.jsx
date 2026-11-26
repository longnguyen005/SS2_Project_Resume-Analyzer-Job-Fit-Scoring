import { useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function OAuthCallbackPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { login, refreshCurrentUser } = useAuth();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) {
      return;
    }
    handledRef.current = true;

    async function completeOAuth() {
      const rawHash = location.hash || window.location.hash || "";
      const hashParams = new URLSearchParams(rawHash.replace(/^#/, ""));
      const accessToken = hashParams.get("access_token") || searchParams.get("access_token");
      const error = hashParams.get("error") || searchParams.get("error");

      if (window.location.hash || window.location.search) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      if (error) {
        navigate("/login", {
          replace: true,
          state: {
            flash: {
              type: "error",
              title: "Social Login Failed",
              message: error,
            },
          },
        });
        return;
      }

      if (!accessToken) {
        navigate("/login", {
          replace: true,
          state: {
            flash: {
              type: "error",
              title: "Social Login Failed",
              message: "No access token was returned from the OAuth provider.",
            },
          },
        });
        return;
      }

      login(accessToken);
      await refreshCurrentUser();

      navigate("/", { replace: true });
    }

    completeOAuth();
  }, [location.hash, login, navigate, refreshCurrentUser, searchParams]);

  return (
    <div className="processing-page">
      <div className="processing-shell">
        <section className="processing-card">
          <span className="processing-badge">AI</span>
          <h1>Signing You In</h1>
          <p>Completing your social login and returning you to the app...</p>
        </section>
      </div>
    </div>
  );
}
