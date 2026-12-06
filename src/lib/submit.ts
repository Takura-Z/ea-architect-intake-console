const MAX_TOTAL = 25 * 1024 * 1024; // whole request
const MAX_FILE = 5 * 1024 * 1024; // per image
const MAX_FILES = 12;

export type SubmissionEnv = {
  TURNSTILE_SECRET_KEY?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
};

type ImageInfo = {
  type: "image/png" | "image/jpeg" | "image/webp";
  ext: "png" | "jpg" | "webp";
};

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

// Strip control characters (keeps tab, newline and carriage return).
const clean = (value: unknown, max: number) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .trim()
        .slice(0, max)
    : "";

const oneOf = <T extends string>(value: string, list: readonly T[]): T | null =>
  list.includes(value as T) ? (value as T) : null;

// Identify the real image type from its first bytes, ignoring name and MIME.
async function sniff(file: File): Promise<ImageInfo | null> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { type: "image/png", ext: "png" };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { type: "image/jpeg", ext: "jpg" };
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { type: "image/webp", ext: "webp" };
  }
  return null;
}

async function telegram(
  env: SubmissionEnv,
  method: string,
  fields: Record<string, string>,
) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  const response = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
    { method: "POST", body: data },
  );
  return response.ok;
}

async function sendText(env: SubmissionEnv, text: string) {
  return telegram(env, "sendMessage", {
    chat_id: env.TELEGRAM_CHAT_ID ?? "",
    text: text.slice(0, 4000),
  });
}

async function sendImage(
  env: SubmissionEnv,
  label: string,
  file: File,
  info: ImageInfo,
  index: number,
) {
  const blob = new Blob([await file.arrayBuffer()], { type: info.type });
  const filename = `${label}-${index}.${info.ext}`;
  const makeBody = (field: string) => {
    const data = new FormData();
    data.append("chat_id", env.TELEGRAM_CHAT_ID ?? "");
    data.append("caption", `${label} ${index}`);
    data.append(field, blob, filename);
    return data;
  };
  const url = (method: string) =>
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`;
  let response = await fetch(url("sendPhoto"), {
    method: "POST",
    body: makeBody("photo"),
  });
  if (!response.ok) {
    response = await fetch(url("sendDocument"), {
      method: "POST",
      body: makeBody("document"),
    });
  }
  return response.ok;
}

export async function handleSubmission(
  request: Request,
  env: SubmissionEnv,
): Promise<Response> {
  try {
    if (
      !env.TELEGRAM_BOT_TOKEN ||
      !env.TELEGRAM_CHAT_ID ||
      !env.TURNSTILE_SECRET_KEY
    ) {
      return json({ ok: false, error: "Server not configured" }, 500);
    }

    // Same-origin only.
    const origin = request.headers.get("Origin");
    if (origin !== new URL(request.url).origin) {
      return json({ ok: false, error: "Forbidden" }, 403);
    }

    const length = Number(request.headers.get("Content-Length") || 0);
    if (length > MAX_TOTAL) {
      return json({ ok: false, error: "Upload too large" }, 413);
    }

    const contentType = request.headers.get("Content-Type") || "";
    if (!contentType.startsWith("multipart/form-data")) {
      return json({ ok: false, error: "Bad request" }, 400);
    }

    const form = await request.formData();

    // Honeypot: pretend success so bots learn nothing.
    if (clean(form.get("website"), 200)) return json({ ok: true });

    // Verify Turnstile with the server-held secret.
    const token = clean(form.get("cf-turnstile-response"), 4096);
    if (!token) {
      return json({ ok: false, error: "Verification failed" }, 400);
    }
    const verificationBody = new FormData();
    verificationBody.append("secret", env.TURNSTILE_SECRET_KEY);
    verificationBody.append("response", token);
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) verificationBody.append("remoteip", ip);
    const verificationResponse = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { method: "POST", body: verificationBody },
    );
    const verification = (await verificationResponse.json()) as {
      success?: unknown;
    };
    if (!verification.success) {
      return json({ ok: false, error: "Verification failed" }, 400);
    }

    const botName = clean(form.get("botName"), 60);
    const platform = oneOf(clean(form.get("platform"), 10), ["MT5", "MT4"]);
    const backgroundChoice = clean(form.get("backgroundChoice"), 60);
    const experience = clean(form.get("experience"), 30);
    const coding = clean(form.get("coding"), 30);
    const referral = clean(form.get("referral"), 30);
    const entry = clean(form.get("entry"), 1500);
    const exit = clean(form.get("exit"), 1000);
    const assets = clean(form.get("assets"), 50);
    const riskNotes = clean(form.get("riskNotes"), 300);
    const contact = clean(form.get("contact"), 100);
    const whatsapp = clean(form.get("whatsapp"), 25);
    const capital = Number(form.get("capital"));
    const slPct = Number(form.get("slPct"));
    const tpPct = Number(form.get("tpPct"));

    if (!botName || !platform || !entry || !exit || !assets || !contact || !whatsapp) {
      return json({ ok: false, error: "Missing fields" }, 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact) || !/^\+?[0-9 ()-]{7,20}$/.test(whatsapp)) {
      return json({ ok: false, error: "Invalid contact details" }, 400);
    }
    if (
      !Number.isFinite(capital) ||
      capital < 10 ||
      capital > 10000000 ||
      !Number.isFinite(slPct) ||
      slPct < 0.1 ||
      slPct > 100 ||
      !Number.isFinite(tpPct) ||
      tpPct < 0.1 ||
      tpPct > 100
    ) {
      return json({ ok: false, error: "Invalid numbers" }, 400);
    }

    // Collect and verify files.
    const grab = (name: string, max: number) =>
      [...form.getAll(name), ...form.getAll(`${name}[]`)]
        .filter((file): file is File => file instanceof File && file.size > 0)
        .slice(0, max);
    const groups: Array<[string, File[]]> = [
      ["Background", grab("backgroundImage", 1)],
      ["Entry", grab("entryImages", 5)],
      ["Exit", grab("exitImages", 5)],
    ];
    const total = groups.reduce((count, [, files]) => count + files.length, 0);
    if (total > MAX_FILES) {
      return json({ ok: false, error: "Too many files" }, 400);
    }

    let bytes = 0;
    const verified: Array<{
      label: string;
      file: File;
      info: ImageInfo;
      index: number;
    }> = [];
    for (const [label, files] of groups) {
      let index = 1;
      for (const file of files) {
        bytes += file.size;
        if (file.size > MAX_FILE || bytes > MAX_TOTAL) {
          return json({ ok: false, error: "Upload too large" }, 413);
        }
        const info = await sniff(file);
        if (!info) {
          return json({ ok: false, error: "Unsupported file type" }, 400);
        }
        verified.push({ label, file, info, index: index++ });
      }
    }

    // Send plain text to Telegram, without markup or injection.
    const headerSent = await sendText(
      env,
      `🏛️ NEW EA ORDER\n\n` +
        `🤖 Bot: ${botName}\n` +
        `🖥️ Platform: ${platform}\n` +
        `📧 Email: ${contact}\n` +
        `💬 WhatsApp: ${whatsapp}\n` +
        `🏦 Capital: $${capital}\n` +
        `🛠️ Assets: ${assets}\n` +
        `📏 Risk: SL ${slPct}% | TP ${tpPct}%\n` +
        `🧠 Experience: ${experience} | Code: ${coding}\n` +
        `📣 Heard via: ${referral}\n` +
        `🎨 Background: ${backgroundChoice}`,
    );
    if (!headerSent) {
      return json({ ok: false, error: "Delivery failed" }, 502);
    }

    await sendText(env, `📝 ENTRY LOGIC\n\n${entry}`);
    await sendText(env, `🚪 EXIT LOGIC\n\n${exit}`);
    await sendText(
      env,
      `⚠️ SPECIFIC RISK RULES / EXTRAS\n\n${riskNotes || "None"}`,
    );

    for (const image of verified) {
      await sendImage(
        env,
        image.label,
        image.file,
        image.info,
        image.index,
      );
    }

    return json({ ok: true });
  } catch {
    return json({ ok: false, error: "Server error" }, 500);
  }
}

export const methodNotAllowed = () =>
  json({ ok: false, error: "Method not allowed" }, 405);
