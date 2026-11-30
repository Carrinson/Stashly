# SHORTY — Design Brief

*Paste this into a design tool (e.g. Claude) to generate a visual design. Then hand the result back to be built in React.*

## What SHORTY is

SHORTY is a small web app that combines three things behind one free account:

1. **URL shortener** — turn long links into short ones, with custom aliases, expiry dates, click counts, and a QR code per link.
2. **Bookmarks** — save links and organise them into user-created sections (e.g. Design, Reading).
3. **Mini portfolio / link-in-bio** — a public page at `/u/username` with a display name, an about, one custom section, a "works" gallery (website links, images, and videos — YouTube plays inline), and up to three contact links.

Accounts support email + password and Google sign-in, with email verification and password reset.

## Who it's for

Individuals — creators, students, developers, freelancers — who want a single tidy place to shorten links, keep bookmarks, and show their work. Think a lighter, self-hosted mix of Bitly + Linktree.

## Tone & personality

- Clean, modern, fast, uncluttered. Confident but friendly.
- Currently a **dark theme** (near-black background `#0f1115`, blue accent `#4f7cff`, light grey text). The designer is free to propose a refined palette (including a light mode) — just keep it accessible and legible.
- The name is **SHORTY**, styled in caps in the current header.

## Screens to design

Design these screens. They're a single-page React app (desktop + mobile; a hamburger menu appears under 514px wide).

1. **Landing page** (what an anonymous visitor sees at `/`)
   - Hero: headline, one-line value prop, primary CTA ("Get started") + secondary ("Log in").
   - Feature section: 6 features — Short links, Bookmarks, Your own page, Contact links, Real accounts, Simplicity.
   - "How it works": 3 steps (create account → shorten & save → build & share your page).
   - Footer CTA.

2. **Auth** — login / signup (tabbed), "Continue with Google" button, "Forgot password?" link. Plus simple pages for: forgot-password (email entry), reset-password (new password), and email-verification result.

3. **Dashboard** (logged-in home) with a top nav bar (My Links · Bookmarks · My Page · Log out) and an optional "verify your email" banner.
   - **My Links**: a form (URL + optional alias + optional expiry) and a table of links (short link, original URL, clicks, expiry, and Copy / QR / Delete actions).
   - **Bookmarks**: an add-bookmark form (URL, title, note, section dropdown), a create-section form, and bookmarks grouped by section with an "Uncategorized" group.
   - **My Page** (portfolio editor): a Preview button (eye icon), a profile form (display name, about, custom section title + content, three contact label+link rows), and a Works manager (add/edit/delete works; each work has a type = link/image/video/youtube, title, URL, description, and an "embed/preview inline" toggle).

4. **Public portfolio** (`/u/username`) — the read-only page others see: name, @username, About, the custom section, a Works gallery (images shown, videos/YouTube playable inline), and a "Contact me" row of link buttons.

## Constraints (important for buildability)

- **React SPA**, plain CSS (no CSS framework is currently used — but Tailwind or CSS modules are fine if you specify). No external fonts/CDNs at runtime unless noted (assets get inlined).
- Must be **responsive**; mobile collapses the nav into a top-right menu.
- Keep it **self-contained and lightweight** — this is a small personal project, not an enterprise dashboard.

## What to hand back (so it can be built)

Please produce:
- A visual mockup of each screen above (desktop + mobile where it differs).
- A defined **color palette** (with hex values, light + dark if both), **type scale**, spacing, and border-radius conventions.
- Component styling for: buttons (primary/secondary/danger), inputs/textareas/selects, cards, tables, tabs/nav, badges, and the banner.
- Any icon choices (currently only a simple eye icon is used).

That mockup + style spec is everything needed to rebuild the current React components with the new look.
