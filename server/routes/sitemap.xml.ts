const SITE_URL = "https://caminoasenior.angelchavez.dev";

interface SitemapEntry {
  basePath: string;
  lastmod?: string;
  changefreq: "weekly" | "monthly";
  priority: string;
  hasEn: boolean;
  hasEs: boolean;
}

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const buildUrl = (locale: "en" | "es", basePath: string): string => {
  if (basePath === "/") {
    return locale === "es" ? `${SITE_URL}/es` : `${SITE_URL}/`;
  }
  return locale === "es"
    ? `${SITE_URL}/es${basePath}`
    : `${SITE_URL}${basePath}`;
};

const toIsoDate = (raw?: string | Date): string | undefined => {
  if (!raw) return undefined;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
};

export default defineEventHandler(async (event) => {
  const rows = await queryCollection(event, "content")
    .where("draft", "=", false)
    .select("path", "locale", "date")
    .all();

  const entries = new Map<string, SitemapEntry>();

  const staticPages: Array<{ basePath: string; priority: string }> = [
    { basePath: "/", priority: "1.0" },
    { basePath: "/articles", priority: "0.9" },
    { basePath: "/categories", priority: "0.9" },
    { basePath: "/reading-lists", priority: "0.9" },
    { basePath: "/articles/design-patterns", priority: "0.85" },
    { basePath: "/articles/design-patterns/creational", priority: "0.8" },
    { basePath: "/articles/design-patterns/structural", priority: "0.8" },
    { basePath: "/articles/design-patterns/behavioral", priority: "0.8" },
    { basePath: "/articles/case-studies", priority: "0.85" },
  ];

  const today = new Date().toISOString().slice(0, 10);
  for (const page of staticPages) {
    entries.set(page.basePath, {
      basePath: page.basePath,
      lastmod: today,
      changefreq: "weekly",
      priority: page.priority,
      hasEn: true,
      hasEs: true,
    });
  }

  for (const row of rows) {
    const rawPath = String(row.path ?? "");
    const stripped = rawPath.replace(/^\/[a-z]{2}(?:-[A-Z]{2})?\//, "/");
    const basePath = `/articles${stripped}`;
    const loc = row.locale === "es" ? "es" : "en";
    const lastmod = toIsoDate(row.date as string | Date | undefined);

    const existing = entries.get(basePath);
    if (existing) {
      if (loc === "en") existing.hasEn = true;
      if (loc === "es") existing.hasEs = true;
      if (lastmod && (!existing.lastmod || lastmod > existing.lastmod)) {
        existing.lastmod = lastmod;
      }
    } else {
      entries.set(basePath, {
        basePath,
        lastmod,
        changefreq: "monthly",
        priority: "0.8",
        hasEn: loc === "en",
        hasEs: loc === "es",
      });
    }
  }

  const urlNodes: string[] = [];

  for (const entry of entries.values()) {
    const locales: Array<"en" | "es"> = [];
    if (entry.hasEn) locales.push("en");
    if (entry.hasEs) locales.push("es");

    const enHref = entry.hasEn ? buildUrl("en", entry.basePath) : undefined;
    const esHref = entry.hasEs ? buildUrl("es", entry.basePath) : undefined;

    for (const loc of locales) {
      const locUrl = buildUrl(loc, entry.basePath);
      const alternates: string[] = [];
      if (enHref) {
        alternates.push(
          `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enHref)}" />`
        );
      }
      if (esHref) {
        alternates.push(
          `    <xhtml:link rel="alternate" hreflang="es" href="${escapeXml(esHref)}" />`
        );
      }
      if (enHref || esHref) {
        alternates.push(
          `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(enHref ?? esHref!)}" />`
        );
      }

      urlNodes.push(
        [
          "  <url>",
          `    <loc>${escapeXml(locUrl)}</loc>`,
          ...(entry.lastmod ? [`    <lastmod>${entry.lastmod}</lastmod>`] : []),
          `    <changefreq>${entry.changefreq}</changefreq>`,
          `    <priority>${entry.priority}</priority>`,
          ...alternates,
          "  </url>",
        ].join("\n")
      );
    }
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...urlNodes,
    "</urlset>",
  ].join("\n");

  setHeader(event, "Content-Type", "application/xml; charset=utf-8");
  setHeader(event, "Cache-Control", "public, max-age=3600");
  return xml;
});
