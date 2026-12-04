const MAX_TOTAL = 25 * 1024 * 1024; // whole request
const MAX_FILE = 5 * 1024 * 1024;   // per image
const MAX_FILES = 12;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

// strip control characters (keeps tab, newline, carriage return)
const clean = (v, max) =>
  typeof v === "string"
    ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max)
    : "";

const oneOf = (v, list) => (list.includes(v) ? v : null);

// identify real image type from the first bytes, ignoring name and MIME
async function sniff(file) {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
    return { type: "image/png", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return { type: "image/jpeg", ext: "jpg" };
  if (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  )
    return { type: "image/webp", ext: "webp" };
  return null;
}

async function tg(env, method, fields) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  const res = await fetch(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`,
    { method: "POST", body: fd }
  );
  return res.ok;
}

async function sendText(env, text) {
  return tg(env, "sendMessage", {
    chat_id: env.TELEGRAM_CHAT_ID,
    text: text.slice(0, 4000),
  });
}

async function sendImage(env, label, file, info, index) {
  const blob = new Blob([await file.arrayBuffer()], { type: info.type });
  const filename = `${label}-${index}.${info.ext}`;
  const make = (field) => {
    const fd = new FormData();
    fd.append("chat_id", env.TELEGRAM_CHAT_ID);
    fd.append("caption", `${label} ${index}`);
    fd.append(field, blob, filename);
    return fd;
  };
  const url = (m) => `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${m}`;
  let res = await fetch(url("sendPhoto"), { method: "POST", body: make("photo") });
  if (!res.ok) res = await fetch(url("sendDocument"), { method: "POST", body: make("document") });
  return res.ok;
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID || !env.TURNSTILE_SECRET_KEY) {
      return json({ ok: false, error: "Server not configured" }, 500);
    }

    // same-origin only
    const origin = request.headers.get("Origin");
    if (origin !== new URL(request.url).origin) {
      return json({ ok: false, error: "Forbidden" }, 403);
    }

    const len = Number(request.headers.get("Content-Length") || 0);
    if (len > MAX_TOTAL) return json({ ok: false, error: "Upload too large" }, 413);

    const ctype = request.headers.get("Content-Type") || "";
    if (!ctype.startsWith("multipart/form-data")) {
      return json({ ok: false, error: "Bad request" }, 400);
    }

    const form = await request.formData();

    // honeypot: pretend success so bots learn nothing
    if (clean(form.get("website"), 200)) return json({ ok: true });

    // Turnstile
    const token = clean(form.get("cf-turnstile-response"), 4096);
    if (!token) return json({ ok: false, error: "Verification failed" }, 400);
    const vf = new FormData();
    vf.append("secret", env.TURNSTILE_SECRET_KEY);
    vf.append("response", token);
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip) vf.append("remoteip", ip);
    const vres = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: vf,
    });
    const vdata = await vres.json();
    if (!vdata.success) return json({ ok: false, error: "Verification failed" }, 400);

    // validate fields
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
    const capital = Number(form.get("capital"));
    const slPct = Number(form.get("slPct"));
    const tpPct = Number(form.get("tpPct"));

    if (!botName || !platform || !entry || !exit || !assets || !contact) {
      return json({ ok: false, error: "Missing fields" }, 400);
    }
    if (!Number.isFinite(capital) || capital < 10 || capital > 10000000 ||
        !Number.isFinite(slPct) || slPct < 0.1 || slPct > 100 ||
        !Number.isFinite(tpPct) || tpPct < 0.1 || tpPct > 100) {
      return json({ ok: false, error: "Invalid numbers" }, 400);
    }

    // collect and verify files
    const grab = (name, max) =>
      [...form.getAll(name), ...form.getAll(`${name}[]`)]
        .filter((f) => f instanceof File && f.size > 0)
        .slice(0, max);
    const groups = [
      ["Background", grab("backgroundImage", 1)],
      ["Entry", grab("entryImages", 5)],
      ["Exit", grab("exitImages", 5)],
    ];
    const total = groups.reduce((n, [, fs]) => n + fs.length, 0);
    if (total > MAX_FILES) return json({ ok: false, error: "Too many files" }, 400);

    let bytes = 0;
    const verified = [];
    for (const [label, files] of groups) {
      let i = 1;
      for (const f of files) {
        bytes += f.size;
        if (f.size > MAX_FILE || bytes > MAX_TOTAL) {
          return json({ ok: false, error: "Upload too large" }, 413);
        }
        const info = await sniff(f);
        if (!info) return json({ ok: false, error: "Unsupported file type" }, 400);
        verified.push({ label, file: f, info, index: i++ });
      }
    }

    // send to Telegram (plain text, no markup = no injection)
    const okHeader = await sendText(env,
      `🏛️ NEW EA ORDER\n\n` +
      `🤖 Bot: ${botName}\n` +
      `🖥️ Platform: ${platform}\n` +
      `👤 Client: ${contact}\n` +
      `🏦 Capital: $${capital}\n` +
      `🛠️ Assets: ${assets}\n` +
      `📏 Risk: SL ${slPct}% | TP ${tpPct}%\n` +
      `🧠 Experience: ${experience} | Code: ${coding}\n` +
      `📣 Heard via: ${referral}\n` +
      `🎨 Background: ${backgroundChoice}`
    );
    if (!okHeader) return json({ ok: false, error: "Delivery failed" }, 502);

    await sendText(env, `📝 ENTRY LOGIC\n\n${entry}`);
    await sendText(env, `🚪 EXIT LOGIC\n\n${exit}`);
    await sendText(env, `⚠️ SPECIFIC RISK RULES / EXTRAS\n\n${riskNotes || "None"}`);

    for (const v of verified) {
      await sendImage(env, v.label, v.file, v.info, v.index);
    }

    return json({ ok: true });
  } catch (e) {
    return json({ ok: false, error: "Server error" }, 500);
  }
}

export const onRequest = () => json({ ok: false, error: "Method not allowed" }, 405);
