import {
  listDocuments,
  saveBookmark,
  saveDocument,
  saveFlashcard,
  savePage,
} from '../db/storage';
import type { FolioDocument, PageData, Stroke } from '../types/folio';

const SEED_FLAG = 'folio_seeded_v1';

function waveStroke(
  id: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width: number,
  tool: Stroke['tool'] = 'fountain',
  opacity = 1
): Stroke {
  const pts = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push({
      x: x1 + (x2 - x1) * t,
      y: y1 + (y2 - y1) * t + Math.sin(t * Math.PI * 2) * 1.4,
      p: 0.45 + Math.sin(t * Math.PI) * 0.35,
      t: i * 16,
    });
  }
  return { id, tool, color, width, opacity, points: pts };
}

export async function seedInitialLibrary(): Promise<void> {
  if (localStorage.getItem(SEED_FLAG)) return;
  const existing = await listDocuments();
  if (existing.length > 0) {
    localStorage.setItem(SEED_FLAG, '1');
    return;
  }

  const now = Date.now();

  // 1. Flagship 1,000-Page Organic Chemistry Compendium (proves zero-lag virtualization!)
  const chemDoc: FolioDocument = {
    id: 'doc_orgchem_1000',
    title: 'Organic Chemistry II — Complete Notes',
    folder: 'Chemistry',
    kind: 'notebook',
    pageCount: 1000,
    pageWidth: 816,
    pageHeight: 1056,
    template: 'cornell',
    paperColor: 'white',
    coverColor: '#1E3A5F',
    coverAccent: '#60A5FA',
    lastPage: 1,
    createdAt: now - 86400000 * 6,
    updatedAt: now - 1000 * 60 * 12,
    tags: ['Mechanisms', 'Midterm', '1000 Pages'],
    favorite: true,
    scratchpadText: 'Key reagents to memorize:\n- PCC: primary alcohol -> aldehyde\n- LiAlH4: strong reducing agent (esters, carboxylic acids)\n- NaBH4: selective (aldehydes, ketones only)\n- Swern: mild oxidation without Cr waste',
  };

  const chemPage1: PageData = {
    id: `${chemDoc.id}:1`,
    docId: chemDoc.id,
    pageNumber: 1,
    strokes: [
      waveStroke('cs1', 236, 152, 540, 152, '#FACC15', 22, 'highlighter', 0.42),
      waveStroke('cs2', 240, 318, 495, 318, '#60A5FA', 20, 'highlighter', 0.35),
      {
        id: 'cs3',
        tool: 'fountain',
        color: '#2563EB',
        width: 2.5,
        opacity: 1,
        points: [],
        shape: { kind: 'rectangle', x1: 244, y1: 356, x2: 728, y2: 472 },
      },
      {
        id: 'cs4',
        tool: 'fountain',
        color: '#0F172A',
        width: 2.2,
        opacity: 1,
        points: [],
        shape: { kind: 'arrow', x1: 420, y1: 416, x2: 520, y2: 416 },
      },
      {
        id: 'cs5',
        tool: 'fountain',
        color: '#DC2626',
        width: 2,
        opacity: 1,
        points: [],
        shape: { kind: 'ellipse', x1: 42, y1: 210, x2: 186, y2: 264 },
      },
    ],
    texts: [
      {
        id: 'ct1',
        x: 34,
        y: 34,
        width: 440,
        text: 'Chapter 14: Nucleophilic Substitution (SN1 vs SN2)',
        color: '#0F172A',
        fontSize: 20,
        bold: true,
        italic: false,
        fontFamily: 'serif',
      },
      {
        id: 'ct2',
        x: 685,
        y: 38,
        width: 100,
        text: 'Page 1 / 1,000',
        color: '#64748B',
        fontSize: 12,
        bold: false,
        italic: false,
        fontFamily: 'mono',
      },
      {
        id: 'ct3',
        x: 44,
        y: 224,
        width: 150,
        text: 'Exam Focus',
        color: '#DC2626',
        fontSize: 14,
        bold: true,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct4',
        x: 42,
        y: 310,
        width: 162,
        text: 'Why does SN2 invert stereochemistry?',
        color: '#334155',
        fontSize: 13,
        bold: false,
        italic: true,
        fontFamily: 'serif',
      },
      {
        id: 'ct5',
        x: 240,
        y: 138,
        width: 520,
        text: '1. SN2 Mechanism — Bimolecular, Concerted',
        color: '#0F172A',
        fontSize: 18,
        bold: true,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct6',
        x: 240,
        y: 184,
        width: 530,
        text: 'Rate law:  Rate = k [Substrate][Nucleophile]\nBackside attack produces Walden inversion at chiral center.\nFavored by: methyl > 1° > 2° substrates, polar aprotic solvents (DMSO, acetone, DMF).',
        color: '#1E293B',
        fontSize: 14,
        bold: false,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct7',
        x: 240,
        y: 304,
        width: 520,
        text: '2. SN1 Mechanism — Unimolecular, Carbocation',
        color: '#0F172A',
        fontSize: 18,
        bold: true,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct8',
        x: 266,
        y: 404,
        width: 145,
        text: '(CH3)3C—Br',
        color: '#0F172A',
        fontSize: 16,
        bold: true,
        italic: false,
        fontFamily: 'mono',
      },
      {
        id: 'ct9',
        x: 540,
        y: 404,
        width: 165,
        text: '(CH3)3C+  +  Br-',
        color: '#2563EB',
        fontSize: 16,
        bold: true,
        italic: false,
        fontFamily: 'mono',
      },
      {
        id: 'ct10',
        x: 240,
        y: 506,
        width: 530,
        text: 'Step 1 (RDS): Slow loss of leaving group forms planar sp2 carbocation.\nStep 2: Fast nucleophilic attack from either face yields a racemic mixture.',
        color: '#1E293B',
        fontSize: 14,
        bold: false,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct11',
        x: 240,
        y: 610,
        width: 520,
        text: 'Try the Laser Pointer (press L) or tap the Study Tape below to quiz yourself.\nScroll the scrubber bar at the bottom to jump directly to page 500 or 1,000.',
        color: '#475569',
        fontSize: 13,
        bold: false,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct12',
        x: 244,
        y: 702,
        width: 480,
        text: 'Rate-limiting solvent for SN1:  Polar protic (H2O, EtOH, MeOH)',
        color: '#0F172A',
        fontSize: 15,
        bold: true,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct13',
        x: 244,
        y: 762,
        width: 480,
        text: 'Rate-limiting solvent for SN2:  Polar aprotic (DMSO, DMF, CH3CN)',
        color: '#0F172A',
        fontSize: 15,
        bold: true,
        italic: false,
        fontFamily: 'sans',
      },
      {
        id: 'ct14',
        x: 42,
        y: 904,
        width: 720,
        text: 'Summary: SN2 prefers unhindered substrates and strong nucleophiles in aprotic solvents. SN1 proceeds via the most stable carbocation intermediate in protic solvents.',
        color: '#1E293B',
        fontSize: 13,
        bold: false,
        italic: false,
        fontFamily: 'serif',
      },
    ],
    tapes: [
      {
        id: 'tape1',
        x: 472,
        y: 694,
        width: 248,
        height: 36,
        color: '#2563EB',
        pattern: 'stripe',
        label: 'Tap to reveal SN1 solvent',
        revealed: false,
      },
      {
        id: 'tape2',
        x: 472,
        y: 754,
        width: 266,
        height: 36,
        color: '#0F766E',
        pattern: 'dots',
        label: 'Tap to reveal SN2 solvent',
        revealed: false,
      },
    ],
    images: [],
    updatedAt: now,
  };

  // Sample deep pages in the 1,000-page notebook to demonstrate instant navigation
  const chemPage500: PageData = {
    id: `${chemDoc.id}:500`,
    docId: chemDoc.id,
    pageNumber: 500,
    templateOverride: 'grid',
    strokes: [
      waveStroke('cs500_1', 80, 140, 440, 140, '#34D399', 22, 'highlighter', 0.4),
    ],
    texts: [
      {
        id: 'ct500_1',
        x: 80,
        y: 125,
        width: 580,
        text: 'Midpoint Reference — Page 500 of 1,000',
        color: '#0F172A',
        fontSize: 22,
        bold: true,
        italic: false,
        fontFamily: 'serif',
      },
      {
        id: 'ct500_2',
        x: 80,
        y: 185,
        width: 620,
        text: 'Diels-Alder [4+2] Cycloaddition\n• Concerted pericyclic reaction forming a 6-membered ring.\n• Diene must adopt the s-cis conformation.\n• Endo product is kinetically favored due to secondary orbital overlap.',
        color: '#1E293B',
        fontSize: 15,
        bold: false,
        italic: false,
        fontFamily: 'sans',
      },
    ],
    tapes: [],
    images: [],
    updatedAt: now,
  };

  const chemPage1000: PageData = {
    id: `${chemDoc.id}:1000`,
    docId: chemDoc.id,
    pageNumber: 1000,
    templateOverride: 'dot',
    strokes: [
      {
        id: 'cs1000_1',
        tool: 'fountain',
        color: '#2563EB',
        width: 2.5,
        opacity: 1,
        points: [],
        shape: { kind: 'rectangle', x1: 72, y1: 112, x2: 744, y2: 240 },
      },
    ],
    texts: [
      {
        id: 'ct1000_1',
        x: 96,
        y: 136,
        width: 600,
        text: 'Final Appendix — Page 1,000',
        color: '#0F172A',
        fontSize: 24,
        bold: true,
        italic: false,
        fontFamily: 'serif',
      },
      {
        id: 'ct1000_2',
        x: 96,
        y: 180,
        width: 600,
        text: 'All 1,000 pages are indexed lazily in local IndexedDB — zero upfront lag, instant scrubber jumps, and constant memory usage.',
        color: '#475569',
        fontSize: 14,
        bold: false,
        italic: false,
        fontFamily: 'sans',
      },
    ],
    tapes: [],
    images: [],
    updatedAt: now,
  };

  // 2. Linear Algebra Notebook (120 pages, Quad Grid, Archival Cream)
  const mathDoc: FolioDocument = {
    id: 'doc_linalg_120',
    title: 'Linear Algebra & Eigenvalues',
    folder: 'Mathematics',
    kind: 'notebook',
    pageCount: 120,
    pageWidth: 816,
    pageHeight: 1056,
    template: 'grid',
    paperColor: 'cream',
    coverColor: '#14532D',
    coverAccent: '#86EFAC',
    lastPage: 1,
    createdAt: now - 86400000 * 14,
    updatedAt: now - 1000 * 60 * 95,
    tags: ['Matrices', 'Proofs'],
    favorite: true,
  };

  const mathPage1: PageData = {
    id: `${mathDoc.id}:1`,
    docId: mathDoc.id,
    pageNumber: 1,
    strokes: [
      {
        id: 'ms1',
        tool: 'ballpoint',
        color: '#14532D',
        width: 2.2,
        opacity: 1,
        points: [],
        shape: { kind: 'arrow', x1: 120, y1: 420, x2: 360, y2: 300 },
      },
      {
        id: 'ms2',
        tool: 'ballpoint',
        color: '#2563EB',
        width: 2.2,
        opacity: 1,
        points: [],
        shape: { kind: 'arrow', x1: 120, y1: 420, x2: 260, y2: 350 },
      },
      {
        id: 'ms3',
        tool: 'fountain',
        color: '#94A3B8',
        width: 1.5,
        opacity: 1,
        points: [],
        shape: { kind: 'line', x1: 120, y1: 460, x2: 120, y2: 220 },
      },
      {
        id: 'ms4',
        tool: 'fountain',
        color: '#94A3B8',
        width: 1.5,
        opacity: 1,
        points: [],
        shape: { kind: 'line', x1: 80, y1: 420, x2: 420, y2: 420 },
      },
    ],
    texts: [
      {
        id: 'mt1',
        x: 72,
        y: 66,
        width: 620,
        text: 'Eigenvalues & Diagonalization',
        color: '#1C1917',
        fontSize: 24,
        bold: true,
        italic: false,
        fontFamily: 'serif',
      },
      {
        id: 'mt2',
        x: 72,
        y: 120,
        width: 600,
        text: 'A v = λ v    ⇔    det(A − λI) = 0\n\nGeometric intuition: An eigenvector keeps its direction under transformation A;\nthe eigenvalue λ scales its length.',
        color: '#292524',
        fontSize: 15,
        bold: false,
        italic: false,
        fontFamily: 'mono',
      },
      {
        id: 'mt3',
        x: 372,
        y: 288,
        width: 120,
        text: 'Av = λv',
        color: '#14532D',
        fontSize: 15,
        bold: true,
        italic: false,
        fontFamily: 'mono',
      },
      {
        id: 'mt4',
        x: 266,
        y: 344,
        width: 60,
        text: 'v',
        color: '#2563EB',
        fontSize: 15,
        bold: true,
        italic: false,
        fontFamily: 'mono',
      },
    ],
    tapes: [],
    images: [],
    updatedAt: now,
  };

  // 3. Anatomy Study Set (60 pages, Midnight Slate Dark Paper!)
  const anatDoc: FolioDocument = {
    id: 'doc_anatomy_60',
    title: 'Neuroanatomy Active Recall',
    folder: 'Biology',
    kind: 'notebook',
    pageCount: 60,
    pageWidth: 816,
    pageHeight: 1056,
    template: 'dot',
    paperColor: 'midnight',
    coverColor: '#312E81',
    coverAccent: '#C4B5FD',
    lastPage: 1,
    createdAt: now - 86400000 * 3,
    updatedAt: now - 1000 * 60 * 240,
    tags: ['Cranial Nerves', 'Dark Paper'],
    favorite: false,
  };

  const anatPage1: PageData = {
    id: `${anatDoc.id}:1`,
    docId: anatDoc.id,
    pageNumber: 1,
    strokes: [],
    texts: [
      {
        id: 'at1',
        x: 72,
        y: 72,
        width: 640,
        text: 'Cranial Nerves — Quick Occlusion Sheet',
        color: '#F1F5F9',
        fontSize: 23,
        bold: true,
        italic: false,
        fontFamily: 'serif',
      },
      {
        id: 'at2',
        x: 72,
        y: 144,
        width: 640,
        text: 'CN I   — Olfactory (Sensory: smell)\nCN II  — Optic (Sensory: vision)\nCN III — Oculomotor (Motor: eye movement & pupil constriction)\nCN V   — Trigeminal (Mixed: facial sensation & mastication)\nCN VII — Facial (Mixed: facial expression & anterior tongue taste)\nCN X   — Vagus (Mixed: parasympathetic thoracic/abdominal organs)',
        color: '#E2E8F0',
        fontSize: 15,
        bold: false,
        italic: false,
        fontFamily: 'mono',
      },
    ],
    tapes: [
      {
        id: 'atape1',
        x: 186,
        y: 138,
        width: 320,
        height: 28,
        color: '#6366F1',
        pattern: 'solid',
        label: 'CN I function',
        revealed: false,
      },
      {
        id: 'atape2',
        x: 186,
        y: 186,
        width: 470,
        height: 28,
        color: '#0EA5E9',
        pattern: 'stripe',
        label: 'CN III function',
        revealed: false,
      },
    ],
    images: [],
    updatedAt: now,
  };

  await saveDocument(chemDoc);
  await savePage(chemPage1);
  await savePage(chemPage500);
  await savePage(chemPage1000);

  await saveDocument(mathDoc);
  await savePage(mathPage1);

  await saveDocument(anatDoc);
  await savePage(anatPage1);

  // Seed bookmarks
  await saveBookmark({
    id: 'bm_1',
    docId: chemDoc.id,
    pageNumber: 1,
    label: 'SN1 vs SN2 Overview',
    color: '#2563EB',
    createdAt: now,
  });
  await saveBookmark({
    id: 'bm_2',
    docId: chemDoc.id,
    pageNumber: 500,
    label: 'Diels-Alder [4+2] Midpoint',
    color: '#059669',
    createdAt: now,
  });
  await saveBookmark({
    id: 'bm_3',
    docId: chemDoc.id,
    pageNumber: 1000,
    label: 'Final Appendix',
    color: '#D97706',
    createdAt: now,
  });

  // Seed flashcards
  await saveFlashcard({
    id: 'fc_1',
    docId: chemDoc.id,
    pageNumber: 1,
    front: 'What solvent type accelerates SN2 reactions?',
    back: 'Polar aprotic solvents (DMSO, DMF, acetone, acetonitrile) because they do not solvate the nucleophile.',
    intervalDays: 1,
    ease: 2.5,
    dueAt: now - 1000,
    reviews: 2,
    createdAt: now,
  });
  await saveFlashcard({
    id: 'fc_2',
    docId: chemDoc.id,
    pageNumber: 1,
    front: 'Why do SN1 reactions yield racemic mixtures?',
    back: 'The intermediate is a planar sp2 carbocation, allowing equal nucleophilic attack from both faces.',
    intervalDays: 1,
    ease: 2.5,
    dueAt: now - 500,
    reviews: 1,
    createdAt: now,
  });
  await saveFlashcard({
    id: 'fc_3',
    docId: mathDoc.id,
    pageNumber: 1,
    front: 'How do you find the eigenvalues of matrix A?',
    back: 'Solve the characteristic equation det(A − λI) = 0 for λ.',
    intervalDays: 2,
    ease: 2.5,
    dueAt: now - 200,
    reviews: 3,
    createdAt: now,
  });

  localStorage.setItem(SEED_FLAG, '1');
}
