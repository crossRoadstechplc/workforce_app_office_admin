import type { jsPDF as JsPdf } from "jspdf";

/**
 * Small layout kit on top of jsPDF (mm units, A4). Shared by report PDFs so each document only
 * describes *what* to draw. Everything here is page-break aware through `ensureSpace`.
 */

export type Rgb = readonly [number, number, number];

export const PDF_COLORS = {
  text: [15, 23, 42],
  body: [51, 65, 85],
  muted: [100, 116, 139],
  subtle: [148, 163, 184],
  border: [226, 232, 240],
  hairline: [241, 245, 249],
  fill: [248, 250, 252],
  white: [255, 255, 255],
  primary: [37, 99, 235],
  primarySoft: [239, 246, 255],
  success: [22, 163, 74],
  successSoft: [240, 253, 244],
  warning: [180, 83, 9],
  warningSoft: [255, 251, 235],
  danger: [220, 38, 38],
  dangerSoft: [254, 242, 242],
  neutralSoft: [241, 245, 249]
} as const satisfies Record<string, Rgb>;

export type Tone = "default" | "primary" | "success" | "warning" | "danger" | "neutral";

export const TONES: Record<Tone, { fg: Rgb; bg: Rgb }> = {
  default: { fg: PDF_COLORS.text, bg: PDF_COLORS.fill },
  primary: { fg: PDF_COLORS.primary, bg: PDF_COLORS.primarySoft },
  success: { fg: PDF_COLORS.success, bg: PDF_COLORS.successSoft },
  warning: { fg: PDF_COLORS.warning, bg: PDF_COLORS.warningSoft },
  danger: { fg: PDF_COLORS.danger, bg: PDF_COLORS.dangerSoft },
  neutral: { fg: PDF_COLORS.muted, bg: PDF_COLORS.neutralSoft }
};

export type Layout = {
  doc: JsPdf;
  margin: number;
  pageW: number;
  pageH: number;
  contentW: number;
  /** Space kept free at the bottom of every page for the footer. */
  footerH: number;
  y: number;
  /** Called after an automatic page break (e.g. to repeat a table header). */
  onNewPage?: () => void;
};

export async function createA4Layout(margin = 12, footerH = 8, compress = true): Promise<Layout> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", compress });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  return { doc, margin, pageW, pageH, contentW: pageW - margin * 2, footerH, y: margin };
}

export function bottomLimit(l: Layout) {
  return l.pageH - l.margin - l.footerH;
}

/** Starts a new page when `needed` mm do not fit. Returns true if a page was added. */
export function ensureSpace(l: Layout, needed: number) {
  if (l.y + needed <= bottomLimit(l)) return false;
  l.doc.addPage();
  l.y = l.margin;
  l.onNewPage?.();
  return true;
}

export function font(doc: JsPdf, size: number, style: "normal" | "bold" = "normal", color: Rgb = PDF_COLORS.text) {
  doc.setFont("helvetica", style);
  doc.setFontSize(size);
  doc.setTextColor(color[0], color[1], color[2]);
}

export function fill(doc: JsPdf, c: Rgb) {
  doc.setFillColor(c[0], c[1], c[2]);
}

export function stroke(doc: JsPdf, c: Rgb, width = 0.2) {
  doc.setDrawColor(c[0], c[1], c[2]);
  doc.setLineWidth(width);
}

/** Line height in mm for a font size in pt (1pt = 0.3528mm) with a compact 1.15 leading. */
export function lineHeight(sizePt: number) {
  return sizePt * 0.3528 * 1.15;
}

/** Single line that never overflows `maxW`: trailing ellipsis when cut. */
export function fitText(doc: JsPdf, text: string, maxW: number) {
  if (!text) return "";
  if (doc.getTextWidth(text) <= maxW) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (doc.getTextWidth(`${text.slice(0, mid)}…`) <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo).trimEnd()}…` : "";
}

export function wrapText(doc: JsPdf, text: string, maxW: number): string[] {
  if (!text) return [];
  return doc.splitTextToSize(text, maxW) as string[];
}

// ---------- Boxes ----------

export type BoxState = { startPage: number; startY: number };
const BOX_HEADER_H = 7;
const BOX_PAD = 3;
const BOX_RADIUS = 1.6;

/** Card with a tinted title strip. Content is drawn by the caller between beginBox and endBox. */
export function beginBox(l: Layout, title: string, opts: { subtitle?: string; minContent?: number; accent?: Rgb } = {}): BoxState {
  ensureSpace(l, BOX_HEADER_H + (opts.minContent ?? 14));
  const { doc } = l;
  const x = l.margin;
  const startY = l.y;
  fill(doc, PDF_COLORS.fill);
  doc.roundedRect(x, startY, l.contentW, BOX_HEADER_H, BOX_RADIUS, BOX_RADIUS, "F");
  doc.rect(x, startY + BOX_HEADER_H / 2, l.contentW, BOX_HEADER_H / 2, "F");
  fill(doc, opts.accent ?? PDF_COLORS.primary);
  doc.rect(x + 2.5, startY + 2, 0.9, BOX_HEADER_H - 4, "F");
  font(doc, 8, "bold", PDF_COLORS.text);
  doc.text(title.toUpperCase(), x + 5, startY + 4.7, { charSpace: 0.2 });
  if (opts.subtitle) {
    font(doc, 6.8, "normal", PDF_COLORS.muted);
    doc.text(opts.subtitle, x + l.contentW - BOX_PAD, startY + 4.6, { align: "right" });
  }
  stroke(doc, PDF_COLORS.border);
  doc.line(x, startY + BOX_HEADER_H, x + l.contentW, startY + BOX_HEADER_H);
  l.y = startY + BOX_HEADER_H + BOX_PAD;
  return { startPage: doc.getCurrentPageInfo().pageNumber, startY };
}

/** Draws the box outline; when the content crossed pages each page gets its own open-ended segment. */
export function endBox(l: Layout, state: BoxState, gapAfter = 4) {
  const { doc } = l;
  l.y += BOX_PAD - 1;
  const endPage = doc.getCurrentPageInfo().pageNumber;
  const x = l.margin;
  const w = l.contentW;
  stroke(doc, PDF_COLORS.border, 0.25);
  if (endPage === state.startPage) {
    doc.roundedRect(x, state.startY, w, l.y - state.startY, BOX_RADIUS, BOX_RADIUS, "S");
  } else {
    for (let p = state.startPage; p <= endPage; p++) {
      doc.setPage(p);
      const top = p === state.startPage ? state.startY : l.margin;
      const bottom = p === endPage ? l.y : bottomLimit(l);
      doc.line(x, top, x, bottom);
      doc.line(x + w, top, x + w, bottom);
      if (p === state.startPage) doc.line(x, top, x + w, top);
      if (p === endPage) doc.line(x, bottom, x + w, bottom);
    }
    doc.setPage(endPage);
  }
  l.y += gapAfter;
}

/** Inner content area of a box. */
export function boxInner(l: Layout) {
  return { x: l.margin + BOX_PAD, w: l.contentW - BOX_PAD * 2 };
}

export function subheading(l: Layout, text: string, x: number, right?: string, rightX?: number) {
  ensureSpace(l, 9);
  font(l.doc, 7.2, "bold", PDF_COLORS.body);
  l.doc.text(text, x, l.y + 2.6);
  if (right && rightX !== undefined) {
    font(l.doc, 6.5, "normal", PDF_COLORS.muted);
    l.doc.text(right, rightX, l.y + 2.6, { align: "right" });
  }
  l.y += 4.2;
}

export function mutedLine(l: Layout, text: string, x: number) {
  ensureSpace(l, 5);
  font(l.doc, 7, "normal", PDF_COLORS.subtle);
  l.doc.text(text, x, l.y + 2.6);
  l.y += 4.6;
}

// ---------- Stat tiles ----------

export type StatItem = { label: string; value: string; sub?: string; tone?: Tone };

export function statGrid(l: Layout, items: StatItem[], opts: { x: number; w: number; cols: number; gap?: number; h?: number }) {
  const gap = opts.gap ?? 1.8;
  const h = opts.h ?? 12;
  const tileW = (opts.w - gap * (opts.cols - 1)) / opts.cols;
  const rows = Math.ceil(items.length / opts.cols);
  const { doc } = l;
  for (let r = 0; r < rows; r++) {
    ensureSpace(l, h + gap);
    for (let c = 0; c < opts.cols; c++) {
      const item = items[r * opts.cols + c];
      if (!item) continue;
      const tone = TONES[item.tone ?? "default"];
      const x = opts.x + c * (tileW + gap);
      fill(doc, tone.bg);
      doc.roundedRect(x, l.y, tileW, h, 1.2, 1.2, "F");
      font(doc, 5.6, "bold", PDF_COLORS.muted);
      doc.text(fitText(doc, item.label.toUpperCase(), tileW - 3), x + 1.8, l.y + 3.4, { charSpace: 0.1 });
      font(doc, 10.5, "bold", tone.fg);
      doc.text(fitText(doc, item.value, tileW - 3), x + 1.8, l.y + 8.1);
      if (item.sub) {
        font(doc, 5.8, "normal", PDF_COLORS.muted);
        doc.text(fitText(doc, item.sub, tileW - 3), x + 1.8, l.y + 10.8);
      }
    }
    l.y += h + gap;
  }
  l.y += 0.6;
}

// ---------- Key / value grid ----------

export type KvItem = [label: string, value: string | null | undefined, span?: number];

/** Label/value grid; an item can span several columns (e.g. a long schedule summary). */
export function kvGrid(l: Layout, items: KvItem[], opts: { x: number; w: number; cols: number; rowH?: number }) {
  const rowH = opts.rowH ?? 8.4;
  const colW = opts.w / opts.cols;
  const { doc } = l;
  let col = 0;
  const newRow = () => {
    l.y += rowH;
    col = 0;
  };
  ensureSpace(l, rowH);
  for (const [label, value, spanRaw] of items) {
    const span = Math.min(Math.max(1, spanRaw ?? 1), opts.cols);
    if (col + span > opts.cols) {
      newRow();
      ensureSpace(l, rowH);
    }
    const x = opts.x + col * colW;
    font(doc, 5.8, "bold", PDF_COLORS.subtle);
    doc.text(label.toUpperCase(), x, l.y + 2.4, { charSpace: 0.15 });
    font(doc, 8, "normal", PDF_COLORS.text);
    doc.text(fitText(doc, value?.trim() || "—", colW * span - 3), x, l.y + 6.1);
    col += span;
    if (col >= opts.cols) newRow();
  }
  if (col > 0) newRow();
}

// ---------- Tables ----------

export type Column = { header: string; width: number; align?: "left" | "right" | "center"; wrap?: boolean };
export type CellStyle = { fill?: Rgb; color?: Rgb; bold?: boolean; pill?: boolean };

export type TableOptions = {
  x: number;
  fontSize?: number;
  /** Minimum row height in mm. */
  rowH?: number;
  zebra?: boolean;
  maxWrapLines?: number;
  cellStyle?: (row: number, col: number) => CellStyle | undefined;
  rowStyle?: (row: number) => CellStyle | undefined;
  footer?: string[];
};

/** Dense table; header repeats after page breaks. Column widths are absolute mm. */
export function table(l: Layout, columns: Column[], rows: string[][], opts: TableOptions) {
  const { doc } = l;
  const size = opts.fontSize ?? 7;
  const minRowH = opts.rowH ?? 4.6;
  const lh = lineHeight(size);
  const padX = 1.4;
  const width = columns.reduce((s, c) => s + c.width, 0);
  const headerH = 5;

  const cellX = (col: number) => opts.x + columns.slice(0, col).reduce((s, c) => s + c.width, 0);
  const textX = (col: number) => {
    const c = columns[col]!;
    const x = cellX(col);
    return c.align === "right" ? x + c.width - padX : c.align === "center" ? x + c.width / 2 : x + padX;
  };

  const drawHeader = () => {
    fill(doc, PDF_COLORS.neutralSoft);
    doc.rect(opts.x, l.y, width, headerH, "F");
    font(doc, size - 0.8, "bold", PDF_COLORS.muted);
    columns.forEach((c, i) => {
      doc.text(fitText(doc, c.header.toUpperCase(), c.width - padX * 2), textX(i), l.y + 3.4, { align: c.align ?? "left" });
    });
    l.y += headerH;
  };

  const prevOnNewPage = l.onNewPage;
  ensureSpace(l, headerH + minRowH);
  drawHeader();
  l.onNewPage = () => {
    prevOnNewPage?.();
    drawHeader();
  };

  const drawRow = (cells: string[], index: number, isFooter: boolean) => {
    font(doc, size, isFooter ? "bold" : "normal");
    const lines = cells.map((value, i) => {
      const c = columns[i]!;
      if (!c.wrap) return [fitText(doc, value ?? "", c.width - padX * 2)];
      const wrapped = wrapText(doc, value ?? "", c.width - padX * 2);
      const max = opts.maxWrapLines ?? 4;
      return wrapped.length > max ? [...wrapped.slice(0, max - 1), fitText(doc, wrapped.slice(max - 1).join(" "), c.width - padX * 2)] : wrapped;
    });
    const rowH = Math.max(minRowH, Math.max(1, ...lines.map((x) => x.length)) * lh + 1.4);
    ensureSpace(l, rowH);
    const rs = isFooter ? { fill: PDF_COLORS.fill, bold: true } : opts.rowStyle?.(index);
    if (rs?.fill) {
      fill(doc, rs.fill);
      doc.rect(opts.x, l.y, width, rowH, "F");
    } else if (opts.zebra && index % 2 === 1) {
      fill(doc, PDF_COLORS.fill);
      doc.rect(opts.x, l.y, width, rowH, "F");
    }
    cells.forEach((_, i) => {
      const cs = isFooter ? undefined : opts.cellStyle?.(index, i);
      const c = columns[i]!;
      const text = lines[i]!;
      if (!text.length || !text[0]) return;
      if (cs?.pill && cs.fill) {
        font(doc, size - 0.6, "bold");
        const tw = Math.min(c.width - padX * 2, doc.getTextWidth(text[0]) + 2.4);
        fill(doc, cs.fill);
        doc.roundedRect(cellX(i) + padX - 0.6, l.y + (rowH - 3.4) / 2, tw, 3.4, 0.9, 0.9, "F");
        font(doc, size - 0.6, "bold", cs.color ?? PDF_COLORS.text);
        doc.text(text[0], cellX(i) + padX + 0.6, l.y + rowH / 2 + 0.95);
        return;
      }
      const color = cs?.color ?? rs?.color ?? PDF_COLORS.text;
      font(doc, size, cs?.bold || rs?.bold ? "bold" : "normal", color);
      doc.text(text, textX(i), l.y + 0.9 + lh * 0.8, { align: c.align ?? "left", lineHeightFactor: 1.15 });
    });
    stroke(doc, PDF_COLORS.hairline, 0.15);
    doc.line(opts.x, l.y + rowH, opts.x + width, l.y + rowH);
    l.y += rowH;
  };

  rows.forEach((cells, i) => drawRow(cells, i, false));
  if (opts.footer) drawRow(opts.footer, rows.length, true);

  l.onNewPage = prevOnNewPage;
  l.y += 1.2;
}

// ---------- Footer, images, output ----------

export function drawFooters(l: Layout, left: string) {
  const { doc } = l;
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    const y = l.pageH - l.margin + 1;
    stroke(doc, PDF_COLORS.border, 0.2);
    doc.line(l.margin, y - 4, l.pageW - l.margin, y - 4);
    font(doc, 6.3, "normal", PDF_COLORS.muted);
    doc.text(fitText(doc, left, l.contentW - 30), l.margin, y);
    doc.text(`Page ${p} of ${total}`, l.pageW - l.margin, y, { align: "right" });
  }
}

const imageCache = new Map<string, Promise<string | null>>();

/** Fetches an image (e.g. `/brand/workforce-logo.png`) as a data URL; null on failure. Cached per src. */
export function loadImageDataUrl(src: string): Promise<string | null> {
  if (!imageCache.has(src)) {
    imageCache.set(
      src,
      fetch(src)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then(
          (blob) =>
            new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(blob);
            })
        )
        .catch(() => {
          imageCache.delete(src);
          return null;
        })
    );
  }
  return imageCache.get(src)!;
}

export function safeFilenamePart(value: string) {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 80);
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the PDF in a new tab (browser viewer has print + download). Call from a click handler. */
export function openPdfInNewTab(blob: Blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Prints the PDF through a hidden iframe without leaving the page. */
export function printPdf(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(url, "_blank", "noopener");
    }
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(frame);
}
