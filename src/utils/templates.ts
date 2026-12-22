import type { PaperColor, PaperTemplate } from '../types/folio';

export const PAPER_COLORS: Record<
  PaperColor,
  { bg: string; line: string; accent: string; margin: string; label: string; text: string }
> = {
  white: {
    bg: '#FFFFFF',
    line: '#DCE4EE',
    accent: '#94A3B8',
    margin: '#F1A7A7',
    label: 'Crisp White',
    text: '#0F172A',
  },
  cream: {
    bg: '#FAF7F0',
    line: '#E2DAC9',
    accent: '#B5AA92',
    margin: '#DFA3A3',
    label: 'Archival Cream',
    text: '#1C1917',
  },
  sepia: {
    bg: '#F2E7D3',
    line: '#D6C4A5',
    accent: '#A6906F',
    margin: '#D49A92',
    label: 'Warm Sepia',
    text: '#292018',
  },
  midnight: {
    bg: '#111827',
    line: '#1F2A3E',
    accent: '#475569',
    margin: '#5B343A',
    label: 'Midnight Slate',
    text: '#F1F5F9',
  },
};

export const TEMPLATE_LABELS: Record<PaperTemplate, string> = {
  blank: 'Blank',
  ruled: 'College Ruled',
  narrow: 'Narrow Ruled',
  dot: 'Dot Grid',
  grid: 'Quad Grid',
  cornell: 'Cornell Notes',
  isometric: 'Isometric',
  music: 'Music Staff',
};

export function renderPaperTemplate(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: PaperTemplate,
  paperColor: PaperColor
) {
  const palette = PAPER_COLORS[paperColor] || PAPER_COLORS.white;
  ctx.save();
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = palette.line;
  ctx.fillStyle = palette.accent;
  ctx.lineWidth = 1;

  if (template === 'blank') {
    ctx.restore();
    return;
  }

  if (template === 'ruled' || template === 'narrow') {
    const step = template === 'ruled' ? 30 : 21;
    const topStart = 92;
    ctx.beginPath();
    for (let y = topStart; y < height - 36; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    // Header underline
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, 62.5);
    ctx.lineTo(width, 62.5);
    ctx.stroke();

    // Left red margin
    ctx.strokeStyle = palette.margin;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(84.5, 0);
    ctx.lineTo(84.5, height);
    ctx.stroke();
  } else if (template === 'dot') {
    const step = 24;
    ctx.fillStyle = palette.accent;
    ctx.globalAlpha = 0.55;
    for (let y = 36; y < height - 24; y += step) {
      for (let x = 36; x < width - 24; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (template === 'grid') {
    const step = 24;
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    // Subtle major grid lines every 4 units
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    for (let x = step * 4; x < width; x += step * 4) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = step * 4; y < height; y += step * 4) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
  } else if (template === 'cornell') {
    const cueX = 216;
    const summaryY = height - 180;
    const topY = 90;

    // Ruled notes area
    ctx.beginPath();
    for (let y = topY + 28; y < summaryY - 12; y += 28) {
      ctx.moveTo(cueX, y + 0.5);
      ctx.lineTo(width - 28, y + 0.5);
    }
    ctx.stroke();

    // Structural dividers
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(28, topY + 0.5);
    ctx.lineTo(width - 28, topY + 0.5);
    ctx.moveTo(cueX + 0.5, topY);
    ctx.lineTo(cueX + 0.5, summaryY);
    ctx.moveTo(28, summaryY + 0.5);
    ctx.lineTo(width - 28, summaryY + 0.5);
    ctx.stroke();

    // Subtle section hints
    ctx.fillStyle = palette.accent;
    ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Topic / Title', 32, 46);
    ctx.fillText('Date:', width - 190, 46);
    ctx.fillText('Cues & Questions', 34, topY + 22);
    ctx.fillText('Notes', cueX + 16, topY + 22);
    ctx.fillText('Summary', 34, summaryY + 22);
  } else if (template === 'isometric') {
    const spacing = 30;
    const dx = spacing * Math.cos(Math.PI / 6);
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    for (let x = 0; x < width; x += dx) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    const slope = Math.tan(Math.PI / 6);
    for (let y = -height; y < height * 2; y += spacing) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y + width * slope);
      ctx.moveTo(0, y);
      ctx.lineTo(width, y - width * slope);
    }
    ctx.stroke();
  } else if (template === 'music') {
    const marginX = 48;
    ctx.strokeStyle = palette.accent;
    ctx.lineWidth = 1;
    for (let staffY = 90; staffY < height - 90; staffY += 92) {
      ctx.beginPath();
      for (let line = 0; line < 5; line++) {
        const y = staffY + line * 9;
        ctx.moveTo(marginX, y + 0.5);
        ctx.lineTo(width - marginX, y + 0.5);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}
