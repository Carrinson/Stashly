import { useEffect, useState } from "react";
import { api, detailToText } from "../api";

export default function PortfolioTab() {
  const [portfolio, setPortfolio] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);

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
    const body = {
      display_name: form.display_name.value.trim() || null,
      about: form.about.value.trim() || null,
      custom_title: form.custom_title.value.trim() || null,
      custom_content: form.custom_content.value.trim() || null,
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

  async function addWork(e) {
    e.preventDefault();
    const form = e.target;
    const body = {
      type: form.type.value,
      title: form.title.value.trim(),
      url: form.url.value,
      description: form.description.value.trim() || null,
      embed: form.embed.checked,
    };
    const { ok, data } = await api("/api/portfolio/me/works", { method: "POST", body: JSON.stringify(body) });
    if (!ok) {
      setError(detailToText(data));
      return;
    }
    setError(null);
    form.reset();
    load();
  }

  async function removeWork(id) {
    await api(`/api/portfolio/me/works/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <section>
      <p className="hint">
        Public page: <a href={publicUrl} target="_blank" rel="noreferrer">{publicUrl}</a>
      </p>

      <form className="stack-form" onSubmit={saveProfile}>
        <input type="text" name="display_name" placeholder="display name" defaultValue={p.display_name || ""} />
        <textarea name="about" placeholder="about you" rows="3" defaultValue={p.about || ""} />
        <input
          type="text"
          name="custom_title"
          placeholder="custom section title (e.g. Now, Skills, Contact)"
          defaultValue={p.custom_title || ""}
        />
        <textarea name="custom_content" placeholder="custom section content" rows="3" defaultValue={p.custom_content || ""} />
        <button type="submit">{saved ? "Saved!" : "Save profile"}</button>
      </form>

      <h3>Works</h3>
      <form className="stack-form" onSubmit={addWork}>
        <div className="row">
          <select name="type" defaultValue="link">
            <option value="link">Website / blog link</option>
            <option value="image">Picture</option>
            <option value="video">Video (direct file)</option>
            <option value="youtube">YouTube video</option>
          </select>
          <label className="checkbox">
            <input type="checkbox" name="embed" defaultChecked /> show preview / play inline
          </label>
        </div>
        <input type="text" name="title" placeholder="title" required />
        <input type="url" name="url" placeholder="url (site, image, video file, or youtube link)" required />
        <input type="text" name="description" placeholder="description (optional)" />
        <button type="submit">Add work</button>
      </form>

      {error && <p className="error">{error}</p>}

      <ul className="cards">
        {portfolio.works.map((w) => (
          <li key={w.id}>
            <div>
              <span className="badge">{w.type}</span>
              <a href={w.url} target="_blank" rel="noreferrer">{w.title}</a>
              {w.description && <p className="muted">{w.description}</p>}
            </div>
            <button className="delete-btn" onClick={() => removeWork(w.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
