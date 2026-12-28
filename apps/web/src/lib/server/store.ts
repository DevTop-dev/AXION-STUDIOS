export type Doc = Record<string, any>;
export interface Store {
  get<T = Doc>(col: string, id: string): Promise<T | null>;
  /** Equality filters only, so no composite Firestore indexes are needed. */
  list<T = Doc>(col: string, where?: Doc): Promise<T[]>;
  set(col: string, id: string, data: Doc): Promise<void>;
  /** Throws if the document already exists (atomic). */
  create(col: string, id: string, data: Doc): Promise<void>;
  update(col: string, id: string, patch: Doc): Promise<void>;
  increment(col: string, id: string, fields: Record<string, number>): Promise<void>;
  remove(col: string, id: string): Promise<void>;
}
export interface Blobs {
  uploadUrl(path: string, contentType: string): Promise<string>;
  downloadUrl(path: string): Promise<string>;
  size(path: string): Promise<number | null>;
  removePrefix(prefix: string): Promise<void>;
}
