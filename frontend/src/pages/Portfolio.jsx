import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, youtubeId } from "../api";

function WorkCard({ work }) {
  let media = null;
  if (work.embed) {
    if (work.type === "image") {
      media = (
        <a href={work.url} target="_blank" rel="noreferrer">
          <img src={work.url} alt={work.title} loading="lazy" />
        </a>
      );
    } else if (work.type === "video") {
      media = <video src={work.url} controls preload="metadata" />;
    } else if (work.type === "youtube") {
      const id = youtubeId(work.url);
      if (id) {
        media = (
          <div className="yt-frame">
            <iframe
              src={`https://www.youtube.com/embed/${id}`}
              title={work.title}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          </div>
        );
      }
    }
  }

  return (
    <div className="work">
      <h4><a href={work.url} target="_blank" rel="noreferrer">{work.title}</a></h4>
      {work.description && <p className="muted work-desc">{work.description}</p>}
      {media}
    </div>
  );
}

export default function Portfolio() {
  const { username } = useParams();
  const [data, setData] = useState(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    api(`/api/portfolio/${encodeURIComponent(username)}`).then(({ ok, data }) => {
      if (!ok) {
        setNotFound(true);
        return;
      }
      setData(data);
      document.title = `${data.profile.display_name || data.username} — Stashly`;
    });
  }, [username]);

  if (notFound) {
    return (
      <main className="narrow">
        <p className="hint"><Link to="/" className="brand"><span className="brand-mark">S</span><span className="brand-name">Stashly</span></Link></p>
        <h1 className="serif">404</h1>
        <p className="hint">No such user.</p>
      </main>
    );
  }

  if (!data) return <main />;

  const p = data.profile;
  const name = p.display_name || data.username;
  const initial = name[0].toUpperCase();

  return (
    <main className="portfolio">
      <div className="portfolio-top">
        <div className="portfolio-avatar">{initial}</div>
        <h1>{name}</h1>
        <div className="portfolio-handle">@{data.username}</div>
        {p.about && <p className="portfolio-about">{p.about}</p>}
      </div>

      {p.custom_title && p.custom_content && (
        <section className="portfolio-section">
          <h3>{p.custom_title}</h3>
          <p className="custom-content">{p.custom_content}</p>
        </section>
      )}

      {data.works.length > 0 && (
        <section className="portfolio-section">
          <h3>Works</h3>
          {data.works.map((w) => (
            <WorkCard key={w.id} work={w} />
          ))}
        </section>
      )}

      {p.contacts?.length > 0 && (
        <section className="portfolio-section">
          <h3>Contact me</h3>
          <ul className="contact-list">
            {p.contacts.map((c, i) => (
              <li key={i}><a href={c.url} target="_blank" rel="noreferrer">{c.label}</a></li>
            ))}
          </ul>
        </section>
      )}

      <p className="made-with">made with <Link to="/">Stashly</Link></p>
    </main>
  );
}
