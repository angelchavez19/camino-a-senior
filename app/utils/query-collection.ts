import type { ContentCollectionItem } from "@nuxt/content";

import type { LocaleT } from "~/types";
import type { SlugT } from "~/types/slug";

export interface PostSummary {
  id: string;
  title: string;
  date: Date | string;
  description?: string;
  path: string;
  image?: string;
  category?: string;
  subcategory?: string;
  order?: number;
  difficulty?: "beginner" | "intermediate" | "advanced";
  tags?: string[];
}

export interface AdjacentPosts {
  prev: PostSummary | null;
  next: PostSummary | null;
}

export const stripLocaleFromPath = (path: string): string => {
  return path.replace(/^\/[a-z]{2}(?:-[A-Z]{2})?\//, "/");
};

const sortPostsForReading = (posts: PostSummary[]): PostSummary[] => {
  return [...posts].sort((a, b) => {
    const orderA = a.order ?? Number.MAX_SAFE_INTEGER;
    const orderB = b.order ?? Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });
};

export const getOnePostBySlug = async (
  slugParam: SlugT,
  locale: LocaleT
): Promise<ContentCollectionItem | undefined> => {
  const slug = Array.isArray(slugParam) ? slugParam.join("/") : slugParam;

  if (!slug) return;

  const post = await queryCollection("content")
    .path(`/${locale}/${slug}`)
    .first();

  if (post === null) return;

  return post;
};

export const getAllInfoPosts = async (
  locale: LocaleT
): Promise<PostSummary[]> => {
  const rows = await queryCollection("content")
    .where("locale", "=", locale)
    .where("draft", "=", false)
    .select(
      "id",
      "title",
      "date",
      "description",
      "path",
      "image",
      "category",
      "subcategory",
      "order",
      "difficulty",
      "tags"
    )
    .order("date", "DESC")
    .all();

  return rows as PostSummary[];
};

export const getPostsByPathPrefix = async (
  slugParam: SlugT,
  locale: LocaleT
): Promise<PostSummary[]> => {
  const slug = Array.isArray(slugParam) ? slugParam.join("/") : slugParam;
  if (!slug) return [];

  const prefix = `/${locale}/${slug}/`;
  const all = await getAllInfoPosts(locale);
  const matching = all.filter((post) => post.path.startsWith(prefix));

  return sortPostsForReading(matching);
};

export const getAdjacentPosts = async (
  locale: LocaleT,
  category: string | undefined,
  currentPath: string
): Promise<AdjacentPosts> => {
  if (!category) return { prev: null, next: null };

  const all = await getAllInfoPosts(locale);
  const inCategory = sortPostsForReading(
    all.filter((post) => post.category === category)
  );
  const idx = inCategory.findIndex((post) => post.path === currentPath);

  if (idx === -1) return { prev: null, next: null };

  return {
    prev: idx > 0 ? (inCategory[idx - 1] ?? null) : null,
    next: idx < inCategory.length - 1 ? (inCategory[idx + 1] ?? null) : null,
  };
};
