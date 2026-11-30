import { useState } from "react";
import { Link } from "react-router-dom";
import { api, detailToText } from "../api";

export default function Forgot() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    const email = e.target.email.value;
    const { ok, data } = await api("/api/auth/password/forgot", {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    if (!ok) {
      setError(detailToText(data));
      return;
    }
    setError(null);
    setSent(true);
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
        <span className="meta" style={{ textTransform: "uppercase", letterSpacing: "0.12em" }}>Forgot password</span>
        <h3 className="section-title" style={{ marginTop: 12 }}>Reset your password</h3>
        {sent ? (
          <p className="hint">
            If an account exists for that email, a reset link is on its way. It expires in an hour.
          </p>
        ) : (
          <>
            <p className="hint" style={{ marginBottom: 16 }}>We'll email you a link. It expires in an hour.</p>
            <form className="auth-form" onSubmit={submit}>
              <input type="email" name="email" placeholder="you@example.com" required />
              <button type="submit" className="btn btn-primary btn-block">Send reset link</button>
            </form>
            {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}
          </>
        )}
        <p className="hint" style={{ marginTop: 16 }}><Link to="/login">Back to log in</Link></p>
      </div>
    </main>
  );
}
