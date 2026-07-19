const form = document.getElementById("shorten-form");
const urlInput = document.getElementById("url-input");
const aliasInput = document.getElementById("alias-input");
const expiryInput = document.getElementById("expiry-input");
const errorEl = document.getElementById("error");
const resultEl = document.getElementById("result");
const linksBody = document.getElementById("links-body");

function showError(message) {
  errorEl.textContent = message;
  errorEl.classList.remove("hidden");
  resultEl.classList.add("hidden");
}

function showResult(shortUrl) {
  const fullUrl = `${window.location.origin}${shortUrl}`;
  resultEl.innerHTML = `Short link: <a href="${shortUrl}" target="_blank">${fullUrl}</a>`;
  resultEl.classList.remove("hidden");
  errorEl.classList.add("hidden");
}

function formatExpiry(link) {
  if (!link.expires_at) return "never";
  if (link.expired) return "expired";
  return new Date(link.expires_at).toLocaleDateString();
}

async function loadLinks() {
  const res = await fetch("/api/urls");
  const links = await res.json();
  linksBody.innerHTML = "";
  for (const link of links) {
    const row = document.createElement("tr");
    if (link.expired) row.classList.add("expired");
    const fullShortUrl = `${window.location.origin}${link.short_url}`;
    row.innerHTML = `
      <td><a href="${link.short_url}" target="_blank">${fullShortUrl}</a></td>
      <td>${link.url}</td>
      <td>${link.clicks}</td>
      <td>${formatExpiry(link)}</td>
      <td>
        <button class="qr-btn" data-code="${link.code}">QR</button>
        <button class="delete-btn" data-code="${link.code}">Delete</button>
      </td>
    `;
    linksBody.appendChild(row);
  }
}

linksBody.addEventListener("click", async (e) => {
  const code = e.target.dataset.code;
  if (e.target.classList.contains("delete-btn")) {
    await fetch(`/api/r/${code}`, { method: "DELETE" });
    loadLinks();
  } else if (e.target.classList.contains("qr-btn")) {
    const row = e.target.closest("tr");
    const existing = row.nextElementSibling;
    if (existing && existing.classList.contains("qr-row")) {
      existing.remove();
      return;
    }
    document.querySelectorAll(".qr-row").forEach((el) => el.remove());
    const qrRow = document.createElement("tr");
    qrRow.classList.add("qr-row");
    qrRow.innerHTML = `<td colspan="5"><img src="/api/qr/${code}" alt="QR code for ${code}" class="qr-img" /></td>`;
    row.after(qrRow);
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = { url: urlInput.value };
  if (aliasInput.value.trim()) {
    body.alias = aliasInput.value.trim();
  }
  if (expiryInput.value) {
    body.expires_in_days = parseInt(expiryInput.value, 10);
  }

  const res = await fetch("/api/shorten", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = await res.json();

  if (!res.ok) {
    const detail = Array.isArray(data.detail)
      ? data.detail.map((d) => d.msg).join(", ")
      : data.detail;
    showError(detail || "Something went wrong");
    return;
  }

  showResult(data.short_url);
  urlInput.value = "";
  aliasInput.value = "";
  expiryInput.value = "";
  loadLinks();
});

loadLinks();
