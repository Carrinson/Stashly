import { Link } from "react-router-dom";

const FEATURES = [
  { icon: "/s", title: "Short links", body: "Custom aliases, expiry dates, click counts and a QR code for every link." },
  { icon: "☰", title: "Bookmarks", body: "Save anything and file it into sections you name yourself. Notes optional." },
  { icon: "/u", title: "Your own page", body: "A public page with an about, a custom section and a gallery of your work.", warm: true },
  { icon: "@", title: "Contact links", body: "Up to three ways to reach you, labelled however you like." },
  { icon: "✓", title: "Real accounts", body: "Email or Google sign-in, verified email, password reset. Your data stays yours." },
  { icon: "·", title: "Simplicity", body: "Small, fast, and free. No dashboards you'll never open." },
];

const STEPS = [
  { n: "01", title: "Create an account", body: "Email and password, or one tap with Google. Verify and you're in." },
  { n: "02", title: "Shorten & save", body: "Paste links to shorten, and file the ones worth keeping into sections." },
  { n: "03", title: "Build & share your page", body: "Add your works, hit preview, and hand out one short link." },
];

export default function Landing() {
  return (
    <div className="landing">
      <nav className="landing-nav">
        <span className="brand">
          <span className="brand-mark">S</span>
          <span className="brand-name">Stashly</span>
        </span>
        <span className="landing-nav-cta">
          <Link to="/login" className="nav-item">Log in</Link>
          <Link to="/login" className="btn btn-primary">Get started</Link>
        </span>
      </nav>

      <section className="hero">
        <span className="eyebrow">Free account · self-hosted</span>
        <h1>
          Short links, saved links, and <span className="italic-warm">one page</span> that holds it all.
        </h1>
        <p className="lead">
          Shorten a URL, keep your bookmarks tidy, and publish a small portfolio at stashly/u/you.
          One account, no clutter.
        </p>
        <div className="hero-cta">
          <Link to="/login" className="btn btn-primary">Get started — free</Link>
          <Link to="/login" className="btn btn-secondary">Log in</Link>
        </div>

        <div className="peek">
          <div className="peek-row">
            <div className="peek-input">
              <span className="scheme">https://</span>
              <span>example.com/2026/notes/very-long-article-slug</span>
            </div>
            <span className="btn btn-primary">Shorten</span>
          </div>
          <div className="peek-result">
            <span className="code">stashly/notes26</span>
            <span className="peek-meta">
              <span>412 clicks</span>
              <span>no expiry</span>
              <span className="link">Copy</span>
              <span className="link">QR</span>
            </span>
          </div>
        </div>
      </section>

      <section className="section-band">
        <div className="band-head">
          <h2>Everything, nothing more</h2>
          <span className="meta">six things it does well</span>
        </div>
        <div className="features">
          {FEATURES.map((f) => (
            <div className="feature-card" key={f.title}>
              <div className={`feature-icon ${f.warm ? "warm" : ""}`}>{f.icon}</div>
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section-band band-alt">
        <div className="band-head">
          <h2>Three steps in</h2>
        </div>
        <div className="steps">
          {STEPS.map((s) => (
            <div className="step" key={s.n}>
              <span className="step-num">{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="footer-cta">
        <h2>
          One link to <span className="italic-warm">everything</span> you make.
        </h2>
        <Link to="/login" className="btn btn-primary">Get started — free</Link>
        <div className="footer-links">
          <span>Stashly</span>
        </div>
      </section>
    </div>
  );
}
