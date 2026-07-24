import { useEffect, useState } from "react";
import { api } from "../api";

function formatExpiry(link) {
  if (!link.expires_at) return "never";
  if (link.expired) return "expired";
  return new Date(link.expires_at).toLocaleDateString();
}

export default function LinksTab({ version }) {
  const [links, setLinks] = useState([]);
  const [qrCode, setQrCode] = useState(null);
  const [copied, setCopied] = useState(null);

  async function load() {
    const { ok, data } = await api("/api/urls");
    if (ok) setLinks(data);
  }

  useEffect(() => {
    load();
  }, [version]);

  async function copy(link) {
    await navigator.clipboard.writeText(`${window.location.origin}${link.short_url}`);
    setCopied(link.code);
    setTimeout(() => setCopied(null), 1200);
  }

  async function remove(code) {
    await api(`/api/r/${code}`, { method: "DELETE" });
    load();
  }

  return (
    <table>
      <thead>
        <tr>
          <th>Short Link</th>
          <th>Original URL</th>
          <th>Clicks</th>
          <th>Expires</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {links.map((link) => (
          <FragmentRow
            key={link.code}
            link={link}
            copied={copied}
            qrCode={qrCode}
            onCopy={copy}
            onQr={() => setQrCode(qrCode === link.code ? null : link.code)}
            onDelete={remove}
          />
        ))}
      </tbody>
    </table>
  );
}

function FragmentRow({ link, copied, qrCode, onCopy, onQr, onDelete }) {
  const fullShortUrl = `${window.location.origin}${link.short_url}`;
  return (
    <>
      <tr className={link.expired ? "expired" : ""}>
        <td><a href={link.short_url} target="_blank" rel="noreferrer">{fullShortUrl}</a></td>
        <td>{link.url}</td>
        <td>{link.clicks}</td>
        <td>{formatExpiry(link)}</td>
        <td>
          <button className="copy-btn" onClick={() => onCopy(link)}>
            {copied === link.code ? "Copied!" : "Copy"}
          </button>
          <button className="qr-btn" onClick={onQr}>QR</button>
          <button className="delete-btn" onClick={() => onDelete(link.code)}>Delete</button>
        </td>
      </tr>
      {qrCode === link.code && (
        <tr className="qr-row">
          <td colSpan={5}>
            <img src={`/api/qr/${link.code}`} alt={`QR code for ${link.code}`} className="qr-img" />
          </td>
        </tr>
      )}
    </>
  );
}
