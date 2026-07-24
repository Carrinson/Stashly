export async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    ...options,
  });
  if (res.status === 204) return { ok: true, data: null };
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

export function detailToText(data) {
  if (Array.isArray(data.detail)) return data.detail.map((d) => d.msg).join(", ");
  return data.detail || "Something went wrong";
}

export function youtubeId(url) {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") return u.pathname.slice(1);
    if (u.hostname.endsWith("youtube.com")) {
      if (u.pathname === "/watch") return u.searchParams.get("v");
      if (u.pathname.startsWith("/shorts/") || u.pathname.startsWith("/embed/")) {
        return u.pathname.split("/")[2];
      }
    }
  } catch {
    // not a valid URL
  }
  return null;
}
