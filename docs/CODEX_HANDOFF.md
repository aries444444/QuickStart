# QuickStart — Codex Backend & Tool Architecture Handoff Spec

> **UI / UX**: Finalized in `src/components/*` & `src/index.css` (minimalist production style — do not redesign).  
> **Architecture & Backend**: Owned by Codex under `server/`.

---

## 1. Recommended Pluggable Backend Architecture

```text
QuickStart/
├── src/                      # [FROZEN UI/UX] React + Vite + Tailwind
│   ├── api/client.ts         # Typed HTTP contract
│   └── services/
│       ├── registry.ts       # Pluggable tool registry (parsers/OCR/translators/storage)
│       └── ingest.ts         # Auto-ingest pipeline on document import
├── server/                   # [CODEX OWNS THIS] Local backend & tool plugins
│   ├── main.py               # FastAPI + CORS + plugin loader
│   ├── core/
│   │   ├── registry.py       # Backend tool provider interface (easy to plug in new tools)
│   │   └── config.py         # Local .env / YAML configuration
│   ├── providers/
│   │   ├── parsers/          # PDF (PyMuPDF), DOCX, PPTX, XLSX/CSV, EPUB, HTML, MD/TXT
│   │   ├── ocr/              # RapidOCR / PaddleOCR / MinerU / Vision adapter
│   │   └── translators/      # OpenAI-compatible / DeepL / Ollama / local NMT
│   ├── storage/              # SQLite DB storing annotations & ingest cache (source files read-only!)
│   └── requirements.txt
└── docs/CODEX_HANDOFF.md
```

---

## 2. Exact HTTP API Contract (`http://localhost:8000`)

### 2.1 `GET /api/health`
```json
{
  "ok": true,
  "version": "1.0.0",
  "capabilities": {
    "documentParsing": true,
    "ocr": true,
    "translation": true,
    "annotationsStorage": true
  }
}
```

### 2.2 `POST /api/documents/ingest` (`multipart/form-data`)
Called automatically on document import.

**Fields:**
- `file`: uploaded file (PDF, DOCX, PPTX, XLSX, CSV, EPUB, HTML, MD, TXT, PNG/JPG/WEBP)
- `autoOcr`: `"true"`
- `lang`: `"eng+chi_sim"` | `"eng"` | `"chi_sim"`

**Response `200 OK`:**
```json
{
  "numPages": 8,
  "pages": [
    { "pageNumber": 1, "text": "..." }
  ],
  "usedOcr": false,
  "method": "pymupdf"
}
```

### 2.3 `POST /api/translate` (`application/json`)
**Recommended Built-in Offline Open-Source Engine (Ultra-Fast CPU, ~30–80ms/sentence):**
- Primary offline engine: **CTranslate2 (`compute_type="int8"`) + `Helsinki-NLP/opus-mt-en-zh` / `opus-mt-zh-en`** (or **Argos Translate**, which wraps CTranslate2 out of the box) — runs 100% offline on CPU in tens of milliseconds with ~75–120 MB model footprint.
- Optional high-accuracy academic engine (formula-preserving): pluggable adapter for local **Ollama** (`http://localhost:11434/v1`) or OpenAI-compatible APIs (DeepSeek / Qwen / OpenAI).
- Add server-side SQLite/LRU translation caching so repeated selections return in `< 5ms`.

**Request:**
```json
{
  "text": "The list is not meant to cover all knowledge of the module",
  "targetLang": "zh-CN",
  "preserveMath": true
}
```
**Response `200 OK`:**
```json
{
  "translatedText": "该列表并不旨在涵盖本模块的所有知识",
  "provider": "Local Backend Translator"
}
```

### 2.4 `GET /api/annotations/:docId` & `PUT /api/annotations/:docId`
Non-destructive annotation persistence (**never modifies source files**).

**Payload (`PUT` body & `GET` response):**
```json
{
  "annotations": [
    {
      "id": "ann-1734170000",
      "docId": "mth107-checklist-1",
      "pageNumber": 1,
      "quote": "eigenvalues and eigenvectors",
      "comment": "期末必考定义与计算",
      "color": "yellow",
      "rects": [
        { "left": 0.14, "top": 0.28, "width": 0.31, "height": 0.022 }
      ],
      "createdAt": "2026-12-14T12:30:00.000Z",
      "updatedAt": "2026-12-14T12:30:00.000Z"
    }
  ]
}
```
Supported colors: `"yellow" | "blue" | "green" | "pink" | "purple"`.
