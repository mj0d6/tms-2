<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Use TanStack Start file-based routing with the reader at `/`; the project stack is fixed.
- Keep the book as static per-page structured content in `public/book` and renderer types in `src/lib`; it needs no database or accounts.
- Render selectable positioned text and semantic tables, with original cropped artwork served through asset pointers; never substitute a PDF embed or whole-page raster for book content.
- Keep PDF extraction tooling in `scripts/`, outside the runtime bundle; the app consumes only its static output and never needs Python or the source PDF at runtime.
- Keep assistant knowledge separate from book rendering in Lovable Cloud; only source-reviewed chunks may inform answers, so OCR defects cannot silently become procedures.
- Use the Gateway SDK server-side for text, embeddings and persistent Live client delegation; conversation state is session-only and never stored in app tables or browser storage.
- Keep page-photo submissions separate from book rendering and assistant knowledge; use private Cloud Storage and owner-bound Cloud tables, and validate every operation server-side, so uploading never grants access or approves a book page.
