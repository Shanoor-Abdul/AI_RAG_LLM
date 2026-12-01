# Atlas AI — RAG Knowledge Assistant

A basic-to-intermediate Retrieval-Augmented Generation (RAG) application built with **React + JavaScript, Node.js/Express, MongoDB Atlas Vector Search, Vercel AI SDK and OpenRouter**.

Upload your own PDF, DOCX, TXT or Markdown files, index their contents as vectors, and chat with an LLM that retrieves relevant passages before answering.

## Architecture

```text
React UI (Vite + @ai-sdk/react)
        |
        | HTTP text stream
        v
Node.js + Express API
        |
        +---- Vercel AI SDK (streamText)
        |          |
        |          +---- OpenRouter (openrouter/free)
        |
        +---- RAG pipeline
                   |
                   +---- Local embeddings (all-MiniLM-L6-v2, 384 dimensions)
                   |
                   +---- MongoDB Atlas Vector Search
                              |
                              +---- Documents and chunks
```

### Why this stack?

- **OpenRouter free router:** uses `openrouter/free`, which selects an available free chat model. Free model availability, throughput and limits can change.
- **Local embeddings:** Hugging Face Transformers runs `Xenova/all-MiniLM-L6-v2` on the API server. No paid embedding API or extra embedding key is needed. The model is downloaded on first use.
- **MongoDB Atlas Vector Search:** stores document chunks and their 384-dimensional vectors in the same database as document metadata.
- **Vercel AI SDK:** `streamText` streams model output; `useChat` with `TextStreamChatTransport` powers the React chat UI.

## Features

- Streamed AI chat interface.
- Upload and index PDF, DOCX, TXT and Markdown files (10 MB per file).
- Text extraction, overlapping chunking and local vector embeddings.
- Semantic retrieval with MongoDB Atlas Vector Search.
- Grounded responses with source filenames and an explicit fallback when the knowledge base has no answer.
- List and delete uploaded documents.
- Basic API security headers, CORS and request rate limiting.
- Local cosine-similarity fallback for development before the Atlas vector index is created.

## Requirements

- Node.js 20 or newer.
- MongoDB Atlas database (or a MongoDB deployment that supports Vector Search).
- OpenRouter API key: https://openrouter.ai/keys

## 1. Install dependencies

From the repository root:

```bash
npm install
```

## 2. Configure environment variables

Copy `server/.env.example` to `server/.env` and fill in your MongoDB connection string and OpenRouter key:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/
MONGODB_DB=atlas_ai
OPENROUTER_API_KEY=your_openrouter_key
OPENROUTER_MODEL=openrouter/free
```

The OpenRouter key is only used by the backend. **Never put it in a Vite `VITE_*` variable or commit it to Git.**

Optional: copy `client/.env.example` to `client/.env`. The default API URL is already `http://localhost:4000`.

## 3. Create the MongoDB Atlas Vector Search index

In MongoDB Atlas, open your cluster → **Atlas Search / Vector Search** → create an index on database `atlas_ai`, collection `chunks`.

Use index name `vector_index` and this JSON definition:

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 384,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "documentId"
    }
  ]
}
```

Wait until the index status is **Ready**. The app has a small local cosine-search fallback for initial development, but Atlas Vector Search is the intended retrieval path.

## 4. Start the app

From the repository root:

```bash
npm run dev
```

- React UI: http://localhost:5173
- API health: http://localhost:4000/api/health

The first upload downloads the embedding model and may take a little longer. Subsequent embedding requests reuse the model in memory.

## RAG workflow

1. Upload a supported document.
2. The API extracts its text.
3. Text is split into chunks (about 1,100 characters, with 160 characters of overlap).
4. Each chunk is converted to a normalized 384-dimensional embedding.
5. Chunks and vectors are saved in MongoDB.
6. When you ask a question, the API embeds the question and retrieves the five closest chunks.
7. The retrieved passages are added to the system context.
8. OpenRouter generates a grounded answer, streamed back to React.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | API health check |
| GET | `/api/documents` | List indexed documents |
| POST | `/api/documents` | Upload and index one file (multipart field: `file`) |
| DELETE | `/api/documents/:id` | Delete a document and its chunks |
| POST | `/api/chat` | Stream an AI answer (Vercel AI SDK text stream) |

## Current limitations / next improvements

- Scanned PDFs need OCR; this starter extracts embedded PDF text only.
- The demo has no user authentication or per-user data isolation. Add authentication and tenant-aware MongoDB filters before exposing it publicly.
- Free OpenRouter models are rate-limited and can vary in quality or availability. Switch `OPENROUTER_MODEL` to a specific model ID when needed.
- For production, add background ingestion jobs, upload quotas, persistent chat history, request cancellation, stronger file validation, and monitoring.
- The local cosine fallback loads up to 2,000 chunks into application memory; use the Atlas vector index for larger knowledge bases.

## Security

Environment files are ignored by Git. Never commit API keys, MongoDB credentials, or real user documents.
