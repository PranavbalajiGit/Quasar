export const CONTENT_TYPES = [
  "news",
  "papers",
  "models",
  "repositories",
  "datasets",
  "tools",
] as const;

export type ContentType = (typeof CONTENT_TYPES)[number];

export const CONTENT_TYPE_LABELS: Record<ContentType, string> = {
  news: "News",
  papers: "Papers",
  models: "Models",
  repositories: "Repositories",
  datasets: "Datasets",
  tools: "Tools",
};

export type UserRole = "admin" | "user";

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

export interface Source {
  id: string;
  key: string;
  name: string;
  source_type: "api" | "rss" | "atom";
  base_url: string | null;
  feed_url: string | null;
  is_enabled: number;
  poll_interval_minutes: number;
  priority: number;
  last_attempted_at: string | null;
  last_success_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface Topic {
  id: string;
  slug: string;
  name: string;
  description: string | null;
}

export interface Developer {
  id: string;
  name: string;
  role_title: string;
  bio: string;
  linkedin_url: string;
  sort_order: number;
  has_photo: boolean;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface FeedItem {
  id: string;
  source_id: string | null;
  source_key: string | null;
  source_name: string | null;
  external_id: string | null;
  canonical_url: string;
  original_url: string;
  title: string;
  summary: string;
  content_excerpt: string | null;
  content_type: ContentType;
  author: string | null;
  organization: string | null;
  image_url: string | null;
  published_at: string;
  first_seen_at: string;
  relevance_score: number;
  summary_status: "source" | "llm" | "excerpt" | "none";
  summary_model: string | null;
  metadata: Record<string, unknown>;
  is_read: number;
  is_bookmarked: number;
  topics: Topic[];
}

export interface FeedFilters {
  types: ContentType[];
  sourceKeys: string[];
  topicSlugs: string[];
  dateRange: "today" | "7d" | "30d" | "all" | "custom";
  from?: string;
  to?: string;
  readState: "all" | "unread" | "read";
  query: string;
  bookmarkedOnly: boolean;
  minRelevance: number;
  sort: "latest" | "top";
  page: number;
  pageSize: number;
}

export interface FeedResult {
  items: FeedItem[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface UserPreferences {
  preferred_content_types: ContentType[];
  preferred_topic_ids: string[];
  muted_topic_ids: string[];
  muted_source_ids: string[];
  default_sort: "latest" | "top";
  hide_muted: boolean;
}

export interface IngestionRun {
  id: string;
  started_at: string;
  finished_at: string | null;
  status: "running" | "success" | "partial" | "failed";
  triggered_by: string;
  items_created: number;
  items_updated: number;
  items_skipped: number;
  error_count: number;
  error_summary: string | null;
}

export interface SourceRunLog {
  id: string;
  ingestion_run_id: string;
  source_id: string | null;
  source_key: string;
  status: "success" | "partial" | "failed" | "skipped";
  items_fetched: number;
  items_created: number;
  items_updated: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface NormalizedItem {
  sourceKey: string;
  externalId: string | null;
  canonicalUrl: string;
  originalUrl: string;
  title: string;
  summary: string;
  contentExcerpt?: string | null;
  contentType: ContentType;
  author?: string | null;
  organization?: string | null;
  imageUrl?: string | null;
  publishedAt: Date | string;
  metadata?: Record<string, unknown>;
  topicSlugs?: string[];
  summaryStatus?: "source" | "llm" | "excerpt" | "none";
  relevanceHint?: number;
}
