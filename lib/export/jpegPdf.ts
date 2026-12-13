/**
 * Minimal single-page PDF holding one JPEG, fitted onto an A4 page.
 * No dependency: the page is an image, so every glyph (ő, ű …) renders exactly as in the browser.
 */
export type PdfOrientation = 'portrait' | 'landscape';

const A4 = {width: 595.28, height: 841.89};
const MARGIN = 28;

const ascii = (text: string) => new TextEncoder().encode(text);

export function jpegToPdf(jpeg: Uint8Array, imageWidth: number, imageHeight: number, orientation: PdfOrientation): Uint8Array {
  const pageW = orientation === 'landscape' ? A4.height : A4.width;
  const pageH = orientation === 'landscape' ? A4.width : A4.height;
  const maxW = pageW - 2 * MARGIN;
  const maxH = pageH - 2 * MARGIN;
  const scale = Math.min(maxW / imageWidth, maxH / imageHeight);
  const drawW = imageWidth * scale;
  const drawH = imageHeight * scale;
  const x = (pageW - drawW) / 2;
  const y = pageH - MARGIN - drawH;

  const content = `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;

  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (chunk: Uint8Array) => {
    parts.push(chunk);
    length += chunk.length;
  };
  const object = (id: number, head: string, stream?: Uint8Array) => {
    offsets[id] = length;
    push(ascii(`${id} 0 obj\n${head}\n`));
    if (stream) {
      push(ascii('stream\n'));
      push(stream);
      push(ascii('\nendstream\n'));
    }
    push(ascii('endobj\n'));
  };

  push(ascii('%PDF-1.4\n'));
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] ` +
      '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'
  );
  object(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${imageWidth} /Height ${imageHeight} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
    jpeg
  );
  const contentBytes = ascii(content);
  object(5, `<< /Length ${contentBytes.length} >>`, contentBytes);

  const xrefOffset = length;
  let xref = `xref\n0 6\n0000000000 65535 f \n`;
  for (let id = 1; id <= 5; id += 1) {
    xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  push(ascii(xref));
  push(ascii(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));

  const out = new Uint8Array(length);
  let cursor = 0;
  for (const chunk of parts) {
    out.set(chunk, cursor);
    cursor += chunk.length;
  }
  return out;
}
