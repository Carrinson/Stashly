import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../useAuth";
import LinksTab from "../components/LinksTab";
import BookmarksTab from "../components/BookmarksTab";
import PortfolioTab from "../components/PortfolioTab";
import Landing from "../components/Landing";

const TABS = [
  { id: "links", label: "My Links" },
  { id: "bookmarks", label: "Bookmarks" },
  { id: "portfolio", label: "My Page" },
];

function VerifyBanner() {
  const [state, setState] = useState("idle");

  async function resend() {
    setState("sending");
    await api("/api/auth/verify/request", { method: "POST" });
    setState("sent");
  }

  return (
    <div className="banner">
      <div className="banner-icon">!</div>
      <span style={{ flex: 1 }}>Verify your email to enable your public page.</span>
      {state === "sent" ? (
        <span className="mono" style={{ fontSize: 13 }}>Sent — check your inbox.</span>
      ) : (
        <button className="link-btn" onClick={resend} disabled={state === "sending"}>
          {state === "sending" ? "Sending…" : "Resend email"}
        </button>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user, loading, logout } = useAuth();
  const [tab, setTab] = useState("links");
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  function selectTab(id) {
    setTab(id);
    setMenuOpen(false);
  }

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  if (loading) return <main />;

  if (!user) {
    return (
      <main>
        <Landing />
      </main>
    );
  }

  const initial = (user.username || "?")[0].toUpperCase();

  return (
    <main>
      <header className="appbar">
        <Link to="/" className="brand">
          <span className="brand-mark">S</span>
          <span className="brand-name">Stashly</span>
        </Link>

        <button
          className="menu-toggle"
          aria-label="Menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span></span>
          <span></span>
          <span></span>
        </button>

        <nav className={`navbar ${menuOpen ? "open" : ""}`}>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`nav-item ${tab === t.id ? "active" : ""}`}
              onClick={() => selectTab(t.id)}
            >
              {t.label}
            </button>
          ))}
          <button className="nav-item nav-logout" onClick={handleLogout}>Log out</button>
        </nav>

        <div className="appbar-right">
          <span className="meta">@{user.username}</span>
          <span className="avatar">{initial}</span>
        </div>
      </header>

      {!user.email_verified && <VerifyBanner />}

      {tab === "links" && <LinksTab />}
      {tab === "bookmarks" && <BookmarksTab />}
      {tab === "portfolio" && <PortfolioTab />}
    </main>
  );
}
