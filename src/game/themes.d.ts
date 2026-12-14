import type { Material } from 'three';
export declare const PATTERN_IDS: Record<string, number>;
export declare function installPiecePattern(mat: Material): void;
export declare function setPiecePattern(mat: Material, pattern?: unknown): void;
export declare function getBoardThemeMaterials(theme: string): { light: Material[]; dark: Material[]; frame: Material } | null;
export declare function boardThumbnail(theme: string): string | null;
