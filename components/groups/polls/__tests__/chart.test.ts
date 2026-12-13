import {describe, expect, it} from 'vitest';
import {normalizePoll} from '@/lib/polls/model';
import {barRects, buildChartData, pieSlices} from '@/lib/polls/chart';
import {buildExportSvg, wrapText, type ExportLabels} from '@/lib/polls/exportChart';
import {jpegToPdf} from '@/lib/export/jpegPdf';

const labels: ExportLabels = {
  summary: '2 résztvevő · 2 szavazat',
  anonymous: null,
  noVotes: 'Még nincs szavazat',
  percentNote: null,
  legendVotes: (n) => `${n} szavazat`
};

const make = (options: Array<{text: string; names: string[]}>, extra: Record<string, unknown> = {}) =>
  normalizePoll({
    id: 'p', group_id: 'g', question: 'Hol legyen a jegyzőkönyv-értékelő?', status: 'CLOSED',
    is_anonymous: false, allow_multiple: false, total_voters: options.reduce((s, o) => s + o.names.length, 0),
    options: options.map((o, i) => ({
      id: `o${i}`, text: o.text, position: i,
      votes: o.names.map((name, j) => ({voteid: `v${i}${j}`, userid: 'x', name, isuserdeleted: false}))
    })),
    ...extra
  });

describe('poll chart', () => {
  it('0 szavazatnál üres állapotot ad, szelet nélkül', () => {
    const data = buildChartData(make([{text: 'A', names: []}, {text: 'B', names: []}]));
    expect(data.empty).toBe(true);
    expect(pieSlices(data.rows, 100, 100, 90)).toEqual([]);
    const {bars} = barRects(data.rows, 400, 100);
    expect(bars.every((bar) => bar.height <= 1)).toBe(true);
    const {svg} = buildExportSvg(data, 'pie', labels);
    expect(svg).toContain('Még nincs szavazat');
  });

  it('egyetlen szavazott opciónál teljes kör, nem elfajuló ív', () => {
    const data = buildChartData(make([{text: 'A', names: ['Kata']}, {text: 'B', names: []}]));
    const slices = pieSlices(data.rows, 100, 100, 90);
    expect(slices).toHaveLength(1);
    expect(slices[0].full).toBe(true);
  });

  it('a százalék és darabszám helyes, a szavazónevek nem kerülnek az exportba', () => {
    const data = buildChartData(make([{text: 'Árvíztűrő', names: ['Kovács Ödön']}, {text: 'Tükörfúrógép', names: ['Nagy Éva']}]));
    expect(data.rows.map((r) => r.percent)).toEqual([50, 50]);
    const {svg} = buildExportSvg(data, 'bar', labels);
    expect(svg).toContain('Árvíztűrő');
    expect(svg).not.toContain('Kovács Ödön');
    expect(svg).not.toContain('Nagy Éva');
    expect(JSON.stringify(data)).not.toContain('Kovács');
  });

  it('a hosszú opciószöveg tördelődik, nem vész el', () => {
    const long = 'Rendkívülhosszúszóamiegyetlensorbasemférelelhogyvégigolvasható '.repeat(3);
    const lines = wrapText(long, 200, 14, (t, f) => t.length * f * 0.5);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join('').replace(/\s/g, '')).toBe(long.replace(/\s/g, ''));
  });
});

describe('jpegToPdf', () => {
  it('érvényes PDF-vázat készít helyes xref-offsetekkel', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const pdf = jpegToPdf(jpeg, 800, 600, 'portrait');
    const text = new TextDecoder('latin1').decode(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe('xref');
    const entries = [...text.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    entries.forEach((offset, i) => expect(text.slice(offset, offset + 7)).toBe(`${i + 1} 0 obj`));
  });
});
