// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  handleSubmission,
  methodNotAllowed,
  type SubmissionEnv,
} from "./submit";

const env: SubmissionEnv = {
  TURNSTILE_SECRET_KEY: "test-turnstile-secret",
  TELEGRAM_BOT_TOKEN: "test-telegram-token",
  TELEGRAM_CHAT_ID: "test-chat-id",
};

function orderFields() {
  return {
    botName: "Gold Bot",
    platform: "MT5",
    backgroundChoice: "Default simple terminal",
    experience: "Beginner",
    coding: "None",
    referral: "Social Media",
    entry: "Buy when the fast average crosses above the slow average.",
    exit: "Close at the stop loss or take profit.",
    assets: "XAUUSD",
    capital: "1000",
    slPct: "1",
    tpPct: "2",
    riskNotes: "No trading on Fridays.",
    contact: "@example",
    website: "",
    "cf-turnstile-response": "test-challenge-response",
  };
}

function submissionRequest(
  changes: Record<string, string> = {},
  files: Array<[string, File]> = [],
) {
  const body = new FormData();
  for (const [key, value] of Object.entries({ ...orderFields(), ...changes })) {
    body.append(key, value);
  }
  for (const [key, file] of files) body.append(key, file);
  return new Request("https://ea.example/api/submit", {
    method: "POST",
    headers: { Origin: "https://ea.example" },
    body,
  });
}

function mockExternalServices(turnstileSuccess = true) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("siteverify")) {
      return Response.json({ success: turnstileSuccess });
    }
    if (url.startsWith("https://api.telegram.org/")) {
      return Response.json({ ok: true });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe("submission request protection", () => {
  it("returns JSON 405 for non-POST methods", async () => {
    const response = methodNotAllowed();
    expect(response.status).toBe(405);
    expect(response.headers.get("Content-Type")).toBe("application/json");
    expect(await response.json()).toEqual({
      ok: false,
      error: "Method not allowed",
    });
  });

  it("rejects missing Worker bindings before making external requests", async () => {
    const fetchMock = mockExternalServices();
    const response = await handleSubmission(submissionRequest(), {});
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Server not configured",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a cross-origin request", async () => {
    const fetchMock = mockExternalServices();
    const request = new Request("https://ea.example/api/submit", {
      method: "POST",
      headers: { Origin: "https://attacker.example" },
    });
    const response = await handleSubmission(request, env);
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a honeypot submission without verifying or forwarding it", async () => {
    const fetchMock = mockExternalServices();
    const response = await handleSubmission(
      submissionRequest({ website: "bot-filled-this" }),
      env,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects an unsuccessful Turnstile verification", async () => {
    const fetchMock = mockExternalServices(false);
    const response = await handleSubmission(submissionRequest(), env);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Verification failed",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects requests declaring more than 25 MB", async () => {
    const fetchMock = mockExternalServices();
    const request = new Request("https://ea.example/api/submit", {
      method: "POST",
      headers: {
        Origin: "https://ea.example",
        "Content-Length": String(25 * 1024 * 1024 + 1),
      },
    });
    const response = await handleSubmission(request, env);
    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("server-side order validation", () => {
  it("rejects missing required fields", async () => {
    mockExternalServices();
    const response = await handleSubmission(
      submissionRequest({ botName: "   " }),
      env,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Missing fields",
    });
  });

  it("rejects an unsupported platform", async () => {
    mockExternalServices();
    const response = await handleSubmission(
      submissionRequest({ platform: "MT6" }),
      env,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Missing fields",
    });
  });

  it.each([
    ["capital", "9"],
    ["capital", "10000001"],
    ["slPct", "0.01"],
    ["slPct", "101"],
    ["tpPct", "0"],
    ["tpPct", "Infinity"],
  ])("rejects %s=%s", async (field, value) => {
    mockExternalServices();
    const response = await handleSubmission(
      submissionRequest({ [field]: value }),
      env,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Invalid numbers",
    });
  });
});

describe("image verification and Telegram delivery", () => {
  it("rejects a file whose bytes are not a supported image", async () => {
    mockExternalServices();
    const fake = new File(["not an image"], "chart.png", {
      type: "image/png",
    });
    const response = await handleSubmission(
      submissionRequest({}, [["entryImages[]", fake]]),
      env,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Unsupported file type",
    });
  });

  it("rejects an image larger than 5 MB", async () => {
    mockExternalServices();
    const oversized = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      "chart.png",
      { type: "image/png" },
    );
    const response = await handleSubmission(
      submissionRequest({}, [["entryImages[]", oversized]]),
      env,
    );
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Upload too large",
    });
  });

  it("forwards plain text and a verified PNG to Telegram", async () => {
    const fetchMock = mockExternalServices();
    const png = new File(
      [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
      "chart.png",
      { type: "image/png" },
    );
    const response = await handleSubmission(
      submissionRequest({}, [["entryImages[]", png]]),
      env,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(6);

    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls[0]).toContain("turnstile/v0/siteverify");
    expect(urls.filter((url) => url.endsWith("/sendMessage"))).toHaveLength(4);
    expect(urls.filter((url) => url.endsWith("/sendPhoto"))).toHaveLength(1);

    const headerBody = fetchMock.mock.calls[1]?.[1]?.body;
    expect(headerBody).toBeInstanceOf(FormData);
    expect((headerBody as FormData).get("text")).toContain("🤖 Bot: Gold Bot");
    expect((headerBody as FormData).get("parse_mode")).toBeNull();
  });

  it("returns a generic delivery error when Telegram rejects the header", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("siteverify")) return Response.json({ success: true });
      return Response.json({ ok: false }, { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await handleSubmission(submissionRequest(), env);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Delivery failed",
    });
  });
});
