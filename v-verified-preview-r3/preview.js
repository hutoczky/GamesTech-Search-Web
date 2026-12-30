"use strict";
// Exact, owner-authorized and verified page thumbnail. No arbitrary remote URLs.
(() => {
  const base = new URL(".", document.currentScript.src);
  if (base.origin !== location.origin) return;
  const entries = Object.freeze({
    "https://formatxsuite.com/": Object.freeze({ file: "formatx-home.webp", source: "https://formatxsuite.com/scifi-ui/assets/images/formatx-technician-console.png", alt: "FormatX Suite Pro hivatalos előnézeti képe" })
  });
  window.gamesTechAttachThumbnail = (row, pageURL) => {
    if (!Object.hasOwn(entries, pageURL) || row.querySelector(".gt-result-preview")) return;
    const entry = entries[pageURL];
    const url = new URL(entry.file, base);
    if (url.origin !== location.origin) return;
    const figure = document.createElement("figure"); figure.className = "gt-result-preview";
    const link = document.createElement("a"); link.href = pageURL; link.setAttribute("aria-label", "FormatX Suite megnyitása");
    const img = document.createElement("img"); img.width = 320; img.height = 200; img.alt = entry.alt; img.loading = "lazy"; img.decoding = "async"; img.referrerPolicy = "no-referrer";
    const caption = document.createElement("figcaption");
    const source = document.createElement("a"); source.href = entry.source; source.textContent = "Az oldal saját képe"; source.target = "_blank"; source.rel = "noopener noreferrer";
    caption.append(source); link.append(img); figure.append(link, caption);
    img.addEventListener("error", () => { figure.remove(); row.classList.remove("gt-has-preview"); }, { once: true });
    row.prepend(figure); row.classList.add("gt-has-preview"); img.src = url.href;
  };
})();
