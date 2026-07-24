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
    <main className="narrow">
      <h1><Link to="/" className="brand">SHORTY</Link></h1>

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
            <input type="email" name="email" placeholder="email" required />
            <input type="password" name="password" placeholder="password" required />
            <button type="submit">Log in</button>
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
            <input type="email" name="email" placeholder="email" required />
            <input type="text" name="username" placeholder="username (3-32 chars)" required />
            <input type="password" name="password" placeholder="password (min 8 chars)" required />
            <button type="submit">Create account</button>
          </form>
        )}

        {error && <p className="error">{error}</p>}

        {googleEnabled && (
          <>
            <div className="divider">or</div>
            <a href="/api/auth/google" className="google-btn">Continue with Google</a>
          </>
        )}
      </div>
    </main>
  );
}
