# QuickStart — Codex Architecture & Backend Ownership Rules

## 1. Strict Division of Responsibilities

- **UI / UX & Desktop Shell Layer (FROZEN — DO NOT REDESIGN):**
  - `src/components/*`, `src/index.css`, `index.html`, `electron/*`, and the minimalist production layout/design system are finalized.
  - **Do NOT** add unrequested widgets (no flashcards, no gimmicky animations, no manual OCR button clutter) or redesign existing UI components.
- **System Architecture & Local Backend (OWNED BY CODEX):**
  - You own `server/` (backend service architecture, universal document parsers, automatic import-time OCR pipeline, translation gateway, local database/storage for non-destructive annotations, plugin/tool adapters, and local startup scripts).
  - Keep the frontend API adapter (`src/api/client.ts`) and pluggable tool registry (`src/services/registry.ts`) compatible so external tools (MinerU, PaddleOCR, DeepL, Ollama, etc.) can be plugged in cleanly.

## 2. Core Product Principles

1. **Local-First & All Common Document Formats**:
   - PDF (`.pdf`), Word (`.docx`/`.doc`), PowerPoint (`.pptx`/`.ppt`), Excel/CSV (`.xlsx`/`.xls`/`.csv`), Images (`.png`/`.jpg`/`.webp`), Markdown/TXT/HTML/JSON, EPUB.
2. **Automatic OCR on Import**:
   - OCR runs automatically during document ingestion (`POST /api/documents/ingest`) whenever a PDF page lacks an embedded text layer or an image is uploaded.
3. **Cursor-Selection Translation**:
   - Users click "翻译", select any text on the document, and receive an instant translation (`POST /api/translate`).
4. **Non-Destructive In-Place Color Annotations**:
   - Users click "注释", select text, pick/change highlight colors, and write comments.
   - Highlights and comments are saved independently (`GET/PUT /api/annotations/:docId`) and **MUST NEVER mutate the source document file**.
5. **De-AI-ified Minimalism & Release Cleanliness**:
   - **Mandatory De-AI Pass on Every New Feature**: Before finishing any new feature, review every user-facing label, hint, placeholder, and doc line to strip AI-flavored wording, technical jargon (e.g., "Atom 接口", "自然神经音色", "智能引擎", "神经网络"), parenthetical feature hype, and redundant sub-captions in compact drawers. Use plain, human, understated Chinese.
   - **No Middle-Dot (`·`) Spam**: Do not chain short UI phrases, status counts, or links with `·`; use normal Chinese commas, parentheses, or clean spacing instead (except actual math dot-product symbols or citation parsing compatibility).
   - **Human Docs & Native Screenshots**: In README/docs, showcase real native-aspect-ratio (16:9) app screenshots instead of synthetic neon SVG banners; avoid emoji headers and uniform `- **加粗词**` bullet walls while keeping clear product showcase structure.
   - **Single-Entry Restraint**: Consolidate related settings/services into one clean entry; never split one service into duplicate panels or pile micro-widgets/badges/parenthetical marketing tags into small drawers.
   - **No Internal Training Leakage**: Local model training code/weights stay strictly local (`student-agent/` ignored by Git) and must **never** surface in user-facing UI or public releases (no Loss charts, LoRA badges, GPU fine-tuning metrics, or internal model-training labels).
   - **Co-work Discipline**: Gemini and Codex collaborate on implementation and review to uphold minimalism and code quality.

## 3. Required Backend Contract

Default URL: `http://localhost:8000` (with CORS enabled for `http://localhost:5173` and `http://127.0.0.1:5173`).

See [`docs/CODEX_HANDOFF.md`](docs/CODEX_HANDOFF.md) and [`src/api/client.ts`](src/api/client.ts) for exact schemas:
- `GET /api/health`
- `POST /api/documents/ingest`
- `POST /api/translate`
- `GET /api/annotations/:docId`
- `PUT /api/annotations/:docId`
