import { useEffect, useState } from "react";
import { api, detailToText } from "../api";

function formatExpiry(link) {
  if (!link.expires_at) return "—";
  if (link.expired) return "expired";
  return new Date(link.expires_at).toLocaleDateString();
}

export default function LinksTab() {
  const [links, setLinks] = useState([]);
  const [qrCode, setQrCode] = useState(null);
  const [copied, setCopied] = useState(null);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function load() {
    const { ok, data } = await api("/api/urls");
    if (ok) setLinks(data);
  }

  useEffect(() => {
    load();
  }, []);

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
    load();
  }

  async function copy(link) {
    await navigator.clipboard.writeText(`${window.location.origin}${link.short_url}`);
    setCopied(link.code);
    setTimeout(() => setCopied(null), 1200);
  }

  async function remove(code) {
    await api(`/api/r/${code}`, { method: "DELETE" });
    load();
  }

  const totalClicks = links.reduce((sum, l) => sum + l.clicks, 0);

  return (
    <section>
      <div className="page-head">
        <h1>My links</h1>
        <span className="meta">
          {links.length} link{links.length === 1 ? "" : "s"} · {totalClicks.toLocaleString()} clicks total
        </span>
      </div>

      <form className="create-form" onSubmit={shorten}>
        <div className="field">
          <label>Long URL</label>
          <input type="url" name="url" placeholder="https://example.com/blog/how-we-ship" required />
        </div>
        <div className="field">
          <label>Alias <span style={{ color: "var(--text-dim)" }}>optional</span></label>
          <input type="text" name="alias" placeholder="how-we-ship" />
        </div>
        <div className="field">
          <label>Expires <span style={{ color: "var(--text-dim)" }}>days</span></label>
          <input type="number" name="expiry" placeholder="30" min="1" max="365" />
        </div>
        <button type="submit" className="btn btn-primary">Shorten</button>
      </form>

      {error && <p className="error">{error}</p>}
      {result && (
        <p className="result">
          Short link:{" "}
          <a href={result} target="_blank" rel="noreferrer">{window.location.origin}{result}</a>
        </p>
      )}

      {/* mobile: stacked cards */}
      <ul className="links-cards">
        {links.map((link) => (
          <li key={link.code} className={link.expired ? "expired" : ""}>
            <div className="lc-top">
              <a className="lc-code" href={link.short_url} target="_blank" rel="noreferrer">
                {window.location.host}{link.short_url}
              </a>
              <span className="lc-clicks">{link.clicks.toLocaleString()} clicks</span>
            </div>
            <span className="lc-url">{link.url}</span>
            <div className="lc-expiry">{formatExpiry(link)}</div>
            <div className="lc-actions">
              <button className="chip-btn" onClick={() => copy(link)}>
                {copied === link.code ? "Copied!" : "Copy"}
              </button>
              <button className="chip-btn" onClick={() => setQrCode(link.code)}>QR</button>
              <button className="chip-btn chip-danger" onClick={() => remove(link.code)}>Delete</button>
            </div>
          </li>
        ))}
        {links.length === 0 && <li className="muted">No links yet — shorten one above.</li>}
      </ul>

      {/* desktop: table */}
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Short link</th>
              <th>Original</th>
              <th>Clicks</th>
              <th>Expiry</th>
              <th className="actions-col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {links.map((link) => (
              <LinkRow
                key={link.code}
                link={link}
                copied={copied}
                onCopy={copy}
                onQr={() => setQrCode(link.code)}
                onDelete={remove}
              />
            ))}
            {links.length === 0 && (
              <tr>
                <td colSpan={5} className="muted" style={{ padding: 24 }}>No links yet — shorten one above.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {qrCode && (
        <QrModal
          code={qrCode}
          onClose={() => setQrCode(null)}
          onCopy={() => {
            const link = links.find((l) => l.code === qrCode);
            if (link) copy(link);
          }}
          copied={copied === qrCode}
        />
      )}
    </section>
  );
}

function QrModal({ code, onClose, onCopy, copied }) {
  const fullUrl = `${window.location.host}/r/${code}`;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3>QR code</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close">×</button>
        </div>
        <div className="qr-frame">
          <img src={`/api/qr/${code}`} alt={`QR code for ${code}`} />
        </div>
        <p className="modal-code">{fullUrl}</p>
        <div className="modal-actions">
          <a className="btn btn-primary" href={`/api/qr/${code}`} download={`${code}.svg`}>Download</a>
          <button className="btn btn-secondary" onClick={onCopy}>{copied ? "Copied!" : "Copy link"}</button>
        </div>
      </div>
    </div>
  );
}

function LinkRow({ link, copied, onCopy, onQr, onDelete }) {
  const fullShortUrl = `${window.location.origin}${link.short_url}`;
  return (
    <tr className={link.expired ? "expired" : ""}>
      <td className="cell-short"><a href={link.short_url} target="_blank" rel="noreferrer">{fullShortUrl}</a></td>
      <td className="cell-original">{link.url}</td>
      <td className="cell-clicks">{link.clicks.toLocaleString()}</td>
      <td>{formatExpiry(link)}</td>
      <td className="actions-col">
        <button className="chip-btn" onClick={() => onCopy(link)}>{copied === link.code ? "Copied!" : "Copy"}</button>
        <button className="chip-btn" onClick={onQr}>QR</button>
        <button className="chip-btn chip-danger" onClick={() => onDelete(link.code)}>Del</button>
      </td>
    </tr>
  );
}
