export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  coverPreview?: string | null;
  coverInfo?: string | null;
  coverUrl?: string | null;
  coverFilename?: string | null;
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
  guideVideo?: string;
  gridDarkness?: number;
  /** 'open': any valid email can enter (and is logged); 'restricted': only authorized emails */
  accessMode: 'open' | 'restricted';
  welcomeMessage: string;
}

export interface HomeBanner {
  kiwiId?:string;
  coverInfo?:string;
  tiny?: string;
  imageUrl: string | null;
  title: string;
  subtitle: string;
  ctaLabel: string;
}

export interface StoreProduct {
  kiwiId?:string;
  coverInfo?:string;
  id: string;
  title: string;
  description: string;
  priceLabel: string;
  coverUrl: string | null;
  postCta?: string;
  videoFile?: string;
  salesUrl: string;
  accessType: 'link' | 'category';
  accessUrl: string;
  linkedCategoryId: string | null;
  webhookSecret: string;
  unlockedEmails: string[];
  active: boolean;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClientProduct {
  tiny?: string;
  id: string;
  title: string;
  description: string;
  priceLabel: string;
  coverUrl: string | null;
  postCta?: string;
  videoFile?: string;
  salesUrl: string;
  accessType: 'link' | 'category';
  accessUrl?: string;
  linkedCategoryId?: string | null;
  unlocked: boolean;
  order: number;
}

export interface WebhookLog {
  id: string;
  productId: string;
  productTitle: string;
  email: string;
  action: 'grant' | 'revoke';
  sourceEvent: string;
  createdAt: string;
}

export interface AdminStats {
  totalStickers: number;
  totalCategories: number;
  totalCopies: number;
  totalClients: number;
  authorizedClients: number;
  totalProducts: number;
}

export interface CatalogResponse {
  categories: Category[];
  stickers: Sticker[];
  settings: AppSettings;
  homeBanner: HomeBanner;
  products: ClientProduct[];
}

export interface AdminOverviewResponse {
  categories: Category[];
  stickers: Sticker[];
  clients: ClientAccess[];
  settings: AppSettings;
  homeBanner: HomeBanner;
  products: StoreProduct[];
  webhookLogs: WebhookLog[];
  stats: AdminStats;
}
