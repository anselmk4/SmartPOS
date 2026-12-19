export type LandingChapterId =
  | "hero"
  | "showcase"
  | "offline"
  | "debts"
  | "multistore"
  | "mobile-money"
  | "types"
  | "pricing"
  | "hardware"
  | "faq"
  | "cta";

export interface DynamicImageAsset {
  id: string;
  chapter: LandingChapterId;
  src: string;
  alt: string;
  /** 3D stage position [x, y, z] when this chapter is active */
  position: [number, number, number];
  /** 3D stage rotation [rx, ry, rz] in radians */
  rotation: [number, number, number];
  /** Aspect ratio width / height */
  aspect: number;
  /** Accent color for frame rim glow */
  accentColor: string;
}

export interface WorkflowVideoAsset {
  id: string;
  chapter: LandingChapterId;
  /** Primary MP4 source (placed in public/videos/) */
  src: string;
  /** Optional WebM source for smaller bandwidth */
  webmSrc?: string;
  /** High-resolution poster & fallback image */
  poster: string;
  alt: string;
}

/**
 * Dynamic images from /public/images/ mapped to 3D scrolling chapters.
 */
export const LANDING_3D_IMAGES: DynamicImageAsset[] = [
  {
    id: "hero-smartpos",
    chapter: "hero",
    src: "/images/hero-smartpos.jpg",
    alt: "Kuettu Global POS Smart Terminal",
    position: [3.2, 0.35, -1.8],
    rotation: [0.06, -0.32, 0.02],
    aspect: 16 / 10,
    accentColor: "#2563eb",
  },
  {
    id: "showcase-stock",
    chapter: "showcase",
    src: "/images/guide/guide_step1_stock.jpg",
    alt: "Gestion des stocks et inventaire en direct",
    position: [-3.3, -0.15, -1.6],
    rotation: [-0.04, 0.34, -0.02],
    aspect: 16 / 10,
    accentColor: "#0ea5e9",
  },
  {
    id: "offline-pos",
    chapter: "offline",
    src: "/images/offline-pos.jpg",
    alt: "Encaissement tactile sans coupure réseau sur tablette",
    position: [3.4, 0.2, -1.5],
    rotation: [0.04, -0.35, 0.01],
    aspect: 16 / 10,
    accentColor: "#10b981",
  },
  {
    id: "whatsapp-debt",
    chapter: "debts",
    src: "/images/whatsapp-debt.jpg",
    alt: "Commerçant effectuant une relance de dette par WhatsApp",
    position: [-3.35, 0.1, -1.5],
    rotation: [0.03, 0.32, -0.02],
    aspect: 16 / 10,
    accentColor: "#f43f5e",
  },
  {
    id: "multi-store",
    chapter: "multistore",
    src: "/images/multi-store.jpg",
    alt: "Gérant supervisant son réseau de boutiques et dépôts",
    position: [3.35, -0.1, -1.6],
    rotation: [-0.04, -0.3, 0.02],
    aspect: 16 / 10,
    accentColor: "#6366f1",
  },
  {
    id: "mobile-money",
    chapter: "mobile-money",
    src: "/images/mobile-money.jpg",
    alt: "Paiement Mobile Money M-Pesa au comptoir d'une boutique",
    position: [-3.3, 0.2, -1.5],
    rotation: [0.04, 0.32, 0.01],
    aspect: 16 / 10,
    accentColor: "#0284c7",
  },
  {
    id: "merchant-pos",
    chapter: "hardware",
    src: "/images/african_merchant_pos.jpg",
    alt: "Équipement de caisse compatible Kuettu Global POS",
    position: [3.2, 0.15, -1.8],
    rotation: [0.05, -0.28, 0.0],
    aspect: 16 / 10,
    accentColor: "#10b981",
  },
];

/**
 * Workflow video sequences illustrating POS checkout, stock, debts, multi-store, and Mobile Money.
 * Falls back gracefully to high-resolution poster images when MP4/WebM files are loading or absent.
 */
export const WORKFLOW_VIDEOS: Record<string, WorkflowVideoAsset> = {
  posCheckout: {
    id: "pos-checkout",
    chapter: "showcase",
    src: "/videos/pos-checkout.mp4",
    webmSrc: "/videos/pos-checkout.webm",
    poster: "/images/hero-smartpos.jpg",
    alt: "Encaissement tactile Kuettu Global POS",
  },
  stockManagement: {
    id: "stock-management",
    chapter: "showcase",
    src: "/videos/stock-management.mp4",
    webmSrc: "/videos/stock-management.webm",
    poster: "/images/guide/guide_step1_stock.jpg",
    alt: "Gestion des stocks et mouvements d'inventaire",
  },
  offlinePos: {
    id: "offline-pos",
    chapter: "offline",
    src: "/videos/offline-pos.mp4",
    webmSrc: "/videos/offline-pos.webm",
    poster: "/images/offline-pos.jpg",
    alt: "Encaissement tactile sans coupure réseau sur tablette",
  },
  debtsWhatsapp: {
    id: "debts-whatsapp",
    chapter: "debts",
    src: "/videos/debts-whatsapp.mp4",
    webmSrc: "/videos/debts-whatsapp.webm",
    poster: "/images/whatsapp-debt.jpg",
    alt: "Commerçant effectuant une relance de dette par WhatsApp",
  },
  multiStore: {
    id: "multi-store",
    chapter: "multistore",
    src: "/videos/multi-store.mp4",
    webmSrc: "/videos/multi-store.webm",
    poster: "/images/multi-store.jpg",
    alt: "Gérant supervisant son réseau de boutiques et dépôts",
  },
  mobileMoney: {
    id: "mobile-money",
    chapter: "mobile-money",
    src: "/videos/mobile-money.mp4",
    webmSrc: "/videos/mobile-money.webm",
    poster: "/images/mobile-money.jpg",
    alt: "Paiement Mobile Money M-Pesa au comptoir d'une boutique",
  },
};
