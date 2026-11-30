import { useEffect, useRef, useState } from "react";
import { api, detailToText } from "../api";

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function WorkForm({ initial, submitLabel, onSubmit, onCancel }) {
  async function handle(e) {
    e.preventDefault();
    const form = e.target;
    const values = {
      type: form.type.value,
      title: form.title.value.trim(),
      url: form.url.value,
      description: form.description.value.trim() || null,
      embed: form.embed.checked,
    };
    const ok = await onSubmit(values);
    if (ok && !initial) form.reset();
  }

  return (
    <form className="stack-form" onSubmit={handle} style={{ marginBottom: initial ? 0 : undefined }}>
      <div className="row">
        <select name="type" defaultValue={initial?.type || "link"}>
          <option value="link">Link</option>
          <option value="image">Image</option>
          <option value="video">Video</option>
          <option value="youtube">YouTube</option>
        </select>
        <label className="checkbox">
          <input type="checkbox" name="embed" defaultChecked={initial ? initial.embed : true} /> Embed / preview inline
        </label>
      </div>
      <input type="text" name="title" placeholder="Title" defaultValue={initial?.title || ""} required />
      <input type="url" name="url" placeholder="https://youtu.be/… or image / site url" defaultValue={initial?.url || ""} required />
      <textarea name="description" placeholder="Description (optional)" rows="2" defaultValue={initial?.description || ""} />
      <div className="row">
        <button type="submit" className="btn btn-primary">{submitLabel}</button>
        {onCancel && <button type="button" className="cancel-btn" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

export default function PortfolioTab() {
  const [portfolio, setPortfolio] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const profileForm = useRef(null);

  async function load() {
    const { ok, data } = await api("/api/portfolio/me");
    if (ok) setPortfolio(data);
  }

  useEffect(() => {
    load();
  }, []);

  if (!portfolio) return null;

  const p = portfolio.profile;
  const publicUrl = `${window.location.origin}/u/${portfolio.username}`;

  async function saveProfile(e) {
    e.preventDefault();
    const form = e.target;
    const contacts = [0, 1, 2].map((i) => ({
      label: form[`contact_label_${i}`].value.trim(),
      url: form[`contact_url_${i}`].value.trim(),
    }));
    const body = {
      display_name: form.display_name.value.trim() || null,
      about: form.about.value.trim() || null,
      custom_title: form.custom_title.value.trim() || null,
      custom_content: form.custom_content.value.trim() || null,
      contacts,
    };
    const { ok, data } = await api("/api/portfolio/me", { method: "PUT", body: JSON.stringify(body) });
    if (!ok) {
      setError(detailToText(data));
      return;
    }
    setError(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 1200);
  }

  async function addWork(values) {
    const { ok, data } = await api("/api/portfolio/me/works", { method: "POST", body: JSON.stringify(values) });
    if (!ok) {
      setError(detailToText(data));
      return false;
    }
    setError(null);
    load();
    return true;
  }

  async function saveWork(id, values, position) {
    const { ok, data } = await api(`/api/portfolio/me/works/${id}`, {
      method: "PUT",
      body: JSON.stringify({ ...values, position }),
    });
    if (!ok) {
      setError(detailToText(data));
      return false;
    }
    setError(null);
    setEditingId(null);
    load();
    return true;
  }

  async function removeWork(id) {
    await api(`/api/portfolio/me/works/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <section>
      <div className="editor-head">
        <div>
          <h1 style={{ margin: 0, fontFamily: "var(--serif)", fontWeight: 400, fontSize: 34 }}>My page</h1>
          <span className="sub">{publicUrl}</span>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <a className="preview-btn" href={publicUrl} target="_blank" rel="noreferrer">
            <EyeIcon /> Preview
          </a>
          <button className="btn btn-primary" onClick={() => profileForm.current?.requestSubmit()}>
            {saved ? "Saved!" : "Save changes"}
          </button>
        </div>
      </div>

      <div className="editor-layout">
      <div className="panel">
        <p className="section-title" style={{ marginTop: 0 }}>Profile</p>
        <form className="stack-form" ref={profileForm} onSubmit={saveProfile} style={{ marginBottom: 0 }}>
          <div className="field">
            <label>Display name</label>
            <input type="text" name="display_name" placeholder="Your name" defaultValue={p.display_name || ""} />
          </div>
          <div className="field">
            <label>About</label>
            <textarea name="about" placeholder="A line or two about you" rows="3" defaultValue={p.about || ""} />
          </div>
          <div className="field">
            <label>Custom section title</label>
            <input type="text" name="custom_title" placeholder="e.g. Currently, Skills, Contact" defaultValue={p.custom_title || ""} />
          </div>
          <div className="field">
            <label>Content</label>
            <textarea name="custom_content" placeholder="Custom section content" rows="3" defaultValue={p.custom_content || ""} />
          </div>

          <label style={{ marginTop: 6 }}>Contact links <span style={{ color: "var(--text-dim)" }}>up to 3</span></label>
          <div className="contact-rows">
            {[0, 1, 2].map((i) => (
              <div className="row" key={i}>
                <input type="text" name={`contact_label_${i}`} placeholder="Label (e.g. Email)" defaultValue={p.contacts?.[i]?.label || ""} style={{ flex: 1 }} />
                <input type="text" name={`contact_url_${i}`} placeholder="https://… or mailto:…" defaultValue={p.contacts?.[i]?.url || ""} style={{ flex: 2 }} />
              </div>
            ))}
          </div>
        </form>
      </div>

      <div>
      <div className="editor-head" style={{ marginTop: 0 }}>
        <h2 className="section-title" style={{ margin: 0 }}>Works</h2>
        <span className="meta">{portfolio.works.length} item{portfolio.works.length === 1 ? "" : "s"}</span>
      </div>

      <div className="panel" style={{ marginBottom: 12 }}>
        <p className="section-title" style={{ marginTop: 0 }}>Add a work</p>
        <WorkForm submitLabel="Add work" onSubmit={addWork} />
      </div>

      {error && <p className="error">{error}</p>}

      <ul className="cards">
        {portfolio.works.map((w) =>
          editingId === w.id ? (
            <li key={w.id} className="editing">
              <WorkForm
                initial={w}
                submitLabel="Save changes"
                onSubmit={(values) => saveWork(w.id, values, w.position)}
                onCancel={() => setEditingId(null)}
              />
            </li>
          ) : (
            <li key={w.id}>
              <div>
                <span className="badge">{w.type}</span>
                <a href={w.url} target="_blank" rel="noreferrer">{w.title}</a>
                {w.description && <p className="muted work-desc">{w.description}</p>}
              </div>
              <div className="card-actions">
                <button className="chip-btn" onClick={() => setEditingId(w.id)}>Edit</button>
                <button className="chip-btn chip-danger" onClick={() => removeWork(w.id)}>Delete</button>
              </div>
            </li>
          )
        )}
      </ul>
      </div>
      </div>
    </section>
  );
}
