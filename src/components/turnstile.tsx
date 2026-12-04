import { useEffect, useRef } from 'react';
type TurnstileApi = { render: (element: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void; reset: (id: string) => void };
declare global { interface Window { turnstile?: TurnstileApi; } }
export function Turnstile({ onToken, resetKey }: { onToken: (token: string) => void; resetKey: number }) {
  const host = useRef<HTMLDivElement>(null);
  const siteKey = import.meta.env['VITE_TURNSTILE_SITE_KEY'];
  useEffect(() => {
    if (!siteKey) return;
    let widget: string | undefined;
    let disposed = false;
    let script = document.querySelector<HTMLScriptElement>('script[data-turnstile]');
    const render = () => {
      if (disposed || !host.current || !window.turnstile || widget) return;
      widget = window.turnstile.render(host.current, { sitekey: siteKey, theme: 'dark', size: 'flexible', callback: onToken, 'expired-callback': () => onToken(''), 'error-callback': () => { onToken(''); return true; } });
    };
    if (!script) { script = document.createElement('script'); script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; script.async = true; script.defer = true; script.dataset['turnstile'] = 'true'; document.head.appendChild(script); }
    script.addEventListener('load', render);
    const timer = window.setInterval(render, 250);
    render();
    return () => { disposed = true; window.clearInterval(timer); script?.removeEventListener('load', render); if (widget && window.turnstile) window.turnstile.remove(widget); };
  }, [siteKey, onToken, resetKey]);
  return <div className="mt-6 min-h-16"><div ref={host} />{!siteKey && <p className="text-xs text-warning leading-relaxed">Security verification is not configured yet. Submission is currently unavailable.</p>}</div>;
}