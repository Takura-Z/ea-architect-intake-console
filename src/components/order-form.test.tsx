import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrderForm } from './order-form';

vi.mock('./turnstile', () => ({ Turnstile: ({ onToken }: { onToken: (value: string) => void }) => <button type="button" onClick={() => onToken('test-challenge')}>Verify challenge</button> }));
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
async function reachReview() {
  fireEvent.change(screen.getByLabelText(/Bot name/), { target: { value: 'Gold Hunter' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.change(screen.getByLabelText(/Entry logic/), { target: { value: 'Buy on H1 EMA crossover' } });
  fireEvent.change(screen.getByLabelText(/Exit logic/), { target: { value: 'Exit at stop loss' } });
  fireEvent.change(screen.getByLabelText(/Target assets/), { target: { value: 'XAUUSD' } });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.change(screen.getByLabelText(/Telegram handle or email/), { target: { value: '@goldtrader' } });
}
describe('Submission protection', () => {
  it('aborts a stalled request after 30 seconds without automatically retrying', async () => {
    const fetcher = vi.fn((_url: string, options: RequestInit) => new Promise<Response>((_resolve, reject) => options.signal?.addEventListener('abort', () => reject(new Error('timeout')))));
    vi.stubGlobal('fetch', fetcher); render(<OrderForm />); await reachReview();
    fireEvent.click(screen.getByRole('button', { name: 'Verify challenge' }));
    vi.useFakeTimers(); fireEvent.click(screen.getByRole('button', { name: 'Submit to Architect' }));
    const options = fetcher.mock.calls[0]?.[1];
    await act(() => vi.advanceTimersByTimeAsync(29999)); expect(options?.signal?.aborted).toBe(false);
    await act(() => vi.advanceTimersByTimeAsync(1)); expect(options?.signal?.aborted).toBe(true); expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it('does not allow submission until Turnstile succeeds', async () => {
    render(<OrderForm />); await reachReview();
    expect(screen.getByRole('button', { name: 'Submit to Architect' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Verify challenge' }));
    expect(screen.getByRole('button', { name: 'Submit to Architect' })).toBeEnabled();
  });
  it('sends one multipart request and clears the form after success', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 204 })); vi.stubGlobal('fetch', fetcher);
    render(<OrderForm />); await reachReview();
    fireEvent.click(screen.getByRole('button', { name: 'Verify challenge' }));
    const submit = screen.getByRole('button', { name: 'Submit to Architect' }); fireEvent.click(submit); fireEvent.click(submit);
    await screen.findByRole('button', { name: 'Start New Project' });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, options] = fetcher.mock.calls[0] ?? [];
    expect(url).toBe('/api/submit'); expect(options.method).toBe('POST'); expect(options.body).toBeInstanceOf(FormData);
    expect(options.body.get('botName')).toBe('Gold Hunter'); expect(options.body.get('cf-turnstile-response')).toBe('test-challenge');
    fireEvent.click(screen.getByRole('button', { name: 'Start New Project' }));
    expect(screen.getByLabelText(/Bot name/)).toHaveValue('');
  });
  it('keeps input after a failure and requires a fresh challenge before an explicit retry', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('private server error')).mockResolvedValueOnce(new Response(null, { status: 204 })); vi.stubGlobal('fetch', fetcher);
    render(<OrderForm />); await reachReview(); fireEvent.click(screen.getByRole('button', { name: 'Verify challenge' })); fireEvent.click(screen.getByRole('button', { name: 'Submit to Architect' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled());
    expect(screen.getByLabelText(/Telegram handle or email/)).toHaveValue('@goldtrader');
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Verify challenge' })); fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByRole('button', { name: 'Start New Project' }); expect(fetcher).toHaveBeenCalledTimes(2);
  });
});