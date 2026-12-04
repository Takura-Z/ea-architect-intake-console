declare module "cloudflare:workers" {
  export const env: {
    readonly TURNSTILE_SECRET_KEY?: string;
    readonly TELEGRAM_BOT_TOKEN?: string;
    readonly TELEGRAM_CHAT_ID?: string;
  };
}
