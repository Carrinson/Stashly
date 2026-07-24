import { useState } from "react";
import { Link } from "react-router-dom";
import { api, detailToText } from "../api";
import { useAuth } from "../useAuth";
import LinksTab from "../components/LinksTab";
import BookmarksTab from "../components/BookmarksTab";
import PortfolioTab from "../components/PortfolioTab";

const TABS = [
  { id: "links", label: "My Links" },
  { id: "bookmarks", label: "Bookmarks" },
  { id: "portfolio", label: "My Page" },
];

export default function Dashboard() {
  const { user, loading, logout } = useAuth();
  const [tab, setTab] = useState("links");
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [linksVersion, setLinksVersion] = useState(0);

  async function shorten(e) {
    e.preventDefault();
    const form = e.target;
    const body = { url: form.url.value };
    if (form.alias.value.trim()) body.alias = form.alias.value.trim();
    if (form.expiry.value) body.expires_in_days = parseInt(form.expiry.value, 10);

    const { ok, data } = await api("/api/shorten", { method: "POST", body: JSON.stringify(body) });
    if (!ok) {
      setError(detailToText(data));
      setResult(null);
      return;
    }
    setError(null);
    setResult(data.short_url);
    form.reset();
    setLinksVersion((v) => v + 1);
  }

  return (
    <main>
      <header className="topbar">
        <h1><Link to="/" className="brand">SHORTY</Link></h1>
        <nav>
          {user ? (
            <>
              <Link to={`/u/${user.username}`}>my page</Link>
              <button className="link-btn" onClick={logout}>log out</button>
            </>
          ) : (
            !loading && <Link to="/login">Log in</Link>
          )}
        </nav>
      </header>

      <form onSubmit={shorten}>
        <input type="url" name="url" id="url-input" placeholder="https://example.com/very/long/url" required />
        <input type="text" name="alias" id="alias-input" placeholder="custom alias (optional)" />
        <input type="number" name="expiry" id="expiry-input" placeholder="expires in days (optional)" min="1" max="365" />
        <button type="submit">Shorten</button>
      </form>

      {error && <p className="error">{error}</p>}
      {result && (
        <p className="result">
          Short link:{" "}
          <a href={result} target="_blank" rel="noreferrer">
            {window.location.origin}{result}
          </a>
        </p>
      )}

      {!user && !loading && (
        <p className="hint">
          <Link to="/login">Log in</Link> to keep track of your links, save bookmarks, and build your page.
        </p>
      )}

      {user && (
        <div>
          <div className="tabs">
            {TABS.map((t) => (
              <button
                key={t.id}
                className={`tab ${tab === t.id ? "active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === "links" && <LinksTab version={linksVersion} />}
          {tab === "bookmarks" && <BookmarksTab />}
          {tab === "portfolio" && <PortfolioTab />}
        </div>
      )}
    </main>
  );
}
