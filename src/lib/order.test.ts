import { describe, expect, it } from 'vitest';
import { clean, emptyUploads, initialOrder, makePayload, validateFiles, validateOrder } from './order';

describe('Order field rules', () => {
  const required = ['botName', 'entry', 'exit', 'assets', 'contact'] as const;
  for (const key of required) it(`${key} is required after trimming`, () => {
    const step = key === 'botName' ? 1 : key === 'contact' ? 4 : 2;
    expect(validateOrder({ ...initialOrder, [key]: '   ' }, step)[key]).toBeTruthy();
  });
  for (const [key, limit, step] of [['botName', 60, 1], ['entry', 1500, 2], ['exit', 1000, 2], ['assets', 50, 2], ['riskNotes', 300, 3], ['contact', 100, 4]] as const) it(`${key} allows ${limit} characters, not ${limit + 1}`, () => {
    expect(validateOrder({ ...initialOrder, [key]: 'a'.repeat(limit) }, step)[key]).toBeUndefined();
    expect(validateOrder({ ...initialOrder, [key]: 'a'.repeat(limit + 1) }, step)[key]).toBeTruthy();
  });
  for (const [key, min, max] of [['capital', 10, 10000000], ['slPct', 0.1, 100], ['tpPct', 0.1, 100]] as const) it(`${key} must be within ${min}–${max}`, () => {
    expect(validateOrder({ ...initialOrder, [key]: String(min) }, 3)[key]).toBeUndefined();
    expect(validateOrder({ ...initialOrder, [key]: String(max) }, 3)[key]).toBeUndefined();
    for (const value of [String(min - 0.01), String(max + 1), '', 'NaN', 'Infinity']) expect(validateOrder({ ...initialOrder, [key]: value }, 3)[key]).toBeTruthy();
  });
  it('uses MT5 and the requested default capital, stop loss and take profit', () => {
    expect(initialOrder.platform).toBe('MT5'); expect(initialOrder.capital).toBe('1000'); expect(initialOrder.slPct).toBe('1.0'); expect(initialOrder.tpPct).toBe('2.0');
  });
  it('rejects an invalid platform', () => expect(validateOrder({ ...initialOrder, platform: 'MT6' }, 1).platform).toBeTruthy());
  it('strips control characters and trims input', () => expect(clean(' \u0000Gold\u007F Bot\u001B ')).toBe('Gold Bot'));
});
describe('Image rules', () => {
  const file = (name = 'chart.png', type = 'image/png', size = 1) => new File([new Uint8Array(size)], name, { type });
  it('accepts PNG, JPEG and WebP with matching extensions', () => { for (const [name, type] of [['chart.png', 'image/png'], ['chart.jpg', 'image/jpeg'], ['chart.jpeg', 'image/jpeg'], ['chart.webp', 'image/webp']]) expect(validateFiles([file(name, type)], 5, 0)).toBeNull(); });
  it('rejects SVG and mismatched extensions or MIME types', () => { for (const [name, type] of [['chart.svg', 'image/svg+xml'], ['chart.png', 'text/plain'], ['chart.exe', 'image/png'], ['chart.jpg', 'image/png']]) expect(validateFiles([file(name, type)], 5, 0)).toBeTruthy(); });
  it('allows exactly 5 MB but rejects larger files', () => { expect(validateFiles([file('a.png', 'image/png', 5 * 1024 * 1024)], 5, 0)).toBeNull(); expect(validateFiles([file('a.png', 'image/png', 5 * 1024 * 1024 + 1)], 5, 0)).toBeTruthy(); });
  it('allows five images per screenshots field, not six', () => { expect(validateFiles(Array.from({ length: 5 }, () => file()), 5, 0)).toBeNull(); expect(validateFiles(Array.from({ length: 6 }, () => file()), 5, 0)).toBeTruthy(); });
  it('allows one background image, not two', () => expect(validateFiles([file(), file()], 1, 0)).toBeTruthy());
  it('allows twelve images total, not thirteen', () => { expect(validateFiles([file()], 5, 11)).toBeNull(); expect(validateFiles([file(), file()], 5, 11)).toBeTruthy(); });
});
describe('Submission payload', () => {
  it('includes each order field, honeypot, challenge token and the exact multipart file names', () => {
    const uploads = emptyUploads(); uploads.backgroundImage = [new File(['image'], 'bg.png', { type: 'image/png' })]; uploads.entryImages = [new File(['image'], 'entry.png', { type: 'image/png' })]; uploads.exitImages = [new File(['image'], 'exit.jpg', { type: 'image/jpeg' })];
    const data = makePayload({ ...initialOrder, botName: ' Gold Bot ' }, uploads, 'public-test-response');
    expect(data.get('botName')).toBe('Gold Bot');
    for (const key of Object.keys(initialOrder)) expect(data.has(key)).toBe(true);
    expect(data.get('website')).toBe(''); expect(data.get('cf-turnstile-response')).toBe('public-test-response');
    expect(data.getAll('backgroundImage')).toHaveLength(1); expect(data.getAll('entryImages[]')).toHaveLength(1); expect(data.getAll('exitImages[]')).toHaveLength(1);
  });
});