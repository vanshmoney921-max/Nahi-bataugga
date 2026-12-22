export type VisualType =
  | 'mindmap'
  | 'flowchart'
  | 'bar'
  | 'pie'
  | 'line'
  | 'concept-map'
  | 'hierarchical'
  | 'timeline'
  | 'comparison'
  | 'infographic';

export interface VisualOption {
  id: VisualType;
  label: string;
  shortDesc: string;
  numericOnly?: boolean;
}

export const VISUAL_OPTIONS: VisualOption[] = [
  { id: 'mindmap', label: 'Mind Map', shortDesc: 'Interactive central topic & branches' },
  { id: 'flowchart', label: 'Flowchart', shortDesc: 'Step-by-step process & decisions' },
  { id: 'bar', label: 'Bar Chart', shortDesc: 'Compare real numerical values', numericOnly: true },
  { id: 'pie', label: 'Pie Chart', shortDesc: 'Proportions from real numbers', numericOnly: true },
  { id: 'line', label: 'Line Graph', shortDesc: 'Trends across ordered figures', numericOnly: true },
  { id: 'concept-map', label: 'Concept Map', shortDesc: 'Concepts linked by relationships' },
  { id: 'hierarchical', label: 'Hierarchical Diagram', shortDesc: 'Top-down structured tree' },
  { id: 'timeline', label: 'Timeline', shortDesc: 'Chronological events & stages' },
  { id: 'comparison', label: 'Comparison Chart', shortDesc: 'Side-by-side differences matrix' },
  { id: 'infographic', label: 'Infographic', shortDesc: 'Visual executive summary poster' },
];

export type MindMapNodeType = 'central' | 'main' | 'sub' | 'detail' | 'example' | 'related';

export interface MindMapNode {
  id: string;
  label: string;
  type: MindMapNodeType;
  note?: string;
  color?: string;
  children?: MindMapNode[];
}

export interface AISummary {
  overallSummary: string;
  mainTopic: string;
  importantHeadings: string[];
  keyConcepts: Array<{ term: string; definition: string; detail?: string }>;
  supportingPoints: string[];
  factsAndFigures: string[];
  relationships: Array<{ from: string; to: string; label: string }>;
  conclusions: string[];
  keyTakeaways: string[];
}

export interface AIChartAnalysis {
  hasNumericData: boolean;
  numericEvidence: string;
  recommendedVisual: VisualType;
  suggestionReason: string;
  chartTitle: string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  numericSeries: Array<{
    label: string;
    value: number;
    unit?: string;
    sourceNote?: string;
  }>;
  flowchartSteps: Array<{
    id: string;
    title: string;
    detail?: string;
    kind: 'start' | 'step' | 'decision' | 'end';
  }>;
  timelineEvents: Array<{
    marker: string;
    title: string;
    detail?: string;
  }>;
  comparisonRows: Array<{
    aspect: string;
    itemA: string;
    itemB: string;
  }>;
  comparisonHeaders?: string[];
  infographicBlocks: Array<{
    number: string;
    heading: string;
    body: string;
  }>;
}

export interface AITransformResult {
  summary: AISummary;
  mindMap: MindMapNode;
  chartAnalysis: AIChartAnalysis;
}

export type ContentUnitKind = 'heading' | 'subheading' | 'paragraph' | 'bullet' | 'bookmark' | 'flashcard' | 'sticky' | 'scratchpad';

export interface SelectableUnit {
  id: string;
  docId: string;
  docTitle: string;
  pageNumber: number; // 0 = doc-level (scratchpad / card without page)
  kind: ContentUnitKind;
  text: string;
  headingContext?: string;
}

export interface SelectablePage {
  docId: string;
  docTitle: string;
  pageNumber: number;
  units: SelectableUnit[];
}

export interface SelectableDocument {
  docId: string;
  title: string;
  folder: string;
  kind: 'notebook' | 'pdf';
  pages: SelectablePage[];
  totalUnits: number;
}

export interface HighlightSnippet {
  id: string;
  docId: string;
  docTitle: string;
  pageNumber: number;
  text: string;
  createdAt: number;
}

export interface SelectionPayload {
  notesCount: number;
  pagesCount: number;
  paragraphsCount: number;
  headingsCount: number;
  bulletsCount: number;
  highlightsCount: number;
  totalItems: number;
  wordCount: number;
  selectedHeadings: string[];
  selectedDocTitles: string[];
  compiledText: string;
  previewText: string;
}

export const MIND_MAP_COLORS = [
  '#7C3AED', // Royal Violet
  '#6366F1', // Soft Indigo
  '#9333EA', // Orchid Purple
  '#0D9488', // Teal
  '#D97706', // Amber
  '#2563EB', // Blue
  '#DB2777', // Rose
  '#475569', // Slate
];
