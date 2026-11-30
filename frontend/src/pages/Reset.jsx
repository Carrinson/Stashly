import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, detailToText } from "../api";

export default function Reset() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [done, setDone] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    const password = e.target.password.value;
    const confirm = e.target.confirm.value;
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    const { ok, data } = await api("/api/auth/password/reset", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    });
    if (!ok) {
      setError(detailToText(data));
      return;
    }
    setError(null);
    setDone(true);
  }

  return (
    <main className="auth-shell">
      <div className="auth-brand">
        <Link to="/" className="brand">
          <span className="brand-mark">S</span>
          <span className="brand-name">Stashly</span>
        </Link>
      </div>

      <div className="card">
        <span className="meta" style={{ textTransform: "uppercase", letterSpacing: "0.12em" }}>Reset password</span>
        <h3 className="section-title" style={{ marginTop: 12 }}>Choose a new one</h3>
        {!token ? (
          <p className="error">This reset link is missing its token. Request a new one.</p>
        ) : done ? (
          <p className="result">Password updated. <Link to="/login">Log in</Link></p>
        ) : (
          <>
            <form className="auth-form" onSubmit={submit}>
              <input type="password" name="password" placeholder="new password (min 8 chars)" required />
              <input type="password" name="confirm" placeholder="confirm new password" required />
              <button type="submit" className="btn btn-primary btn-block">Save password</button>
            </form>
            {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}
          </>
        )}
      </div>
    </main>
  );
}
