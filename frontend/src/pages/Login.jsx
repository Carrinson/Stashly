import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, detailToText } from "../api";
import { useAuth } from "../useAuth";

export default function Login() {
  const [tab, setTab] = useState("login");
  const [error, setError] = useState(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useAuth();

  useEffect(() => {
    api("/api/auth/providers").then(({ data }) => setGoogleEnabled(!!data.google));
    if (searchParams.get("error") === "google") setError("Google sign-in failed, try again");
  }, []);

  async function submit(e, path, body) {
    e.preventDefault();
    const { ok, data } = await api(path, { method: "POST", body: JSON.stringify(body) });
    if (!ok) {
      setError(detailToText(data));
      return;
    }
    await refresh();
    navigate("/");
  }

  return (
    <main className="auth-split">
      <div className="auth-copy">
        <Link to="/" className="brand">
          <span className="brand-mark">S</span>
          <span className="brand-name">Stashly</span>
        </Link>
        <h2>
          Welcome back.<br />
          <span className="italic-warm">Your links missed you.</span>
        </h2>
        <p>
          Free forever for personal use. One account covers short links, bookmarks
          and your public page.
        </p>
      </div>

      <div className="card">
        <div className="tabs">
          <button className={`tab ${tab === "login" ? "active" : ""}`} onClick={() => { setTab("login"); setError(null); }}>
            Log in
          </button>
          <button className={`tab ${tab === "signup" ? "active" : ""}`} onClick={() => { setTab("signup"); setError(null); }}>
            Sign up
          </button>
        </div>

        {tab === "login" ? (
          <form
            className="auth-form"
            onSubmit={(e) =>
              submit(e, "/api/auth/login", {
                email: e.target.email.value,
                password: e.target.password.value,
              })
            }
          >
            <div className="field">
              <label>Email</label>
              <input type="email" name="email" placeholder="you@example.com" required />
            </div>
            <div className="field">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <label>Password</label>
                <Link to="/forgot" style={{ fontSize: 12.5 }}>Forgot password?</Link>
              </div>
              <input type="password" name="password" placeholder="••••••••" required />
            </div>
            <button type="submit" className="btn btn-primary btn-block">Log in</button>
          </form>
        ) : (
          <form
            className="auth-form"
            onSubmit={(e) =>
              submit(e, "/api/auth/signup", {
                email: e.target.email.value,
                username: e.target.username.value,
                password: e.target.password.value,
              })
            }
          >
            <div className="field">
              <label>Email</label>
              <input type="email" name="email" placeholder="you@example.com" required />
            </div>
            <div className="field">
              <label>Username</label>
              <input type="text" name="username" placeholder="3–32 chars" required />
            </div>
            <div className="field">
              <label>Password</label>
              <input type="password" name="password" placeholder="min 8 chars" required />
            </div>
            <button type="submit" className="btn btn-primary btn-block">Create account</button>
          </form>
        )}

        {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}

        {googleEnabled && (
          <>
            <div className="divider">or</div>
            <a href="/api/auth/google" className="google-btn">
              <span className="google-g" />
              Continue with Google
            </a>
          </>
        )}
        <p className="muted" style={{ textAlign: "center", marginTop: 14 }}>
          By continuing you agree to the Terms and Privacy Policy.
        </p>
      </div>
    </main>
  );
}
