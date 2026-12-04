declare module 'yt-search' {
  export interface YtSearchAuthor {
    name?: string;
    url?: string;
  }

  export interface YtSearchDuration {
    seconds?: number;
    timestamp?: string;
  }

  export interface YtSearchVideoResult {
    type?: string;
    videoId?: string;
    url?: string;
    title?: string;
    description?: string;
    image?: string;
    thumbnail?: string;
    seconds?: number;
    timestamp?: string;
    duration?: YtSearchDuration;
    ago?: string;
    views?: number;
    author?: YtSearchAuthor;
  }

  export interface YtSearchResponse {
    all?: YtSearchVideoResult[];
    videos?: YtSearchVideoResult[];
    live?: YtSearchVideoResult[];
    playlists?: unknown[];
    lists?: unknown[];
    accounts?: unknown[];
    channels?: unknown[];
  }

  function ytSearch(query: string | { query?: string; search?: string; pages?: number }): Promise<YtSearchResponse>;
  export default ytSearch;
}
