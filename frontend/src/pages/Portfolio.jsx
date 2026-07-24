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
      <h4>
        <a href={work.url} target="_blank" rel="noreferrer">{work.title}</a>
      </h4>
      {work.description && <p className="muted">{work.description}</p>}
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
      document.title = `${data.profile.display_name || data.username} — SHORTY`;
    });
  }, [username]);

  if (notFound) {
    return (
      <main className="narrow">
        <p className="hint"><Link to="/" className="brand">SHORTY</Link></p>
        <h1>404</h1>
        <p>No such user.</p>
      </main>
    );
  }

  if (!data) return null;

  const p = data.profile;

  return (
    <main className="narrow">
      <p className="hint"><Link to="/" className="brand">SHORTY</Link></p>

      <h1>{p.display_name || data.username}</h1>
      <p className="muted">@{data.username}</p>

      {p.about && (
        <section>
          <h3>About</h3>
          <p>{p.about}</p>
        </section>
      )}

      {p.custom_title && p.custom_content && (
        <section>
          <h3>{p.custom_title}</h3>
          <p>{p.custom_content}</p>
        </section>
      )}

      {data.works.length > 0 && (
        <section>
          <h3>Works</h3>
          {data.works.map((w) => (
            <WorkCard key={w.id} work={w} />
          ))}
        </section>
      )}
    </main>
  );
}
