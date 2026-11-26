import "./TopNav.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import BrandLogo from "../BrandLogo/BrandLogo";
import { useAuth } from "../../context/AuthContext";
import { dismissDemoBanner, isDemoBannerDismissed } from "../../lib/demoStore";

export default function TopNav({ actions = [], compact = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [bannerHidden, setBannerHidden] = useState(() => isDemoBannerDismissed());
  const { currentUser, isAuthenticated, isBrowserDemo, logout } = useAuth();

  const isEphemeralBackendDemo = Boolean(currentUser?.email?.endsWith("@demo.resumeai.app")) && !isBrowserDemo;
  const showDemoBanner = isAuthenticated && (isBrowserDemo || isEphemeralBackendDemo) && !bannerHidden;

  const initial = useMemo(() => {
    const source = currentUser?.full_name?.trim() || currentUser?.email || "";
    return source ? source.charAt(0).toUpperCase() : "?";
  }, [currentUser]);

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function handlePointerDown(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, []);

  function handleLogout() {
    logout();
    setIsMenuOpen(false);
    navigate("/", { replace: true });
  }

  function handleDismissBanner() {
    dismissDemoBanner();
    setBannerHidden(true);
  }

  return (
    <header className={`top-nav print-hide${compact ? " compact" : ""}`}>
      {showDemoBanner ? (
        <div className="demo-sandbox-banner" role="status">
          <div className="shell demo-sandbox-banner-inner">
            <span>
              <strong>{isBrowserDemo ? "Demo Sandbox" : "Live Demo Workspace"}</strong>
              {" — "}
              {isBrowserDemo
                ? "Exploring interactive browser workspace pre-loaded with 3 sample CVs & 2 target JDs."
                : "Exploring an isolated demo account pre-loaded with sample CVs & JDs (auto-cleans after 24h)."}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <button
                type="button"
                className="demo-banner-dismiss"
                onClick={handleLogout}
              >
                Exit Demo
              </button>
              <button
                type="button"
                className="demo-banner-dismiss"
                onClick={handleDismissBanner}
                aria-label="Dismiss demo notice"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="shell top-nav-inner">
        <BrandLogo />
        <nav className="top-nav-actions">
          {actions.map((action) =>
            action.to ? (
              <Link
                key={`${action.label}-${action.to}`}
                to={action.to}
                className={`nav-button${action.variant ? ` ${action.variant}` : ""}`}
              >
                {action.label}
              </Link>
            ) : (
              <button
                key={action.label}
                type={action.type || "button"}
                className={`nav-button${action.variant ? ` ${action.variant}` : ""}`}
                onClick={action.onClick}
              >
                {action.label}
              </button>
            ),
          )}
          {isAuthenticated ? (
            <div className="user-menu" ref={menuRef}>
              <button
                type="button"
                className="avatar-button"
                onClick={() => setIsMenuOpen((current) => !current)}
                aria-haspopup="menu"
                aria-expanded={isMenuOpen}
                aria-label="Open account menu"
              >
                <span className="avatar-circle">{initial}</span>
              </button>

              {isMenuOpen ? (
                <div className="user-dropdown" role="menu">
                  <div className="user-dropdown-header">
                    <span className="avatar-circle large">{initial}</span>
                    <div>
                      <strong>{currentUser?.full_name || "Signed-in user"}</strong>
                      <small>{currentUser?.email || "Loading account..."}</small>
                    </div>
                  </div>
                  <Link className="user-dropdown-item" to="/profile" role="menuitem">
                    Profile / Settings
                  </Link>
                  <button type="button" className="user-dropdown-item danger" onClick={handleLogout} role="menuitem">
                    Log out
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
