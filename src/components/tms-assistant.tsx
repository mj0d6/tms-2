import { useEffect, useRef, useState } from "react";
import { Headphones, Mic, MicOff, PhoneOff, BookOpen, X, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputTextarea,
  PromptInputFooter,
  PromptInputSubmit,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { useLiveVoice } from "@/hooks/use-live-voice";
import { MAX_VOICE_TEXT, type Citation, type ChatTurn } from "@/lib/assistant";
interface Turn extends ChatTurn {
  id: string;
  parts: { type: "text"; text: string }[];
  sources?: Citation[];
  voice?: boolean;
  start?: number;
  end?: number;
}
export function TmsAssistant({ goTo }: { goTo: (page: number) => void }) {
  const [open, setOpen] = useState(false),
    [messages, setMessages] = useState<Turn[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("أراجع الدليل"),
    [sources, setSources] = useState<{ sources: number; pages: number } | null>(null),
    [draft, setDraft] = useState(""),
    [stopped, setStopped] = useState(false),
    [reviewing, setReviewing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null),
    currentRequest = useRef<AbortController | null>(null),
    voiceBatch = useRef(0);
  const call = useLiveVoice({
    history: messages.map(({ role, text }) => ({ role, text })),
    onEvent: (event) => {
      if (event.type === "app.delegation.pending") {
        setStatus("أراجع الدليل");
        setReviewing(true);
      }
      if (["app.knowledge.sources", "app.stopping", "app.closed"].includes(event.type))
        setReviewing(false);
      if (event.type === "app.text.error") {
        const rejected = messages.find((message) => message.id === event["id"]);
        if (rejected) {
          setMessages((prev) => prev.filter((message) => message.id !== rejected.id));
          setDraft((current) => current || rejected.text);
        }
        setError("ما وصل سؤالك للمكالمة. راجعه وأرسله مرة ثانية.");
      }
      if (
        event.type === "app.knowledge.sources" &&
        Array.isArray(event["sources"]) &&
        event["sources"].length
      ) {
        const citations = event["sources"] as Citation[];
        setMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: "المراجع المستخدمة",
            parts: [{ type: "text", text: "المراجع المستخدمة" }],
            sources: citations,
            voice: true,
          },
        ]);
      }
      if (
        event.type === "session.input_transcript.delta" ||
        event.type === "session.output_transcript.delta"
      ) {
        const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
        const delta = event["delta"];
        if (typeof delta !== "string") return;
        const start = typeof event["start_ms"] === "number" ? event["start_ms"] : 0,
          end = typeof event["end_ms"] === "number" ? event["end_ms"] : start;
        setMessages((prev) => {
          let i = -1;
          for (let j = prev.length - 1; j >= 0; j--) {
            const x = prev[j]!;
            if (
              x.voice &&
              x.role === role &&
              x.id.startsWith(`v${voiceBatch.current}-`) &&
              !x.sources &&
              start <= (x.end ?? 0) + 1200
            ) {
              i = j;
              break;
            }
          }
          // Speech that continues past a typed question or its references moves below them,
          // but only once the current sentence is finished.
          const movesDown =
            i >= 0 &&
            prev.slice(i + 1).some((x) => x.sources || !x.voice) &&
            /[.!?؟]\s*$/.test(prev[i]!.text);
          if (i >= 0 && !movesDown) {
            const next = [...prev],
              old = next[i]!;
            const text = old.text + delta;
            next[i] = {
              ...old,
              text,
              parts: [{ type: "text", text }],
              end: Math.max(old.end ?? 0, end),
            };
            return next;
          }
          return [
            ...prev,
            {
              id: `v${voiceBatch.current}-${crypto.randomUUID()}`,
              role,
              text: delta,
              parts: [{ type: "text", text: delta }],
              voice: true,
              start,
              end,
            },
          ];
        });
      }
    },
  });
  const active = ["connecting", "connected", "stopping"].includes(call.status);
  const inCall = call.status === "connected";
  const locked = busy || (active && !inCall);
  useEffect(() => {
    if (open) {
      void fetch("/api/assistant")
        .then((r) => r.json())
        .then((data) => {
          if (typeof data.sources === "number") setSources(data);
        })
        .catch(() => setError("تعذّر تحميل حالة المصادر"));
      input.current?.focus();
    }
  }, [open]);
  useEffect(() => () => currentRequest.current?.abort(), []);
  function sendToCall(text: string) {
    input.current?.focus();
    if (text.trim().length > MAX_VOICE_TEXT) {
      setError(`السؤال طويل على المكالمة. اختصره إلى ${MAX_VOICE_TEXT} حرف أو أقل.`);
      return;
    }
    const id = crypto.randomUUID();
    if (!call.sendText(id, text)) {
      setDraft(text);
      setError("ما وصل سؤالك للمكالمة. راجعه وأرسله مرة ثانية.");
      return;
    }
    setError("");
    setDraft("");
    setMessages((prev) => [...prev, { id, role: "user", text, parts: [{ type: "text", text }] }]);
  }
  async function send(text: string) {
    if (!text.trim() || locked) return;
    if (inCall) return sendToCall(text);
    setBusy(true);
    setStopped(false);
    setError("");
    setStatus("أراجع الدليل");
    setDraft("");
    const user: Turn = {
      id: crypto.randomUUID(),
      role: "user",
      text,
      parts: [{ type: "text", text }],
    };
    const history = [...messages, user].slice(-24).map(({ role, text }) => ({ role, text }));
    setMessages((prev) => [...prev, user]);
    input.current?.focus();
    const controller = new AbortController();
    currentRequest.current = controller;
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error("تعذّر إرسال السؤال");
      const reader = response.body.getReader(),
        decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let index;
        while ((index = buffer.indexOf("\n")) >= 0) {
          const row = buffer.slice(0, index);
          buffer = buffer.slice(index + 1);
          if (!row) continue;
          const event = JSON.parse(row);
          if (event.type === "status") setStatus(event.text);
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "answer")
            setMessages((prev) => [
              ...prev,
              {
                id: crypto.randomUUID(),
                role: "assistant",
                text: event.answer,
                parts: [{ type: "text", text: event.answer }],
                sources: event.sources,
              },
            ]);
        }
      }
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof Error ? e.message : "تعذّر إكمال الإجابة");
        setDraft(text);
      }
    } finally {
      currentRequest.current = null;
      setBusy(false);
      setStopped(false);
      input.current?.focus();
    }
  }
  const stopText = () => {
    setStopped(true);
    setError("توقف عرض التقدم. سيظهر الرد عند وصوله؛ انتظر اكتماله قبل إرسال سؤال آخر.");
  };
  return (
    <>
      <button
        className="assistant-launch"
        aria-label="مساعد TMS2"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Headphones size={21} />
        <span>مساعد TMS2</span>
      </button>
      <section
        aria-label="محادثة مساعد TMS2"
        dir="rtl"
        className={`assistant-panel ${open ? "is-open" : ""}`}
        hidden={!open}
      >
        <header className="assistant-heading">
          <div className="assistant-avatar">
            <Headphones size={23} />
          </div>
          <div>
            <strong>مساعد TMS2</strong>
            <p>دليلك للإجراءات، بالصوت والكتابة</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="إغلاق المساعد"
            onClick={() => {
              if (active) call.stop();
              setOpen(false);
            }}
          >
            <X />
          </Button>
        </header>
        <div className="assistant-notice">المحادثة غير محفوظة، وتختفي عند تحديث الصفحة.</div>
        <div className="assistant-knowledge">
          <BookOpen size={15} />
          <span>
            {sources
              ? `${sources.sources} من 5 مصادر · ${sources.pages} صفحات معتمدة حاليًا`
              : "جارٍ تحميل حالة المصادر…"}
          </span>
        </div>
        <Conversation className="assistant-conversation">
          <ConversationContent className="assistant-messages">
            {!messages.length && (
              <div className="assistant-welcome">
                <span className="assistant-welcome-icon">
                  <Headphones size={32} />
                </span>
                <h2>هلا، وش تبي نراجع؟</h2>
                <p>اسألني عن إجراء في TMS2، وأرجع لك بالمعلومة وصفحتها من الدليل المعتمد.</p>
                <div>
                  {[
                    "وش الفرق بين Maker وChecker؟",
                    "هل Parameter Mapping يحتاج موافقة؟",
                    "وش شروط Merchant Group Name؟",
                  ].map((text) => (
                    <button key={text} disabled={locked} onClick={() => void send(text)}>
                      {text}
                      <ArrowUpRight size={15} />
                    </button>
                  ))}
                </div>
                <small>بقية المصادر تنتظر رفعها. النصوص غير المدققة لا تُستخدم للإجابة.</small>
              </div>
            )}
            {messages.map((message) => (
              <Message key={message.id} from={message.role} className="assistant-message">
                <small>
                  {message.role === "user" ? "أنت" : "مساعد TMS2"}
                  {message.voice ? " · صوت" : ""}
                </small>
                <MessageContent>
                  {message.parts.map((part, i) => (
                    <MessageResponse key={i}>{part.text}</MessageResponse>
                  ))}
                </MessageContent>
                {message.sources && message.sources.length > 0 && (
                  <div className="assistant-citations">
                    {message.sources.map((c) => (
                      <button
                        key={c.id}
                        disabled={!c.book}
                        onClick={() => {
                          goTo(c.page);
                          setOpen(false);
                          if (active) call.stop();
                        }}
                        title={c.source}
                      >
                        {c.section} · صفحة {c.page}
                        <BookOpen size={13} />
                      </button>
                    ))}
                  </div>
                )}
              </Message>
            ))}
            {((busy && !stopped) || reviewing) && <Shimmer>{status}</Shimmer>}
          </ConversationContent>
          <ConversationScrollButton aria-label="آخر الرسائل" />
        </Conversation>
        <div className="assistant-call">
          <audio
            ref={call.audioRef}
            controls
            aria-label="صوت المساعد"
            className={active ? "" : "inactive-audio"}
          />
          {!active ? (
            <Button
              disabled={busy}
              onClick={() => {
                voiceBatch.current++;
                call.start();
              }}
            >
              <Mic size={17} />
              بدء المحادثة الصوتية
            </Button>
          ) : (
            <>
              <span role="status">
                {call.status === "connecting"
                  ? "جارٍ الاتصال…"
                  : call.status === "stopping"
                    ? "جارٍ إنهاء المكالمة…"
                    : "المكالمة متصلة"}
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label={call.muted ? "تشغيل الميكروفون" : "كتم الميكروفون"}
                onClick={() => call.setMuted(!call.muted)}
              >
                {call.muted ? <MicOff /> : <Mic />}
              </Button>
              <Button
                variant="destructive"
                size="icon"
                aria-label="إنهاء المكالمة"
                onClick={call.stop}
              >
                <PhoneOff />
              </Button>
            </>
          )}
          {call.playbackBlocked && <Button onClick={call.resumePlayback}>تشغيل الصوت</Button>}
        </div>
        {(error || call.error) && (
          <p role="alert" className="assistant-error">
            {error || "تعذّر اتصال الصوت أو إذن الميكروفون. أنهِ المكالمة ثم حاول يدويًا."}
          </p>
        )}
        <div className="assistant-composer">
          <PromptInput onSubmit={({ text }) => send(text)}>
            <PromptInputTextarea
              ref={input}
              aria-label="اكتب سؤالك عن TMS2"
              placeholder={inCall ? "اكتب سؤالك، والرد بالصوت…" : "اكتب سؤالك عن TMS2…"}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={locked}
            />
            <PromptInputFooter>
              <small>الإجابة من المصادر المعتمدة فقط</small>
              <PromptInputSubmit
                status={busy && !stopped ? "submitted" : "ready"}
                onStop={stopText}
                disabled={(active && !inCall) || (busy && stopped) || (!busy && !draft.trim())}
                aria-label={busy ? "إيقاف انتظار الرد" : "إرسال السؤال"}
              />
            </PromptInputFooter>
          </PromptInput>
        </div>
        <p className="assistant-disclaimer">
          الصوت والإجابات تستهلك رصيد الخدمة. لا ترسل كلمات المرور أو OTP.
        </p>
      </section>
    </>
  );
}
