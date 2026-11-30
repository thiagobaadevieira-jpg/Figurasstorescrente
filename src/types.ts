export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface Sticker {
  id: string;
  categoryId: string;
  title: string;
  /** 'upload' for PNG files uploaded via admin, 'preset' for curated starter PNG stickers */
  kind: 'upload' | 'preset';
  /** Relative URL like /uploads/xxx.png for uploaded stickers */
  imageUrl?: string;
  /** Preset identifier for curated starter PNG stickers rendered to real PNG */
  presetKey?: string;
  /** File size in bytes when uploaded */
  fileSize?: number;
  /** Number of times copied by clients */
  copyCount: number;
  /** Suggested backdrop tone for crisp readability ('dark' | 'light') */
  recommendedBackdrop?: 'dark' | 'light';
  createdAt: string;
}

export interface ClientAccess {
  id: string;
  email: string;
  authorized: boolean;
  accessCount: number;
  lastAccessAt: string | null;
  createdAt: string;
}

export interface AppSettings {
  /** 'open': any valid email can enter (and is logged); 'restricted': only authorized emails */
  accessMode: 'open' | 'restricted';
  welcomeMessage: string;
}

export interface AdminStats {
  totalStickers: number;
  totalCategories: number;
  totalCopies: number;
  totalClients: number;
  authorizedClients: number;
}

export interface CatalogResponse {
  categories: Category[];
  stickers: Sticker[];
  settings: AppSettings;
}

export interface AdminOverviewResponse {
  categories: Category[];
  stickers: Sticker[];
  clients: ClientAccess[];
  settings: AppSettings;
  stats: AdminStats;
}
