import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatTurn } from "@/lib/assistant";

type Json = Record<string, unknown>;
const mocks = vi.hoisted(() => ({ answer: vi.fn(), connect: vi.fn() }));
vi.mock("@/lib/assistant.server", () => ({
  answerFromGuide: mocks.answer,
  safeAIError: () => "تعذّر إكمال الإجابة",
}));
vi.mock("@lovable.dev/ai-gateway", () => ({ connectLive: mocks.connect }));
import { bindLiveConnection, getLiveConfig } from "@/lib/live-relay.server";

const source = { id: "tms2-182", source: "TMS2", page: 182, section: "A", book: true };
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

async function openCall() {
  const toBrowser: Json[] = [];
  const toVoice: Json[] = [];
  const queue: Json[] = [];
  let wake = () => {};
  let closed = false;
  let fromBrowser: (data: unknown) => void = () => {};
  mocks.connect.mockResolvedValue({
    send: async (event: Json) => void toVoice.push(event),
    close: async () => {
      closed = true;
      wake();
    },
    async *[Symbol.asyncIterator]() {
      while (!closed) {
        const next = queue.shift();
        if (next) yield next;
        else await new Promise<void>((resolve) => (wake = resolve));
      }
    },
  });
  const socket = {
    readyState: 1,
    send: (data: string) => void toBrowser.push(JSON.parse(data)),
    close: () => void (socket.readyState = 3),
    onMessage: (handler: (data: unknown) => void) => void (fromBrowser = handler),
    onClose: () => {},
    onError: () => {},
  };
  bindLiveConnection(socket, getLiveConfig(), { waitUntil: () => {} });
  const browser = async (event: Json) => {
    fromBrowser(JSON.stringify(event));
    await settle();
  };
  const voice = async (event: Json) => {
    queue.push(event);
    wake();
    await settle();
  };
  await browser({ type: "app.start", sdp: "offer" });
  await voice({ type: "gateway.session.created", session: { id: "live-1" } });
  return {
    browser,
    voice,
    toBrowser,
    toVoice,
    socket,
    spoken: () => toVoice.filter((event) => event["type"] === "session.commentary.append"),
  };
}
const delegate = (id: string, offset_ms: number) => ({
  type: "session.delegation.created",
  delegation: { id, target: "client" },
  offset_ms,
});

beforeEach(() => {
  vi.useFakeTimers();
  mocks.answer.mockReset().mockResolvedValue({ answer: "لازم تعبّيه", sources: [source] });
});
afterEach(() => vi.useRealTimers());

describe("typing during a voice call", () => {
  it("starts every new call with the approved replacement voice", async () => {
    const call = await openCall();
    expect(mocks.connect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        session: expect.objectContaining({
          audio: { output: { voice: "cedar" } },
          delegation: { type: "client" },
          store: false,
        }),
      }),
      expect.anything(),
    );
    await call.browser({ type: "session.close" });
  });

  it("speaks the guide's answer to a typed question and sends its page reference", async () => {
    const call = await openCall();
    await call.browser({ type: "app.text", id: "t1", text: "وش شروط Merchant Group Name؟" });
    await settle(300);
    expect(call.spoken().map((event) => event["content"])).toEqual(["لازم تعبّيه"]);
    expect(call.toBrowser).toContainEqual(
      expect.objectContaining({ type: "app.knowledge.sources", sources: [source] }),
    );
  });

  it("understands a typed follow-up to a spoken question", async () => {
    const call = await openCall();
    for (const delta of ["وش ", "شروط ", "Merchant Group Name؟"])
      await call.voice({ type: "session.input_transcript.delta", delta, start_ms: 1, end_ms: 2 });
    await call.browser({ type: "app.text", id: "t1", text: "وكم طوله؟" });
    await settle(300);
    expect(mocks.answer.mock.lastCall?.[0]).toEqual<ChatTurn[]>([
      { role: "user", text: "وش شروط Merchant Group Name؟" },
      { role: "user", text: "وكم طوله؟" },
    ]);
  });

  it("answers once when a question is typed while another is being checked", async () => {
    const call = await openCall();
    let finishFirst: (value: object) => void = () => {};
    mocks.answer.mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)));
    await call.browser({ type: "app.text", id: "t1", text: "السؤال الأول" });
    await settle(300);
    await call.browser({ type: "app.text", id: "t2", text: "السؤال الثاني" });
    finishFirst({ answer: "جواب قديم", sources: [source] });
    await settle(600);
    expect(call.spoken().map((event) => event["content"])).toEqual(["لازم تعبّيه"]);
    expect(mocks.answer.mock.lastCall?.[0].at(-1).text).toBe("السؤال الثاني");
  });

  it("does not repeat the answer when the voice model hands over the same question", async () => {
    const call = await openCall();
    await call.browser({ type: "app.text", id: "t1", text: "وش شروط الحقل؟" });
    await call.voice(delegate("d1", 10));
    await settle(300);
    await call.voice(delegate("d2", 20));
    await settle(600);
    expect(call.spoken()).toHaveLength(1);
    expect(mocks.answer).toHaveBeenCalledTimes(1);
  });

  it("still answers a new spoken question after a typed one", async () => {
    const call = await openCall();
    await call.browser({ type: "app.text", id: "t1", text: "وش شروط الحقل؟" });
    await settle(300);
    await call.voice(delegate("d1", 900));
    await call.voice({
      type: "session.input_transcript.delta",
      delta: "وش Maker؟",
      start_ms: 500,
      end_ms: 800,
    });
    await settle(600);
    expect(call.spoken()).toHaveLength(2);
  });

  it.each(["", "   ", "س".repeat(4001)])(
    "rejects an invalid text and keeps the call",
    async (text) => {
      const call = await openCall();
      await call.browser({ type: "app.text", id: "t1", text });
      await settle(300);
      expect(call.toBrowser).toContainEqual({ type: "app.text.error", id: "t1" });
      expect(mocks.answer).not.toHaveBeenCalled();
      expect(call.socket.readyState).toBe(1);
    },
  );

  it("drops an unfinished answer when the call ends", async () => {
    const call = await openCall();
    let finish: (value: object) => void = () => {};
    mocks.answer.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    await call.browser({ type: "app.text", id: "t1", text: "وش شروط الحقل؟" });
    await settle(300);
    await call.browser({ type: "session.close" });
    finish({ answer: "متأخر", sources: [source] });
    await settle(600);
    expect(call.spoken()).toEqual([]);
  });
});
