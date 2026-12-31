export const SITE_URL = "https://caminoasenior.angelchavez.dev";
export const SITE_NAME = "Camino a Senior";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-image.png`;

export const resolveOgImageUrl = (image?: string): string => {
  if (!image) return DEFAULT_OG_IMAGE;
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }

  if (
    (image.startsWith("/images/design-patterns/") ||
      image.startsWith("/images/case-studies/") ||
      image.startsWith("/images/software-architectures/")) &&
    image.endsWith(".svg")
  ) {
    const pngRel = image.slice("/images/".length).replace(/\.svg$/, ".png");
    return `${SITE_URL}/og/${pngRel}`;
  }

  // Social networks (X, LinkedIn, WhatsApp, Discord) do not render SVG og:image
  if (image.endsWith(".svg")) {
    return DEFAULT_OG_IMAGE;
  }

  return `${SITE_URL}${image.startsWith("/") ? image : `/${image}`}`;
};

export const formatSeoTitle = (
  rawTitle: string,
  suffix = ` — ${SITE_NAME}`
): string => {
  const clean = rawTitle.trim();
  if (clean.length + suffix.length <= 65) {
    return `${clean}${suffix}`;
  }
  if (clean.length <= 65) {
    return clean;
  }
  const truncated = clean.slice(0, 62).replace(/\s+\S*$/, "");
  return `${truncated}…`;
};
