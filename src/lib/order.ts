export type Order = {
  botName: string; platform: string; backgroundChoice: string; experience: string; coding: string; referral: string;
  entry: string; exit: string; assets: string; capital: string; slPct: string; tpPct: string; riskNotes: string; contact: string; whatsapp: string; website: string;
};
export type Uploads = { backgroundImage: File[]; entryImages: File[]; exitImages: File[] };
export const initialOrder: Order = { botName: '', platform: 'MT5', backgroundChoice: 'Default simple terminal', experience: 'Beginner', coding: 'None', referral: 'Social Media', entry: '', exit: '', assets: '', capital: '1000', slPct: '1.0', tpPct: '2.0', riskNotes: '', contact: '', whatsapp: '', website: '' };
export const emptyUploads = (): Uploads => ({ backgroundImage: [], entryImages: [], exitImages: [] });
export const clean = (value: string) => value.replace(/[\u0000-\u001F\u007F-\u009F]/g, '').trim();
export const limits = { botName: 60, entry: 1500, exit: 1000, assets: 50, riskNotes: 300, contact: 100, whatsapp: 25, website: 100 };
export function validateOrder(order: Order, step: number): Partial<Record<keyof Order, string>> {
  const errors: Partial<Record<keyof Order, string>> = {};
  const fields: (keyof typeof limits)[] = step === 1 ? ['botName'] : step === 2 ? ['entry', 'exit', 'assets'] : step === 3 ? ['riskNotes'] : ['contact', 'whatsapp', 'website'];
  for (const key of fields) {
    const value = clean(order[key]);
    if (key !== 'riskNotes' && key !== 'website' && !value) errors[key] = 'Please complete this field.';
    else if (value.length > limits[key]) errors[key] = `Please use ${limits[key]} characters or fewer.`;
  }
  if (step === 1) {
    const choices = { platform: ['MT5', 'MT4'], backgroundChoice: ['Upload my own image', 'Default simple terminal'], experience: ['Beginner', 'Intermediate', 'Professional'], coding: ['None', 'Basic', 'Coder'], referral: ['Social Media', 'Friend', 'Search', 'Other'] };
    for (const [key, options] of Object.entries(choices)) { const field = key as keyof Order; if (!options.includes(order[field])) errors[field] = 'Please choose a valid option.'; }
  }
  if (step === 3) {
    for (const [key, min, max] of [['capital', 10, 10000000], ['slPct', 0.1, 100], ['tpPct', 0.1, 100]] as const) {
      const number = Number(order[key]);
      if (!clean(order[key]) || !Number.isFinite(number) || number < min || number > max) errors[key] = `Enter a number from ${min.toLocaleString()} to ${max.toLocaleString()}.`;
    }
  }
    if (step === 4) {
    if (!errors.contact && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean(order.contact))) errors.contact = 'Enter a valid email address.';
    if (!errors.whatsapp && !/^\+?[0-9 ()-]{7,20}$/.test(clean(order.whatsapp))) errors.whatsapp = 'Enter a number with country code, e.g. +27 82 123 4567.';
  }
  return errors;
}
export function validateFiles(files: File[], fieldCount: number, totalOther: number): string | null {
  if (files.length > fieldCount) return `Choose up to ${fieldCount} image${fieldCount === 1 ? '' : 's'} for this upload.`;
  if (files.length + totalOther > 12) return 'You can upload up to 12 images in total.';
  const types: Record<string, string[]> = { 'image/png': ['png'], 'image/jpeg': ['jpg', 'jpeg'], 'image/webp': ['webp'] };
  for (const file of files) {
    const extension = file.name.split('.').at(-1)?.toLowerCase() ?? '';
    if (!types[file.type]?.includes(extension)) return 'Please choose PNG, JPG or WebP images only. SVG files are not supported.';
    if (file.size > 5 * 1024 * 1024) return 'Each image must be 5 MB or smaller.';
  }
  return null;
}
export function makePayload(order: Order, uploads: Uploads, token: string): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(order)) data.append(key, clean(value));
  data.append('cf-turnstile-response', token);
  for (const file of uploads.backgroundImage) data.append('backgroundImage', file);
  for (const file of uploads.entryImages) data.append('entryImages[]', file);
  for (const file of uploads.exitImages) data.append('exitImages[]', file);
  return data;
}
