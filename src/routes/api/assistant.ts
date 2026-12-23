import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { answerFromGuide, knowledgeStatus, safeAIError } from "@/lib/assistant.server";
const input = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(12000) }))
    .min(1)
    .max(32),
});
export const Route = createFileRoute("/api/assistant")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return Response.json(await knowledgeStatus(), {
            headers: { "Cache-Control": "no-store" },
          });
        } catch {
          return Response.json({ error: "تعذّر تحميل حالة المصادر" }, { status: 503 });
        }
      },
      POST: async ({ request }) => {
        if (request.headers.get("origin") !== new URL(request.url).origin)
          return new Response("Forbidden", { status: 403 });
        if (Number(request.headers.get("content-length")) > 100000)
          return new Response("Too large", { status: 413 });
        let data;
        try {
          const raw = await request.text();
          if (raw.length > 100000) return new Response("Too large", { status: 413 });
          data = input.parse(JSON.parse(raw));
        } catch {
          return new Response("Invalid question", { status: 400 });
        }
        const encoder = new TextEncoder();
        return new Response(
          new ReadableStream({
            async start(controller) {
              const emit = (event: object) => {
                try {
                  controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
                } catch {
                  /* visitor left; generation still drains */
                }
              };
              try {
                const result = await answerFromGuide(data.messages, {}, emit);
                emit({ type: "answer", ...result });
              } catch (error) {
                emit({ type: "error", message: safeAIError(error) });
              } finally {
                try {
                  controller.close();
                } catch {
                  /* the disconnected visitor already closed the stream */
                }
              }
            },
          }),
          {
            headers: {
              "Content-Type": "application/x-ndjson; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        );
      },
    },
  },
});
