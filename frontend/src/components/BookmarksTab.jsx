import { useEffect, useState } from "react";
import { api, detailToText } from "../api";

export default function BookmarksTab() {
  const [bookmarks, setBookmarks] = useState([]);
  const [error, setError] = useState(null);

  async function load() {
    const { ok, data } = await api("/api/bookmarks");
    if (ok) setBookmarks(data);
  }

  useEffect(() => {
    load();
  }, []);

  async function create(e) {
    e.preventDefault();
    const form = e.target;
    const body = {
      url: form.url.value,
      title: form.title.value.trim() || null,
      note: form.note.value.trim() || null,
    };
    const { ok, data } = await api("/api/bookmarks", { method: "POST", body: JSON.stringify(body) });
    if (!ok) {
      setError(detailToText(data));
      return;
    }
    setError(null);
    form.reset();
    load();
  }

  async function remove(id) {
    await api(`/api/bookmarks/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <section>
      <form className="stack-form" onSubmit={create}>
        <input type="url" name="url" placeholder="https://something-worth-keeping.com" required />
        <input type="text" name="title" placeholder="title (optional)" />
        <input type="text" name="note" placeholder="note (optional)" />
        <button type="submit">Save bookmark</button>
      </form>
      {error && <p className="error">{error}</p>}
      <ul className="cards">
        {bookmarks.map((b) => (
          <li key={b.id}>
            <div>
              <a href={b.url} target="_blank" rel="noreferrer">{b.title || b.url}</a>
              {b.note && <p className="muted">{b.note}</p>}
            </div>
            <button className="delete-btn" onClick={() => remove(b.id)}>Delete</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
