const BASE =
  "https://tainacan.ufsm.br/acervo-artistico/wp-json/tainacan/v2/collection/2174/items";
const PER_PAGE = 100;
const FIELDS = "id,title,document,thumbnail,url";
const masonry = document.getElementById("masonry");
const meta = document.getElementById("meta");
const loader = document.getElementById("loader");

function pickSmallThumb(thumbnail) {
  // Handles object of sizeName -> [url, w, h, cropped?, blurhash]
  if (!thumbnail) return null; // se thumb vazio, retorna vazio
  if (Array.isArray(thumbnail)) {  // se thumb eh array
    const withArea = thumbnail.map((o) => ({
      ...o,
      _area: (+o.width || 0) * (+o.height || 0),
    }));
    withArea.sort((a, b) => (a._area || Infinity) - (b._area || Infinity));
    return withArea[0]?.src || null;
  }
  if (typeof thumbnail === "object") {  // se o tipo de thumb eh estritamente um objeto JS
    const entries = Object.entries(thumbnail).filter(
      ([k, v]) => Array.isArray(v) && v.length >= 3
    );
    if (entries.length) {
      // Prefer explicit tiny sizes if present
      const pref = ["tainacan-small", "thumbnail", "tainacan-medium", "medium"]; // pref eh um array ([]) dos tamanhos explicitos
      for (const name of pref) {
        const hit = entries.find(([k]) => k === name);
        if (hit) return hit[1][0];
      }
      // Otherwise, choose by smallest width
      entries.sort((a, b) => (a[1][1] || Infinity) - (b[1][1] || Infinity));
      return entries[0][1][0];
    }
    if (thumbnail.src) return thumbnail.src;
  }
  if (typeof thumbnail === "string") return thumbnail;
  return null;
}

function pickDocUrl(doc, fallback, pageUrl) {
  // Prefer the public item page when available
  if (pageUrl) return pageUrl;
  if (!doc) return fallback || null;
  return (
    doc.url ||
    doc.src ||
    doc.file ||
    (typeof doc === "string" ? doc : fallback || null)
  );
}

function buildSrcSet(thumbnail) {
  if (!thumbnail || typeof thumbnail !== "object") return null;
  const entries = Object.entries(thumbnail)
    .filter(([k, v]) => Array.isArray(v) && v.length >= 3)
    .map(([k, v]) => ({ url: v[0], w: +v[1] || null }))
    .filter((o) => o.url && o.w);
  if (!entries.length) return null;
  entries.sort((a, b) => a.w - b.w);
  return entries.map((o) => `${o.url} ${o.w}w`).join(", ");
}

function pickAlt(thumbnailAlt, title, id) {
  return (thumbnailAlt && thumbnailAlt.trim()) || title || `Item ${id}`;
}

function makeTile({ id, title, thumbUrl, docUrl, thumbSrcSet, thumbnailAlt }) {
  const figure = document.createElement("figure");
  figure.className = "tile";
  const link = document.createElement("a");
  link.href = docUrl || thumbUrl || "#";
  link.target = "_blank";
  const img = document.createElement("img");
  img.loading = "lazy";
  img.decoding = "async";
  img.alt = pickAlt(thumbnailAlt, title, id);
  if (thumbSrcSet) img.srcset = thumbSrcSet;
  img.sizes =
    "(max-width: 639px) 45vw, (max-width: 919px) 30vw, (max-width: 1199px) 22vw, 18vw";
  img.src = thumbUrl || docUrl || "";
  link.appendChild(img);
  const cap = document.createElement("figcaption");
  cap.className = "caption";
  cap.textContent = title || `Item ${id}`;
  figure.append(link, cap);
  return figure;
}

const revealer = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("visible");
        revealer.unobserve(e.target);
      }
    });
  },
  { rootMargin: "60px" }
);

async function fetchPage(page = 1) {
  const url = `${BASE}?perpage=${PER_PAGE}&paged=${page}&fetch_only=${encodeURIComponent(
    FIELDS
  )}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

(async () => {
  try {
    let page = 1,
      count = 0;
    while (true) {
      const response = await fetchPage(page);
      const items = response.items;

      if (!Array.isArray(items) || items.length === 0) {
        break;
      }

      const fieldName = "medium";
      const normalized = items
        .map((it) => {
          const t = it.thumbnail;
          const medium =
            t && typeof t === "object" && Array.isArray(t[fieldName])
              ? t[fieldName][0] // [url, width, height, cropped?, blurhash]
              : null;

          const thumbUrl = medium;
          const docUrl = pickDocUrl(it.document, thumbUrl, it.url);

          return {
            id: it.id,
            title: it.title,
            thumbUrl,
            docUrl,
            thumbnailAlt: it.thumbnail_alt,
          };
        })
        .filter((x) => x.thumbUrl || x.docUrl);

      // const normalized = items.map(it => {
      //   const thumbUrl = pickSmallThumb(it.thumbnail);
      //   const docUrl = pickDocUrl(it.document, thumbUrl, it.url);
      //   const thumbSrcSet = buildSrcSet(it.thumbnail);
      //   return { id: it.id, title: it.title, thumbUrl, docUrl, thumbSrcSet, thumbnailAlt: it.thumbnail_alt };
      // }).filter(x => x.thumbUrl || x.docUrl);
      const frag = document.createDocumentFragment();
      normalized.forEach((info) => {
        const tile = makeTile(info);
        frag.appendChild(tile);
      });
      masonry.appendChild(frag);
      normalized.forEach((_, idx) =>
        revealer.observe(masonry.children[count + idx])
      );
      count += normalized.length;
      if (items.length < PER_PAGE) break;
      page++;
    }
    loader.classList.add("hidden");
    meta.textContent = `${count} itens carregados.`;
  } catch (err) {
    loader.classList.add("hidden");
    console.error(err);
    meta.textContent = "Erro ao carregar a galeria.";
  }
})();
