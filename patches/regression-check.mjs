#!/usr/bin/env node
/**
 * regression-check.mjs — behavioural regression gate for the `patched` fork fixes.
 *
 * Runs WITHOUT vitest (the repo has no vitest dependency) by importing the
 * fork sources directly. Verifies the fork-only fixes survive every
 * upstream merge:
 *   - always-pair functionCall/functionResponse (native upstream since v0.5.104)
 *   - hasSubstantiveParts thinking-only drop (fork-only)
 *   - view_image inlineData injection (fork-only)
 *   - normalizeGeminiContents terminal guards + Gemini-4 handling (upstream)
 *   - estimateInputTokens leaves base64 data URLs out of the estimate (P13, fork-only)
 *   - every fork-changed runtime source file parses (syntax gate, section 0)
 *   - P2 cancel() usage finalization and P1 reasoning-only guard (stream.js, sections 13-14)
 *
 * The import chain reaches `@/lib/...` aliases (via thoughtSignatureStore →
 * src/lib/db). On Windows a directory junction node_modules/@ → ../src resolves
 * them; this script creates it automatically if missing. Run from repo root:
 *
 *   node patches/regression-check.mjs
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Bootstrap the `@` alias junction (idempotent, local-only, node_modules is gitignored).
const junction = path.join(ROOT, "node_modules", "@");
const target = path.join(ROOT, "src");
if (!fs.existsSync(junction)) {
  fs.symlinkSync(target, junction, "junction");
  console.log("(created node_modules/@ junction → src for @/ alias resolution)");
}

const { openaiToAntigravityRequest, openaiToGeminiRequest } = await import(
  pathToFileURL(path.join(ROOT, "open-sse/translator/request/openai-to-gemini.js"))
);
const { estimateInputTokens } = await import(
  pathToFileURL(path.join(ROOT, "open-sse/utils/usageTracking.js"))
);
const { normalizeGeminiContents } = await import(
  pathToFileURL(path.join(ROOT, "open-sse/translator/formats/gemini.js"))
);
const { FORMATS } = await import(
  pathToFileURL(path.join(ROOT, "open-sse/translator/formats.js"))
);

const TOOLS = [
  { type: "function", function: { name: "bash", description: "Run a command", parameters: { type: "object", properties: { command: { type: "string" } }, required: ["command"] } } },
  { type: "function", function: { name: "edit", description: "Edit a file", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } } },
];

function pairIds(envelope) {
  const calls = [], responses = [], imageParts = [];
  for (const c of envelope?.request?.contents || []) {
    for (const p of c.parts || []) {
      if (p.functionCall) calls.push(p.functionCall.id);
      if (p.functionResponse) responses.push(p.functionResponse.id);
      if (p.inlineData) imageParts.push(p);
    }
  }
  return { calls, responses, imageParts };
}

let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log(`  OK  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}${extra ? " — " + extra : ""}`); }
}

function expectFullyPaired(envelope, name) {
  const { calls, responses } = pairIds(envelope);
  const missing = calls.filter((id) => !responses.includes(id));
  check(name, missing.length === 0, `unpaired call ids: ${missing.join(",")}`);
}

// 0. Syntax gate: every runtime source the fork changed must parse.
//    Added 2026-12-19. open-sse/utils/stream.js had been unparsable since the
//    v0.5.95 merge (finalizeUsageTracking was missing its closing `};`) and
//    open-sse/handlers/imageProviders/index.js had an unquoted `inferhub-image`
//    object key. Neither file was on this script's import chain, so the checks
//    below never noticed for ten weeks while the npm build (upstream + runtime
//    patches) kept working.
//    Files = fixed list of the fork's source-level patches, widened with
//    `git diff --name-only upstream/master` when that remote is configured.
{
  const files = new Set([
    "open-sse/executors/antigravity.js",
    "open-sse/handlers/chatCore/streamingHandler.js",
    "open-sse/handlers/imageProviders/index.js",
    "open-sse/handlers/imageProviders/openai.js",
    "open-sse/providers/capabilities.js",
    "open-sse/providers/registry/antigravity.js",
    "open-sse/providers/registry/index.js",
    "open-sse/providers/registry/inferhub.js",
    "open-sse/services/capacityAdapter.js",
    "open-sse/translator/formats/openai.js",
    "open-sse/translator/request/openai-responses.js",
    "open-sse/translator/request/openai-to-gemini.js",
    "open-sse/utils/proxyFetch.js",
    "open-sse/utils/stream.js",
    "open-sse/utils/streamHandler.js",
    "open-sse/utils/usageTracking.js",
    "src/app/(dashboard)/dashboard/cli-tools/components/AntigravityToolCard.js",
    "src/app/(dashboard)/dashboard/profile/page.js",
    "src/mitm/config.js",
    "src/mitm/server.js",
    "src/shared/components/ThemeToggle.js",
    "src/shared/constants/mitmToolHosts.js",
    "src/shared/hooks/useTheme.js",
    "src/sse/services/auth.js",
    "src/store/themeStore.js",
  ]);
  try {
    const diverged = execFileSync("git", ["diff", "--name-only", "upstream/master", "--", "open-sse", "src", "cli"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    for (const f of diverged.split("\n")) if (/\.(js|mjs|cjs)$/.test(f)) files.add(f.trim());
  } catch { /* no `upstream` remote configured: the fixed list still covers the source-level patches */ }
  const list = [...files].filter((f) => fs.existsSync(path.join(ROOT, f)));

  const errors = [];
  let parser = null;
  try {
    // acorn + acorn-jsx ship as transitive dependencies (eslint / next). node --check
    // cannot take JSX, and the fork changes JSX files too (theme switcher).
    const require = createRequire(path.join(ROOT, "package.json"));
    parser = require("acorn").Parser.extend(require("acorn-jsx")());
  } catch { /* reported below */ }

  if (parser) {
    for (const f of list) {
      try {
        parser.parse(fs.readFileSync(path.join(ROOT, f), "utf8"), { ecmaVersion: "latest", sourceType: "module" });
      } catch (e) {
        errors.push(`${f}:${e.loc?.line ?? "?"} ${e.message}`);
      }
    }
  }
  check(`syntax: ${list.length} fork-changed runtime file(s) parse`, parser !== null && errors.length === 0,
    parser ? errors.join(" | ") : "acorn is not installed in the fork (run `npm install`); JSX files cannot be verified with node --check");
}

// 1. empty tool result still paired
{
  const out = openaiToAntigravityRequest("gemini-3.8-flash-high", {
    model: "x",
    messages: [
      { role: "system", content: "You are a coding agent." },
      { role: "user", content: "list files" },
      { role: "assistant", content: null, tool_calls: [{ id: "bash-1-0", type: "function", function: { name: "bash", arguments: '{"command":"ls"}' } }] },
      { role: "tool", tool_call_id: "bash-1-0", content: "" },
      { role: "user", content: "thanks" },
    ],
    tools: TOOLS,
  }, true, null);
  expectFullyPaired(out, "empty tool result still gets functionResponse");
}

// 2. null tool result still paired
{
  const out = openaiToAntigravityRequest("gemini-3.8-flash-high", {
    model: "x",
    messages: [
      { role: "system", content: "You are a coding agent." },
      { role: "user", content: "edit file" },
      { role: "assistant", content: null, tool_calls: [{ id: "edit-1-0", type: "function", function: { name: "edit", arguments: '{"path":"a.txt"}' } }] },
      { role: "tool", tool_call_id: "edit-1-0", content: null },
      { role: "user", content: "ok" },
    ],
    tools: TOOLS,
  }, true, null);
  expectFullyPaired(out, "null tool result still gets functionResponse");
}

// 3. parallel calls, one empty → all paired
{
  const out = openaiToAntigravityRequest("gemini-3.8-flash-high", {
    model: "x",
    messages: [
      { role: "system", content: "You are a coding agent." },
      { role: "user", content: "do two things" },
      { role: "assistant", content: null, tool_calls: [
        { id: "bash-1-0", type: "function", function: { name: "bash", arguments: '{"command":"ls"}' } },
        { id: "bash-1-1", type: "function", function: { name: "bash", arguments: '{"command":"true"}' } },
      ] },
      { role: "tool", tool_call_id: "bash-1-0", content: "file1" },
      { role: "tool", tool_call_id: "bash-1-1", content: "" },
      { role: "user", content: "continue" },
    ],
    tools: TOOLS,
  }, true, null);
  expectFullyPaired(out, "parallel calls with one empty result keep ALL pairs");
  const { calls, responses } = pairIds(out);
  check("parallel: 2 calls / 2 responses", calls.length === 2 && responses.length === 2, `calls=${calls.length} responses=${responses.length}`);
}

// 4. tool call with NO result message at all → synthetic response (upstream resp="")
{
  const out = openaiToAntigravityRequest("gemini-3.8-flash-high", {
    model: "x",
    messages: [
      { role: "system", content: "You are a coding agent." },
      { role: "user", content: "interrupted run" },
      { role: "assistant", content: null, tool_calls: [{ id: "bash-1-0", type: "function", function: { name: "bash", arguments: '{"command":"sleep 999"}' } }] },
      { role: "user", content: "[interrupted] stop" },
    ],
    tools: TOOLS,
  }, true, null);
  expectFullyPaired(out, "call with NO result message gets synthetic functionResponse");
}

// 5. thinking-only assistant turn dropped from contents (fork-only fix)
{
  const out = openaiToAntigravityRequest("gemini-3.8-flash-high", {
    model: "x",
    messages: [
      { role: "system", content: "You are a coding agent." },
      { role: "user", content: "list files" },
      { role: "assistant", content: "", reasoning_content: "I will enumerate the directory." },
      { role: "user", content: "Reply OK" },
    ],
  }, true, null);
  const models = (out?.request?.contents || []).filter((c) => c.role === "model");
  check("reasoning-only assistant turn is dropped", models.length === 0, `model contents=${models.length}`);
}

// 6. reasoning + text kept
{
  const out = openaiToAntigravityRequest("gemini-3.8-flash-high", {
    model: "x",
    messages: [
      { role: "system", content: "You are a coding agent." },
      { role: "user", content: "list files" },
      { role: "assistant", content: "Two files found.", reasoning_content: "Enumerating." },
      { role: "user", content: "Reply OK" },
    ],
  }, true, null);
  const models = (out?.request?.contents || []).filter((c) => c.role === "model");
  check("reasoning + text keeps MODEL content", models.length === 1 && models[0].parts.some((p) => p.text === "Two files found."));
}

// 7. view_image: array tool result with data: URL → inlineData part next to functionResponse (fork-only fix)
{
  const dataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==";
  const out = openaiToAntigravityRequest("gemini-3.8-flash-high", {
    model: "x",
    messages: [
      { role: "system", content: "You are a coding agent." },
      { role: "user", content: "look at the image" },
      { role: "assistant", content: null, tool_calls: [{ id: "view_image-1-0", type: "function", function: { name: "view_image", arguments: '{"path":"a.png"}' } }] },
      { role: "tool", tool_call_id: "view_image-1-0", content: [
        { type: "image_url", image_url: { url: dataUrl } },
        { type: "text", text: "the screenshot" },
      ] },
      { role: "user", content: "what do you see?" },
    ],
    tools: TOOLS,
  }, true, null);
  expectFullyPaired(out, "view_image turn stays paired");
  const { imageParts } = pairIds(out);
  check("view_image emits inlineData part", imageParts.length === 1 && imageParts[0].inlineData.mime_type === "image/png", `imageParts=${imageParts.length}`);
}

// 8. normalizeGeminiContents: terminal model turn gets a trailing user turn
{
  const out = normalizeGeminiContents([
    { role: "user", parts: [{ text: "hi" }] },
    { role: "model", parts: [{ text: "hello" }] },
  ]);
  check("normalize: terminal model turn gets trailing user turn", out.length === 3 && out[2].role === "user");
}

// 9. normalizeGeminiContents: terminal functionCall gets functionResponse
{
  const out = normalizeGeminiContents([
    { role: "user", parts: [{ text: "run" }] },
    { role: "model", parts: [{ functionCall: { id: "call_1", name: "search", args: { q: "x" } } }] },
  ], "gemini-3.8-flash-high");
  const last = out.at(-1);
  check("normalize: terminal functionCall gets functionResponse", last?.role === "user" && last.parts[0]?.functionResponse?.id === "call_1");
}

// 10. Gemini 4: functionResponse parts move last in merged user turns
{
  const out = normalizeGeminiContents([
    { role: "user", parts: [{ text: "run" }] },
    { role: "model", parts: [{ functionCall: { id: "call_1", name: "s" } }] },
    { role: "user", parts: [{ text: "note" }, { functionResponse: { id: "call_1", name: "s", response: { result: "ok" } } }] },
    { role: "user", parts: [{ text: "continue" }] },
  ], "gemini-4-pro");
  const merged = out.filter((c) => c.role === "user").at(-1);
  const lastPart = merged.parts.at(-1);
  check("gemini-4: functionResponse moves last in merged turn", lastPart?.functionResponse !== undefined, JSON.stringify(lastPart)?.slice(0, 80));
}

// 11. Gemini 4 sampling params dropped, older Gemini keeps them
{
  const g4 = openaiToGeminiRequest("gemini-4-pro", {
    model: "gemini-4-pro",
    messages: [{ role: "user", content: "hi" }],
    temperature: 0.5, top_p: 0.9,
  }, false, null);
  check("gemini-4: temperature/topP dropped", g4?.generationConfig?.temperature === undefined && g4?.generationConfig?.topP === undefined);
  const g3 = openaiToGeminiRequest("gemini-3.8-flash-high", {
    model: "gemini-3.8-flash-high",
    messages: [{ role: "user", content: "hi" }],
    temperature: 0.5,
  }, false, null);
  check("gemini-3: temperature kept", g3?.generationConfig?.temperature === 0.5, JSON.stringify(g3?.generationConfig));
}

// 12. P13 usage estimate: inline base64 data URLs are media, not text
{
  const png = "data:image/png;base64," + "iVBORw0KGgoAAAANSUhEUg".repeat(4000); // 80 KB
  const plain = { model: "m", messages: [{ role: "user", content: "hello world, this is a plain text prompt" }] };
  const noImage = { ...plain, messages: [{ role: "user", content: [{ type: "text", text: "describe" }, { type: "image_url", image_url: { url: "" } }] }] };
  const withImage = { ...noImage, messages: [{ role: "user", content: [{ type: "text", text: "describe" }, { type: "image_url", image_url: { url: png } }] }] };
  const withParam = { ...plain, messages: [{ role: "user", content: [{ type: "input_audio", input_audio: { data: png.replace("image/png", "audio/wav").replace(";base64", ";charset=utf-8;base64") } }] }] };
  const withLongText = { ...plain, messages: [{ role: "user", content: "x".repeat(png.length) }] };

  check("p13: text-only estimate unchanged (chars/4)", estimateInputTokens(plain) === Math.ceil(JSON.stringify(plain).length / 4), String(estimateInputTokens(plain)));
  const withImg = estimateInputTokens(withImage);
  check("p13: 80 KB base64 image adds at most 4 tokens", withImg - estimateInputTokens(noImage) <= 4, `${withImg} vs ${estimateInputTokens(noImage)}`);
  check("p13: data URL with a charset parameter is excluded too", estimateInputTokens(withParam) <= estimateInputTokens(plain) + 40, String(estimateInputTokens(withParam)));
  check("p13: plain text of the same length is still counted", estimateInputTokens(withLongText) > png.length / 5, String(estimateInputTokens(withLongText)));
  check("p13: non-object body -> 0", estimateInputTokens(null) === 0 && estimateInputTokens("x") === 0);

  // the runtime patch must inject the very regex the source uses
  const canon = String.raw`/data:[a-z0-9.+-]+\/[a-z0-9.+-]+(?:;[a-z0-9=.-]+)*;base64,[A-Za-z0-9+/=]+/gi`;
  const usageSrc = fs.readFileSync(path.join(ROOT, "open-sse/utils/usageTracking.js"), "utf8");
  const patcherSrc = fs.readFileSync(path.join(ROOT, "patches/apply-runtime-patches.mjs"), "utf8");
  check("p13: source and runtime patch use the same data-URL regex", usageSrc.includes(canon) && patcherSrc.includes(canon));
}

// 13. P2 stream.js: usage is finalized when the client cancels mid-stream.
//     Upstream only finalizes in flush(), which the Streams spec skips on cancel.
//     Ported from tests/unit/stream-cancel-usage.test.js (vitest is not installed).
//     Uses the real modules: logUsage() is a console-only hook and
//     appendRequestLog() is a no-op, so no database is touched.
const ENC = new TextEncoder();
function pump(readable, sink) {
  const reader = readable.getReader();
  const done = (async () => {
    try {
      for (;;) {
        const { done: eof, value } = await reader.read();
        if (eof) return;
        if (sink) sink.push(Buffer.from(value).toString("utf8"));
      }
    } catch { /* cancelled */ }
  })();
  return { reader, done };
}
const geminiLine = (obj) => `data: ${JSON.stringify(obj)}\n\n`;
async function streamRun(opts, lines, how) {
  const calls = [], chunks = [];
  const stream = createSSEStream({ ...opts, onStreamComplete: (content, usage) => calls.push({ content, usage }) });
  const { reader, done } = pump(stream.readable, chunks);
  const writer = stream.writable.getWriter();
  for (const line of lines) await writer.write(ENC.encode(line));
  if (how === "cancel") await reader.cancel("ResponseAborted");
  else await writer.close();
  await done;
  return { calls, output: chunks.join("") };
}
const GEM_BODY = { model: "gemini-3.7-flash-high", messages: [{ role: "user", content: "hello" }] };
const GEM_OPTS = { mode: "translate", targetFormat: FORMATS.GEMINI, sourceFormat: FORMATS.OPENAI, provider: "antigravity", model: "gemini-3.7-flash-high" };
const gemini = (parts, usageMetadata, envelope) => geminiLine(envelope
  ? { response: { candidates: [{ content: { parts }, ...(parts.length ? {} : { finishReason: "STOP" }) }], usageMetadata } }
  : { candidates: [{ content: { parts }, ...(parts.length ? {} : { finishReason: "STOP" }) }], usageMetadata });

let createSSEStream = null;
try {
  ({ createSSEStream } = await import(pathToFileURL(path.join(ROOT, "open-sse/utils/stream.js"))));
  check("stream: open-sse/utils/stream.js imports", typeof createSSEStream === "function");
} catch (e) {
  check("stream: open-sse/utils/stream.js imports", false, String(e?.message || e).slice(0, 200));
}

// A ReferenceError inside cancel() rejects reader.cancel(), so a broken stream
// shows up as a named failure instead of an unhandled rejection mid-run.
try {
  if (createSSEStream) {
      let r = await streamRun({ ...GEM_OPTS, connectionId: "conn-cancel-1", body: GEM_BODY }, [
        gemini([{ text: "Hi there" }]),
        gemini([{ text: "!" }], { promptTokenCount: 120, candidatesTokenCount: 30 }),
      ], "cancel");
      check("p2: client cancel finalizes usage exactly once (translate)", r.calls.length === 1, `calls=${r.calls.length}`);
      check("p2: client cancel records the provider usageMetadata", r.calls[0]?.usage?.prompt_tokens === 120 && r.calls[0]?.usage?.completion_tokens === 30, JSON.stringify(r.calls[0]?.usage));

      r = await streamRun({ mode: "passthrough", provider: "openai", model: "gpt-x", connectionId: "conn-cancel-2", body: { model: "gpt-x", messages: [] } }, [
        `data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", choices: [{ index: 0, delta: { content: "Hey" } }] })}\n\n`,
        `data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", choices: [{ index: 0, delta: {}, finish_reason: "stop" }], usage: { prompt_tokens: 8, completion_tokens: 4 } })}\n\n`,
      ], "cancel");
      check("p2: client cancel finalizes usage exactly once (passthrough)", r.calls.length === 1 && r.calls[0]?.usage?.prompt_tokens === 8 && r.calls[0]?.usage?.completion_tokens === 4, `calls=${r.calls.length} ${JSON.stringify(r.calls[0]?.usage)}`);

      r = await streamRun({ ...GEM_OPTS, connectionId: "conn-cancel-3", body: GEM_BODY }, [
        gemini([{ text: "A fairly long assistant answer that accumulated content but carried no usage metadata" }]),
      ], "cancel");
      check("p2: cancel without provider usage falls back to an estimate", r.calls.length === 1 && r.calls[0]?.usage?.estimated === true && r.calls[0]?.usage?.prompt_tokens > 0, JSON.stringify(r.calls[0]?.usage));

      r = await streamRun({ ...GEM_OPTS, connectionId: "conn-flush-1", body: GEM_BODY }, [
        gemini([{ text: "Hi" }], { promptTokenCount: 50, candidatesTokenCount: 10 }),
        "data: [DONE]\n\n",
      ], "close");
      check("p2: normal close still finalizes exactly once (no double record)", r.calls.length === 1 && r.calls[0]?.usage?.prompt_tokens === 50, `calls=${r.calls.length}`);

      // 14. P1 stream.js: a Gemini-family turn that only produced thought parts must
      //     not end in a successful-but-empty completion (clients stop the task).
      //     Ported from tests/unit/reasoning-only-turn.test.js.
      const AG_OPTS = { mode: "translate", targetFormat: FORMATS.ANTIGRAVITY, provider: "antigravity", model: "gemini-3.7-flash-high", connectionId: "conn-ronly", body: { model: "gemini-3.7-flash-high", input: "build the thing" } };
      const isRetryableFailure = (o) => o.includes("response.failed") && o.includes("stream_disconnected") && !o.includes("event: response.completed") && o.trimEnd().endsWith("data: [DONE]");

      r = await streamRun({ ...AG_OPTS, sourceFormat: FORMATS.OPENAI_RESPONSES }, [
        gemini([{ text: "thinking about the task", thought: true }]),
        gemini([{ text: "still thinking", thought: true }]),
        gemini([], { promptTokenCount: 100, candidatesTokenCount: 60, thoughtsTokenCount: 60 }),
      ], "close");
      check("p1: reasoning-only turn -> response.failed + [DONE], no response.completed", isRetryableFailure(r.output), r.output.slice(0, 160));

      r = await streamRun({ ...AG_OPTS, sourceFormat: FORMATS.OPENAI_RESPONSES }, [
        gemini([{ text: "thinking via antigravity", thought: true }], undefined, true),
        gemini([{ text: "more antigravity thought", thought: true }], undefined, true),
        gemini([], { promptTokenCount: 100, candidatesTokenCount: 60, thoughtsTokenCount: 60 }, true),
      ], "close");
      check("p1: same for candidates wrapped in the Antigravity response envelope", isRetryableFailure(r.output), r.output.slice(0, 160));

      r = await streamRun({ ...AG_OPTS, sourceFormat: FORMATS.OPENAI }, [
        gemini([{ text: "just thinking in opencode", thought: true }], undefined, true),
        gemini([], { promptTokenCount: 100, candidatesTokenCount: 30 }, true),
      ], "close");
      check("p1: OpenAI client format -> error chunk + [DONE], no finish_reason stop",
        r.output.includes('"error"') && r.output.includes("stream_disconnected") && !r.output.includes('"finish_reason":"stop"') && r.output.trimEnd().endsWith("data: [DONE]"), r.output.slice(0, 160));

      r = await streamRun({ ...AG_OPTS, sourceFormat: FORMATS.OPENAI_RESPONSES }, [
        gemini([{ text: "deep thought", thought: true }]),
        gemini([{ text: "Here is the result." }]),
        gemini([], { promptTokenCount: 100, candidatesTokenCount: 40 }),
      ], "close");
      check("p1: a turn that produced text keeps response.completed", r.output.includes("event: response.completed") && !r.output.includes("response.failed"));

      r = await streamRun({ ...AG_OPTS, sourceFormat: FORMATS.OPENAI_RESPONSES }, [
        gemini([{ text: "planning the edit", thought: true }]),
        gemini([{ functionCall: { name: "apply_patch", args: { path: "a.txt" } } }]),
        gemini([], { promptTokenCount: 100, candidatesTokenCount: 40 }),
      ], "close");
      check("p1: a turn that produced a tool call keeps response.completed", r.output.includes("response.completed") && !r.output.includes("response.failed"));

      r = await streamRun({ ...AG_OPTS, sourceFormat: FORMATS.OPENAI_RESPONSES }, [
        gemini([{ text: "" }]),
        gemini([], { promptTokenCount: 100, candidatesTokenCount: 0 }),
      ], "close");
      check("p1: an empty turn without reasoning is not turned into response.failed", !r.output.includes("response.failed"));
  }
} catch (e) {
  check("stream: P1/P2 sections ran without throwing", false, `${e?.name || "Error"}: ${String(e?.message || e).slice(0, 200)}`);
}

console.log(`\nRESULT: ${fail === 0 ? "ALL PASS" : "FAILURES"} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
