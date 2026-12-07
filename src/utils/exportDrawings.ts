import { jsPDF } from 'jspdf';

/**
 * Download an inline SVG element as a clean standalone .svg file
 */
export function downloadSvgElement(svgEl: SVGSVGElement | null, filename: string): void {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const serializer = new XMLSerializer();
  const source = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializer.serializeToString(clone);
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Render an SVG string onto an offscreen high-res canvas and return a PNG data URL for jsPDF
 */
async function svgToPngDataUrl(svgEl: SVGSVGElement, targetWidth = 2200): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

  const viewBox = clone.getAttribute('viewBox')?.split(/\s+/).map(Number);
  const vbW = viewBox && viewBox.length === 4 ? viewBox[2] : 1000;
  const vbH = viewBox && viewBox.length === 4 ? viewBox[3] : 700;
  const aspect = vbH / vbW;
  const targetHeight = Math.round(targetWidth * aspect);

  clone.setAttribute('width', String(targetWidth));
  clone.setAttribute('height', String(targetHeight));

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
      URL.revokeObjectURL(url);
      resolve({
        dataUrl: canvas.toDataURL('image/png'),
        width: targetWidth,
        height: targetHeight,
      });
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

export async function exportDrawingToPdf(
  svgEl: SVGSVGElement | null,
  title: string,
  metaLine: string,
  filename: string,
): Promise<void> {
  if (!svgEl) return;
  const { dataUrl, width, height } = await svgToPngDataUrl(svgEl, 2400);

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
  });

  const pageW = 420;
  const pageH = 297;
  const margin = 12;

  // Outer architectural sheet border
  doc.setDrawColor(30, 30, 35);
  doc.setLineWidth(0.4);
  doc.rect(margin, margin, pageW - margin * 2, pageH - margin * 2);

  // Inner drawing area
  const drawAreaW = pageW - margin * 2 - 8;
  const drawAreaH = pageH - margin * 2 - 30;
  const scale = Math.min(drawAreaW / width, drawAreaH / height);
  const imgW = width * scale;
  const imgH = height * scale;
  const imgX = margin + 4 + (drawAreaW - imgW) / 2;
  const imgY = margin + 4 + (drawAreaH - imgH) / 2;

  doc.addImage(dataUrl, 'PNG', imgX, imgY, imgW, imgH);

  // Architectural Title Block (Tittelfelt) at bottom right
  const tbY = pageH - margin - 22;
  doc.setDrawColor(40, 40, 45);
  doc.setLineWidth(0.35);
  doc.line(margin, tbY, pageW - margin, tbY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(24, 24, 27);
  doc.text(`ByggPlan — ${title}`, margin + 5, tbY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(metaLine, margin + 5, tbY + 15);

  const dateStr = new Date().toLocaleDateString('nb-NO');
  doc.text(`Dato: ${dateStr} · Norsk byggeskikk (mm)`, pageW - margin - 5, tbY + 15, {
    align: 'right',
  });

  doc.save(filename);
}
