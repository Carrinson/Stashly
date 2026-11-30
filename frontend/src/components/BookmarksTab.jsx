import { useEffect, useState } from "react";
import { api, detailToText } from "../api";

export default function BookmarksTab() {
  const [bookmarks, setBookmarks] = useState([]);
  const [sections, setSections] = useState([]);
  const [error, setError] = useState(null);
  const [openForm, setOpenForm] = useState(null); // mobile only: "bookmark" | "section" | null

  async function load() {
    const [bm, sec] = await Promise.all([api("/api/bookmarks"), api("/api/bookmarks/sections")]);
    if (bm.ok) setBookmarks(bm.data);
    if (sec.ok) setSections(sec.data);
  }

  useEffect(() => {
    load();
  }, []);

  async function addSection(e) {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    if (!name) return;
    const { ok, data } = await api("/api/bookmarks/sections", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
    if (!ok) {
      setError(detailToText(data));
      return;
    }
    setError(null);
    form.reset();
    load();
  }

  async function renameSection(section) {
    const name = window.prompt("Rename section", section.name);
    if (!name || !name.trim()) return;
    await api(`/api/bookmarks/sections/${section.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: name.trim() }),
    });
    load();
  }

  async function deleteSection(id) {
    await api(`/api/bookmarks/sections/${id}`, { method: "DELETE" });
    load();
  }

  async function addBookmark(e) {
    e.preventDefault();
    const form = e.target;
    const sectionId = form.section_id.value;
    const body = {
      url: form.url.value,
      title: form.title.value.trim() || null,
      note: form.note.value.trim() || null,
      section_id: sectionId ? parseInt(sectionId, 10) : null,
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

  async function removeBookmark(id) {
    await api(`/api/bookmarks/${id}`, { method: "DELETE" });
    load();
  }

  const groups = sections.map((s) => ({ section: s, items: bookmarks.filter((b) => b.section_id === s.id) }));
  const uncategorized = bookmarks.filter((b) => !b.section_id);

  return (
    <section>
      <div className="page-head">
        <h1>Bookmarks</h1>
        <span className="meta">
          {bookmarks.length} saved · {sections.length} section{sections.length === 1 ? "" : "s"}
        </span>
      </div>

      <div className="bm-actions">
        <button
          className={`chip-btn ${openForm === "bookmark" ? "active" : ""}`}
          onClick={() => setOpenForm(openForm === "bookmark" ? null : "bookmark")}
        >
          + Bookmark
        </button>
        <button
          className={`chip-btn ${openForm === "section" ? "active" : ""}`}
          onClick={() => setOpenForm(openForm === "section" ? null : "section")}
        >
          + Section
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="bm-layout">
        <div>
          {groups.map(({ section, items }) => (
            <div key={section.id} className="bookmark-group">
              <div className="group-head">
                <h3>{section.name}</h3>
                <span className="group-count">{items.length}</span>
                <span className="spacer" />
                <button className="chip-btn" onClick={() => renameSection(section)}>Rename</button>
                <button className="chip-btn chip-danger" onClick={() => deleteSection(section.id)}>Delete</button>
              </div>
              <BookmarkList items={items} onRemove={removeBookmark} />
            </div>
          ))}

          <div className="bookmark-group">
            <div className="group-head">
              <h3>Uncategorized</h3>
              <span className="group-count">{uncategorized.length}</span>
            </div>
            <BookmarkList items={uncategorized} onRemove={removeBookmark} />
          </div>
        </div>

        <aside className="bm-side">
          <div className={`panel bm-form ${openForm === "bookmark" ? "open" : ""}`} style={{ marginBottom: 12 }}>
            <p className="section-title" style={{ marginTop: 0 }}>Add a bookmark</p>
            <form className="stack-form" onSubmit={addBookmark} style={{ marginBottom: 0 }}>
              <input type="url" name="url" placeholder="https://…" required />
              <input type="text" name="title" placeholder="title (optional)" />
              <select name="section_id" defaultValue="">
                <option value="">Uncategorized</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <input type="text" name="note" placeholder="note (optional)" />
              <button type="submit" className="btn btn-primary">Save bookmark</button>
            </form>
          </div>

          <div className={`panel bm-form ${openForm === "section" ? "open" : ""}`}>
            <p className="section-title" style={{ marginTop: 0 }}>New section</p>
            <form className="stack-form" onSubmit={addSection} style={{ marginBottom: 0 }}>
              <input type="text" name="name" placeholder="e.g. Recipes" />
              <button type="submit" className="btn btn-secondary">Create section</button>
            </form>
          </div>
        </aside>
      </div>
    </section>
  );
}

function BookmarkList({ items, onRemove }) {
  if (items.length === 0) {
    return <p className="muted">No bookmarks here yet.</p>;
  }
  return (
    <ul className="bm-grid">
      {items.map((b) => {
        let host = b.url;
        try {
          host = new URL(b.url).host.replace(/^www\./, "");
        } catch {
          // leave as-is
        }
        return (
          <li key={b.id}>
            <a className="bm-title" href={b.url} target="_blank" rel="noreferrer">{b.title || host}</a>
            <span className="bm-host">{host}</span>
            {b.note && <p className="bm-note">{b.note}</p>}
            <div className="card-actions">
              <button className="chip-btn chip-danger" onClick={() => onRemove(b.id)}>Delete</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
