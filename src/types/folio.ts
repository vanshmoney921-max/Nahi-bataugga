export type PaperTemplate =
  | 'blank'
  | 'ruled'
  | 'narrow'
  | 'dot'
  | 'grid'
  | 'cornell'
  | 'isometric'
  | 'music';

export type PaperColor = 'white' | 'cream' | 'sepia' | 'midnight';

export type ToolType =
  | 'pan'
  | 'fountain'
  | 'ballpoint'
  | 'brush'
  | 'highlighter'
  | 'eraser'
  | 'lasso'
  | 'laser'
  | 'tape'
  | 'shape'
  | 'text';

export type ShapeKind = 'line' | 'arrow' | 'curved-arrow' | 'double-arrow' | 'rectangle' | 'ellipse' | 'triangle';

export type EraserMode = 'stroke' | 'precision';

export type LaserMode = 'dot' | 'short-trail' | 'ribbon' | 'hold';

export type TouchBehavior = 'pan' | 'ignore' | 'draw';

export type BarrelAction = 'eraser' | 'laser' | 'lasso' | 'undo' | 'pan';

export type PressureCurve = 'soft' | 'linear' | 'firm';

export interface StrokePoint {
  x: number;
  y: number;
  p: number; // pressure 0..1
  tx?: number; // tiltX
  ty?: number; // tiltY
  t: number; // timestamp ms
}

export interface Stroke {
  id: string;
  tool: 'fountain' | 'ballpoint' | 'brush' | 'highlighter';
  color: string;
  width: number;
  opacity: number;
  points: StrokePoint[];
  shape?: {
    kind: ShapeKind;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    cx?: number; // optional quadratic curve control point (for curved-arrow)
    cy?: number;
  };
  highlighterBehind?: boolean;
}

export interface TextItem {
  id: string;
  x: number;
  y: number;
  width: number;
  text: string;
  color: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  fontFamily: 'sans' | 'serif' | 'mono' | 'handwriting' | 'cursive' | 'display';
  background?: string;
}

export interface TapeItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  pattern: 'solid' | 'stripe' | 'dots';
  label?: string;
  revealed: boolean;
}

export interface ImageItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
  rotation?: number;
}

export interface StickyNoteItem {
  id: string;
  x: number;
  y: number;
  width: number;
  text: string;
  color: 'yellow' | 'mint' | 'sky' | 'rose';
  collapsed?: boolean;
}

export interface StampItem {
  id: string;
  x: number;
  y: number;
  label: string;
  emoji: string;
  tone: 'amber' | 'emerald' | 'rose' | 'blue' | 'purple' | 'slate';
}

export interface PageData {
  id: string; // `${docId}:${pageNumber}`
  docId: string;
  pageNumber: number; // 1-indexed
  templateOverride?: PaperTemplate;
  colorOverride?: PaperColor;
  strokes: Stroke[];
  texts: TextItem[];
  tapes: TapeItem[];
  images: ImageItem[];
  stickyNotes?: StickyNoteItem[];
  stamps?: StampItem[];
  updatedAt: number;
}

export interface FolioDocument {
  id: string;
  title: string;
  folder: string;
  kind: 'notebook' | 'pdf';
  pageCount: number;
  pageWidth: number; // logical canvas width (e.g. 816 for Letter)
  pageHeight: number; // logical canvas height (e.g. 1056 for Letter)
  template: PaperTemplate;
  paperColor: PaperColor;
  coverColor: string;
  coverAccent: string;
  lastPage: number;
  createdAt: number;
  updatedAt: number;
  tags: string[];
  favorite: boolean;
  pdfBlobId?: string;
  pdfFileName?: string;
  pdfFileSize?: number;
  scratchpadText?: string;
}

export type ScrollDirection = 'vertical' | 'horizontal';

export interface Bookmark {
  id: string;
  docId: string;
  pageNumber: number;
  label: string;
  note?: string;
  color: string;
  createdAt: number;
}

export interface Flashcard {
  id: string;
  docId: string;
  pageNumber: number;
  front: string;
  back: string;
  intervalDays: number;
  ease: number;
  dueAt: number;
  reviews: number;
  createdAt: number;
}

export interface AudioRecording {
  id: string;
  docId: string;
  blobId: string;
  title: string;
  durationSec: number;
  pageNumber: number;
  markers: Array<{ timeSec: number; pageNumber: number; label: string }>;
  createdAt: number;
}

export interface LaserConfig {
  color: string;
  size: number; // 2..28
  glow: number; // 0..100
  opacity: number; // 0.3..1
  mode: LaserMode;
  fadeDurationMs: number; // 200..5000
  showRing: boolean;
  spotlight: boolean;
  spotlightDim: number; // 0.1..0.75
  smoothness?: number; // 0..100 (optional, defaults to 72 for ultra-smooth glide)
  holdBehavior?: 'wipe' | 'keep'; // 'wipe' = brisk tail wipe while holding; 'keep' = stay until lift
}

export interface StylusConfig {
  stylusOnly: boolean; // Palm rejection: block touch from drawing
  touchBehavior: TouchBehavior; // What touch does when stylusOnly is on
  allowMouse: boolean; // Allow desktop mouse to draw
  pressureEnabled: boolean;
  pressureCurve: PressureCurve;
  tiltEnabled: boolean;
  barrelAction: BarrelAction;
  autoShapeSnap: boolean;
  autoConvertShapes?: boolean; // Instant offline auto-convert for arrows, curved arrows & shapes on lift
  twoFingerUndo: boolean;
}

export interface ToolSettings {
  color: string;
  width: number;
  opacity: number;
  inkStabilization?: number; // 0..100 (0 = exact raw handwriting, higher = smoother ink curves)
  quickInkColors?: [string, string, string];
  quickInkSizes?: [number, number, number];
  quickHlColors?: [string, string, string];
  quickHlSizes?: [number, number, number];
  highlighterColor: string;
  highlighterWidth: number;
  highlighterOpacity: number;
  highlighterStraight: boolean;
  eraserMode: EraserMode;
  eraserSize: number;
  eraserHighlighterOnly: boolean;
  shapeKind: ShapeKind;
  tapeColor: string;
  tapePattern: 'solid' | 'stripe' | 'dots';
  tapeHeight: number;
  textColor: string;
  textSize: number;
  textFont: 'sans' | 'serif' | 'mono' | 'handwriting' | 'cursive' | 'display';
}

export interface RulerState {
  visible: boolean;
  x: number;
  y: number;
  angleDeg: number;
  length?: number;
}

export interface BluetoothStylusState {
  supported: boolean;
  connected: boolean;
  connecting: boolean;
  deviceName: string | null;
  batteryLevel: number | null;
  error: string | null;
  lastEventInfo: string | null;
}
