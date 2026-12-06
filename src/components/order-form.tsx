import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCheck, CircleCheck, Code2, ImagePlus, Info, LoaderCircle, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Turnstile } from './turnstile';
import { clean, emptyUploads, initialOrder, limits, makePayload, validateFiles, validateOrder, type Order, type Uploads } from '@/lib/order';

const steps = ['Trading Bot Setup', 'Architecture', 'Risk & Capital', 'Review & Submit'];
function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const value = URL.createObjectURL(file); setUrl(value); return () => URL.revokeObjectURL(value); }, [file]);
  return url ? <img className="image-preview" src={url} alt={file.name} /> : null;
}
export function OrderForm() {
  const [order, setOrder] = useState<Order>({ ...initialOrder });
  const [uploads, setUploads] = useState<Uploads>(emptyUploads);
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Partial<Record<keyof Order, string>>>({});
  const [uploadErrors, setUploadErrors] = useState<Partial<Record<keyof Uploads, string>>>({});
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [status, setStatus] = useState<'idle' | 'sending' | 'error' | 'success'>('idle');
  const [receipt, setReceipt] = useState<{ botName: string; contact: string } | null>(null);
  const submitting = useRef(false);
  const request = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => () => request.current?.abort(), []);
  const onToken = useCallback((value: string) => setToken(value), []);
  const update = (key: keyof Order, value: string) => { setOrder(old => ({ ...old, [key]: value })); setErrors(old => ({ ...old, [key]: '' })); };
  const error = (key: keyof Order) => errors[key] ? <p id={`${key}-error`} className="error-text" role="alert">{errors[key]}</p> : null;
  const text = (key: keyof typeof limits, label: string, placeholder: string, required = false, area = false) => <label className="field" htmlFor={key}>
    <span className="field-label">{label} {required && <span className="required">*</span>}</span>
    {area ? <textarea className="control" id={key} value={order[key]} maxLength={limits[key]} placeholder={placeholder} onChange={e => update(key, e.target.value)} onBlur={() => update(key, clean(order[key]))} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined} /> : <input className="control" id={key} value={order[key]} maxLength={limits[key]} placeholder={placeholder} onChange={e => update(key, e.target.value)} onBlur={() => update(key, clean(order[key]))} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `${key}-error` : undefined} />}
    {area && <span className={`block mt-2 text-right text-[10px] ${order[key].length >= limits[key] * 0.9 ? 'text-destructive' : 'text-muted-foreground'}`} aria-live="polite">{order[key].length} / {limits[key]}</span>}{error(key)}
  </label>;
  const choices = (key: keyof Order, label: string, values: string[]) => <fieldset className="field"><legend className="field-label">{label}</legend><div className="radio-options">{values.map(value => <label className="radio-option" key={value}><input type="radio" name={key} value={value} checked={order[key] === value} onChange={() => { update(key, value); if (key === 'backgroundChoice' && value === 'Default simple terminal') { setUploads(old => ({ ...old, backgroundImage: [] })); setUploadErrors(old => ({ ...old, backgroundImage: '' })); } }} />{value}</label>)}</div>{error(key)}</fieldset>;
  const select = (key: keyof Order, label: string, values: string[]) => <label className="field" htmlFor={key}><span className="field-label">{label}</span><select id={key} className="control" value={order[key]} onChange={e => update(key, e.target.value)}>{values.map(value => <option key={value}>{value}</option>)}</select>{error(key)}</label>;
  const upload = (key: keyof Uploads, label: string) => <div><label className="upload-box" htmlFor={key}><ImagePlus size={19} /><span>{label}<span className="block text-[9px] mt-1">PNG, JPG, WebP · 5 MB each · {key === 'backgroundImage' ? '1 image' : 'up to 5 images'}</span></span></label><input className="sr-only" type="file" id={key} accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple={key !== 'backgroundImage'} onChange={e => {
    const files = Array.from(e.target.files ?? []);
    const total = Object.entries(uploads).reduce((count, [field, items]) => count + (field === key ? 0 : items.length), 0);
    const message = validateFiles(files, key === 'backgroundImage' ? 1 : 5, total);
    setUploadErrors(old => ({ ...old, [key]: message ?? '' }));
    if (!message && files.length) setUploads(old => ({ ...old, [key]: files }));
    e.target.value = '';
  }} />{uploadErrors[key] && <p className="error-text" role="alert">{uploadErrors[key]}</p>}<div className="flex flex-wrap gap-3 mt-3">{uploads[key].map((file, i) => <div key={`${file.name}-${file.lastModified}-${i}`} className="relative"><Preview file={file} /><Button type="button" variant="secondary" size="icon" className="absolute -top-2 -right-2 h-6 w-6" aria-label={`Remove ${file.name}`} title={`Remove ${file.name}`} onClick={() => setUploads(old => ({ ...old, [key]: old[key].filter((_, index) => index !== i) }))}><X /></Button></div>)}</div></div>;
  const advance = () => {
    const nextErrors = validateOrder(order, step);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { window.setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0); return; }
    setStep(old => Math.min(old + 1, 4));
  };
  async function submit() {
    if (submitting.current || !token) return;
    const allErrors = Object.assign({}, ...[1, 2, 3, 4].map(current => validateOrder(order, current)));
    if (Object.keys(allErrors).length) { setErrors(allErrors); for (const current of [1, 2, 3, 4]) { if (Object.keys(validateOrder(order, current)).length) { setStep(current); break; } } return; }
    for (const [key, files] of Object.entries(uploads)) { if (validateFiles(files, key === 'backgroundImage' ? 1 : 5, Object.values(uploads).reduce((n, items) => n + items.length, 0) - files.length)) return; }
    submitting.current = true;
    setStatus('sending');
    const controller = new AbortController();
    request.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch('/api/submit', { method: 'POST', body: makePayload(order, uploads, token), signal: controller.signal, redirect: 'error', credentials: 'omit' });
      if (!response.ok || response.headers.get('content-type')?.includes('text/html')) throw new Error('Submission failed');
      setReceipt({ botName: clean(order.botName), contact: clean(order.contact) });
      setOrder({ ...initialOrder }); setUploads(emptyUploads()); setErrors({}); setUploadErrors({}); setToken(''); setResetKey(old => old + 1); setStatus('success');
    } catch { setStatus('error'); setToken(''); setResetKey(old => old + 1); }
    finally { window.clearTimeout(timeout); submitting.current = false; request.current = null; }
  }
  if (status === 'success' && receipt) return <div className="form-shell py-16 px-6 text-center" role="status"><CircleCheck className="mx-auto text-primary mb-6" size={44} /><p className="eyebrow">REQUEST RECEIVED</p><h3 className="text-2xl font-bold mt-4">Architecture Submitted!</h3><p className="mt-4 text-sm break-words">{receipt.botName} is now in the queue.</p><p className="text-xs text-muted-foreground mt-4 leading-loose break-words">I'll review your strategy and contact you on WhatsApp or at {receipt.contact} with a quote and next steps.</p><Button variant="terminal" className="mt-8" onClick={() => { setReceipt(null); setStatus('idle'); setStep(1); setResetKey(old => old + 1); }}>Start New Project<ArrowRight /></Button></div>;
  return <div className="form-shell">
    <div className="form-top"><span className="flex items-center gap-2"><Code2 size={14} /> NEW PROJECT / STRATEGY INTAKE</span><span className="text-primary">STEP 0{step} / 04</span></div>
    <div className="progress-track" role="progressbar" aria-label="Order progress" aria-valuenow={step} aria-valuemin={0} aria-valuemax={4}><div className={`progress-fill progress-${step}`} /></div>
    <div className="form-layout"><aside className="form-sidebar" aria-label="Order steps">{steps.map((name, i) => <div className={`step-item ${step === i + 1 ? 'active' : ''} ${step > i + 1 ? 'completed' : ''}`} key={name} aria-current={step === i + 1 ? 'step' : undefined}><span className="step-number">{step > i + 1 ? <Check size={13} /> : `0${i + 1}`}</span><span>{name}</span></div>)}<div className="hidden md:block mt-8 pt-6 border-t border-border"><ShieldCheck size={19} className="text-primary mb-3" /><p className="text-[10px] text-muted-foreground leading-loose">Your strategy.<br />Your intellectual property.</p></div></aside>
      <form className="form-main" ref={form} noValidate onSubmit={e => { e.preventDefault(); if (step < 4) advance(); else if (status !== 'error') void submit(); }}>
        <h3>{steps[step - 1]}</h3><p className="form-caption">{['Let’s start with the foundation of your trading bot.', 'Define the rules. Be as specific as your strategy requires.', 'Set the boundaries that protect your trading account.', 'One final check before your strategy goes to the architect.'][step - 1]}</p>
        {step === 1 && <><div className="environment-banner"><Info size={15} className="shrink-0" /><span>Development environment: MetaTrader 5 (MT5) mainly, MT4 on request.</span></div>{text('botName', 'Bot name', 'e.g. Alpha Bot, Gold Hunter, ScalpMaster Pro', true)}{choices('platform', 'Trading platform', ['MT5', 'MT4'])}{choices('backgroundChoice', 'Background for your EA', ['Upload my own image', 'Default simple terminal'])}{order.backgroundChoice === 'Upload my own image' && upload('backgroundImage', 'Upload your EA background')}<div className="grid sm:grid-cols-2 gap-x-5">{select('experience', 'Trading experience', ['Beginner', 'Intermediate', 'Professional'])}{select('coding', 'Programming knowledge', ['None', 'Basic', 'Coder'])}</div>{select('referral', 'Where did you hear about us?', ['Social Media', 'Friend', 'Search', 'Other'])}</>}
        {step === 2 && <>{text('entry', 'Entry logic (include timeframes)', 'Describe exactly when your bot should enter a trade, including indicators, conditions and timeframes.', true, true)}{upload('entryImages', 'Attach entry screenshots (optional)')}{text('exit', 'Exit logic', 'Describe when and how your bot should close a trade.', true, true)}{upload('exitImages', 'Attach exit screenshots (optional)')}{text('assets', 'Target assets', 'e.g. XAUUSD, EURUSD, US30', true)}</>}
        {step === 3 && <><div className="grid sm:grid-cols-2 gap-x-5">{([['capital', 'Initial trading capital ($)', 10, 10000000], ['slPct', 'Stop Loss (% of account)', 0.1, 100], ['tpPct', 'Take Profit (% of account)', 0.1, 100]] as const).map(([key, label, min, max]) => <label className="field" key={key} htmlFor={key}><span className="field-label">{label} <span className="required">*</span></span><input id={key} className="control" type="number" min={min} max={max} step="any" value={order[key]} onChange={e => update(key, e.target.value)} aria-invalid={Boolean(errors[key])} />{error(key)}</label>)}</div>{text('riskNotes', 'Specific risk rules (optional)', 'e.g. No trading on Fridays, max 3 trades per day. Mention any extra features you want here (grid, trailing stop, news filter, etc.)', false, true)}</>}
        {step === 4 && <><dl className="mt-6">{([['Bot name', order.botName], ['Platform', order.platform], ['EA background', order.backgroundChoice], ['Experience', order.experience], ['Programming', order.coding], ['Referral', order.referral], ['Entry logic', order.entry], ['Exit logic', order.exit], ['Target assets', order.assets], ['Initial capital', `$${Number(order.capital).toLocaleString()}`], ['Stop Loss', `${order.slPct}%`], ['Take Profit', `${order.tpPct}%`], ['Risk rules', order.riskNotes || 'None specified']] as const).map(([label, value]) => <div className="summary-row" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{Object.entries(uploads).map(([key, files]) => files.length ? <div key={key} className="mt-5"><p className="text-xs text-muted-foreground mb-3">{key === 'backgroundImage' ? 'EA background' : key === 'entryImages' ? 'Entry screenshots' : 'Exit screenshots'}</p><div className="flex flex-wrap gap-3">{files.map((file, i) => <Preview key={`${file.name}-${i}`} file={file} />)}</div></div> : null)}{text('contact', 'Email', 'you@example.com', true)}{text('whatsapp', 'WhatsApp number (with country code)', '+27 82 123 4567', true)}<div className="honeypot" aria-hidden="true"><label htmlFor="website">Website</label><input id="website" name="website" value={order.website} onChange={e => update('website', e.target.value)} tabIndex={-1} autoComplete="off" maxLength={100} /></div><Turnstile onToken={onToken} resetKey={resetKey} />{status === 'error' && <div role="alert" className="mt-4"><p className="error-text">Something went wrong, please try again</p><Button type="button" variant="outline" className="mt-3" disabled={!token} onClick={() => void submit()}>Retry<ArrowRight /></Button></div>}</>}
        <div className="form-actions"><span>{step > 1 ? <Button type="button" variant="ghost" disabled={status === 'sending'} onClick={() => { setStep(old => old - 1); setStatus('idle'); setToken(''); }}><ArrowLeft />Back</Button> : <span className="flex items-center gap-2 text-[10px] text-muted-foreground"><LockKeyhole size={12} />PRIVATE & SECURE</span>}</span><Button type="submit" variant="terminal" className="h-11 px-5" disabled={status === 'sending' || (step === 4 && (!token || status === 'error'))}>{status === 'sending' ? <><LoaderCircle className="animate-spin" />Submitting…</> : step === 4 ? <><CheckCheck />Submit to Architect</> : <>Next<ArrowRight /></>}</Button></div>
      </form>
    </div>
  </div>;
}
