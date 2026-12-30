// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {barRects, buildChartData, colorFor, CHART_COLORS, pieSlices, type ChartData} from '../chart';
import {
  buildExportSvg,
  canvasMeasure,
  escapeXml,
  exportChartPdf,
  exportChartPng,
  safeFileName,
  wrapText,
  type ExportLabels
} from '../exportChart';

const labels: ExportLabels = {
  summary: 'summary',
  anonymous: null,
  noVotes: 'no votes',
  percentNote: null,
  legendVotes: (count) => `${count} votes`
};
const chart = (counts: number[], over: Partial<ChartData> = {}): ChartData => {
  const total = counts.reduce((sum, count) => sum + count, 0);
  return {
    question: 'A <b> & "c"?',
    rows: counts.map((count, i) => ({id: `o${i}`, label: `Option ${i}`, count, percent: total ? (count / total) * 100 : 0, color: colorFor(i)})),
    totalVoters: total,
    totalVotes: total,
    isAnonymous: false,
    allowMultiple: false,
    empty: total === 0,
    ...over
  };
};
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

describe('chart shapes', () => {
  it('start over with the colours after the last one', () => {
    expect(colorFor(CHART_COLORS.length)).toBe(CHART_COLORS[0]);
  });
  it('take the long way round only for more than half of the pie', () => {
    const [big, small] = pieSlices(chart([3, 1]).rows, 0, 0, 10);
    expect(big.d).toBe('M 0 0 L 0.000 -10.000 A 10 10 0 1 1 -10.000 0.000 Z');
    expect(small.d).toContain('A 10 10 0 0 1');
  });
  it('fill the height with the highest bar', () => {
    const {bars, max} = barRects(chart([4, 2, 0]).rows, 300, 100);
    expect(max).toBe(4);
    expect(bars.map(({height, y}) => [height, y])).toEqual([[100, 0], [50, 50], [1, 99]]);
  });
  it('have an id and a number of voters even when the poll sends none', () => {
    const data = buildChartData({question: 'q', options: [{id: '', text: 'A', votes: []}], isAnonymous: true, allowMultiple: false} as never);
    expect(data).toMatchObject({totalVoters: 0, empty: true, rows: [{id: '0', count: 0}]});
  });
});

describe('buildExportSvg', () => {
  it.each(['pie', 'bar'] as const)('is well-formed XML as a %s, whatever the question holds', (kind) => {
    const doc = parse(buildExportSvg(chart([3, 1]), kind, labels).svg);
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelector('text')?.textContent).toBe('A <b> & "c"?');
    expect(doc.documentElement.textContent).toContain('3 votes · 75%');
  });
  it('draws one slice per option with votes, and a disc for a single one', () => {
    expect(parse(buildExportSvg(chart([3, 1, 0]), 'pie', labels).svg).querySelectorAll('path')).toHaveLength(2);
    expect(parse(buildExportSvg(chart([3, 0]), 'pie', labels).svg).querySelectorAll('circle')).toHaveLength(1);
  });
  it.each(['pie', 'bar'] as const)('says on an empty %s that nobody voted', (kind) => {
    expect(buildExportSvg(chart([0, 0]), kind, labels).svg).toContain('no votes');
  });
  it('has at most a few lines behind the bars', () => {
    const ticks = parse(buildExportSvg(chart([23]), 'bar', labels).svg).querySelectorAll('line[stroke="#e5e7eb"]');
    expect(ticks).toHaveLength(5);
  });
  it('grows by the notes it carries', () => {
    const plain = buildExportSvg(chart([1]), 'pie', labels);
    const noted = buildExportSvg(chart([1]), 'pie', {...labels, anonymous: 'anonymous poll', percentNote: 'of the voters'});
    expect(noted.svg).toContain('anonymous poll');
    expect(noted.svg).toContain('of the voters');
    expect(noted.height).toBeGreaterThan(plain.height);
  });
});

describe('texts', () => {
  it('are escaped for XML', () => {
    expect(escapeXml(`<a href="x">'&`)).toBe('&lt;a href=&quot;x&quot;&gt;&apos;&amp;');
  });
  it('take one line even when empty', () => {
    expect(wrapText('  ', 100, 10, () => 0)).toEqual(['']);
  });
  it('make a file name that Windows accepts', () => {
    expect(safeFileName('Mi/ki: "hol"?\n<x>')).toBe('Mi ki hol x');
    expect(safeFileName('???')).toBe('poll');
    expect(safeFileName('a'.repeat(100))).toHaveLength(60);
  });
});

// jsdom neither draws nor loads pictures: only the browser's own part is replaced here.
describe('downloads', () => {
  const context = {font: '', fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn(), measureText: (text: string) => ({width: text.length * 7})};
  const saved: {name: string; blob: Blob}[] = [];
  let imageLoads = true;
  let encoded: Blob | null;

  beforeEach(() => {
    saved.length = 0;
    imageLoads = true;
    encoded = new Blob([new Uint8Array([0xff, 0xd8, 0xff])]);
    let latest: Blob;
    vi.stubGlobal('Image', class {
      onload = () => {};
      onerror = () => {};
      set src(_value: string) {
        queueMicrotask(() => (imageLoads ? this.onload() : this.onerror()));
      }
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(encoded));
    URL.createObjectURL = vi.fn((blob: Blob) => {
      latest = blob;
      return 'blob:x';
    }) as never;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      saved.push({name: this.download, blob: latest});
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('saves the picture under the name of the question, then lets go of it', async () => {
    vi.useFakeTimers({toFake: ['setTimeout']});
    await exportChartPng(chart([1, 1], {question: 'Hol legyen?'}), 'pie', labels);
    expect(saved).toEqual([{name: 'Hol legyen.png', blob: encoded}]);
    expect(document.querySelector('a')).toBeNull();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });
  it('saves a PDF', async () => {
    await exportChartPdf(chart([1, 1], {question: 'Hol?'}), 'bar', labels);
    expect(saved[0].name).toBe('Hol.pdf');
    expect(saved[0].blob.type).toBe('application/pdf');
    expect(saved[0].blob.size).toBeGreaterThan(100);
  });
  it('fails, and saves nothing, when the browser cannot draw or encode it', async () => {
    imageLoads = false;
    await expect(exportChartPng(chart([1]), 'pie', labels)).rejects.toThrow('svg_render_failed');
    imageLoads = true;
    encoded = null;
    await expect(exportChartPng(chart([1]), 'pie', labels)).rejects.toThrow('encode_failed');
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    await expect(exportChartPng(chart([1]), 'pie', labels)).rejects.toThrow('canvas_unavailable');
    expect(saved).toEqual([]);
  });
  it('measures with the font it draws with, or estimates', () => {
    expect(canvasMeasure()('abc', 14, true)).toBe(21);
    expect(context.font).toMatch(/^700 14px/);
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    expect(canvasMeasure()('abcd', 10)).toBeCloseTo(20.8);
  });
});
