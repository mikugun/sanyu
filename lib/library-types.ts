import type { Article, ContentKind, DailyEdition, SavedState } from './sanyu';

export interface ContentEntry {
  id: string; kind: ContentKind; canonicalId: string; workId: string;
  creator: string; title: string; tags: string[]; genre: string;
  url: string; sha256: string; bytes: number; bookId?: string;
  musicStatus?: 'legacy' | 'candidate' | 'verified';
}
export interface BookEntry { id: string; title: string; author: string; translator?: string; segments: ContentEntry[] }
export interface Catalog { schema: 2; version: string; entries: ContentEntry[]; books: BookEntry[]; qualified: boolean; counts: Record<ContentKind | 'books', number> }
export interface Manifest { schema: 2; version: string; index: string; sha256: string }
export interface Exposure { date: string; kind: ContentKind; canonicalId: string; workId: string; creator: string; serial?: boolean }
export interface Subscription { bookId: string; nextId: string; epoch: number; enabledOn: string }
export interface LibraryState {
  schema: 2; revision: number; saved: SavedState; catalog: Catalog | null;
  queue: DailyEdition[]; snapshots: Record<string, DailyEdition>; exposures: Exposure[];
  subscription: Subscription | null; bookPositions: Record<string, string>;
  serialCache: Record<string, Article>; finishedArticles: Record<string, boolean>;
  counter: number; articleCounter: number; seed: number; lastCheck: number;
  status: string; migrated: boolean;
}
