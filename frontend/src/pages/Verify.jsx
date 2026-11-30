import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../useAuth";

export default function Verify() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState("working");
  const { refresh } = useAuth();

  useEffect(() => {
    if (!token) {
      setStatus("error");
      return;
    }
    api("/api/auth/verify", { method: "POST", body: JSON.stringify({ token }) }).then(({ ok }) => {
      setStatus(ok ? "ok" : "error");
      if (ok) refresh();
    });
  }, [token]);

  return (
    <main className="auth-shell">
      <div className="auth-brand">
        <Link to="/" className="brand">
          <span className="brand-mark">S</span>
          <span className="brand-name">Stashly</span>
        </Link>
      </div>

      <div className="card" style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
        {status === "working" && <p className="hint">Verifying your email…</p>}
        {status === "ok" && (
          <>
            <div className="banner-icon" style={{ background: "#2e3b33", borderColor: "#45604f", color: "#8cbf9b" }}>✓</div>
            <div>
              <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 500 }}>Email verified</h3>
              <p className="hint" style={{ marginBottom: 8 }}>You're all set.</p>
              <Link to="/">Go to dashboard →</Link>
            </div>
          </>
        )}
        {status === "error" && (
          <>
            <div className="banner-icon" style={{ background: "#43332f", borderColor: "#684b44", color: "#e08a7e" }}>!</div>
            <div>
              <h3 style={{ margin: "0 0 6px", fontSize: 16, fontWeight: 500 }}>Link expired</h3>
              <p className="hint">That verification link is invalid or expired. Log in and resend it.</p>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
