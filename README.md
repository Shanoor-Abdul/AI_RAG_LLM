# Atlas AI — Insurance RAG Assistant

A learning project for building an insurance-company AI assistant with React, Node.js/Express, MongoDB Atlas Vector Search, the Vercel AI SDK, and OpenRouter.

The application demonstrates the separation used in real systems:
- Git stores application code, database setup, and small fictional development fixtures.
- MongoDB stores operational business records and searchable knowledge.
- RAG retrieves relevant policy and claims-manual passages; structured database queries retrieve individual customers, policies, and claims.

## Architecture

```text
React UI
  |
  v
Node.js + Express API
  |
  +-- OpenRouter via Vercel AI SDK
  |
  +-- MongoDB operational collections
  |     +-- customers
  |     +-- policies
  |     +-- claims
  |     +-- plans / company_settings
  |     +-- handlers
  |
  +-- RAG knowledge collections
        +-- knowledge_documents
        +-- knowledge_chunks (384-dim embeddings)
              +-- MongoDB Atlas Vector Search
```

## Chat file attachments and answer behavior

- Signed-in users can attach up to 3 PDF, DOCX, TXT, or MD files to a conversation (10 MB per file).
- The API extracts text and stores it in a private `chat_attachments` collection scoped to the authenticated user and conversation. Files are not added to the shared insurer knowledge base.
- Attached file content remains available to follow-up questions in that conversation. Each file is limited to 40,000 extracted characters.
- Scanned PDFs are not supported until OCR is added.
- The assistant distinguishes user-provided files from official insurer knowledge and is instructed to keep simple product-availability answers concise.

## GitHub data vs database data

### Keep in Git

- React and Express source code.
- Database index definitions, schemas/validation, and migration/seed scripts.
- Small, fictional sample fixtures under `data/` so developers can reproduce the demo.
- Evaluation datasets under `data/evals/` and adversarial security fixtures under `data/security/`. These are test-only and must never be loaded into live collections or included in model context.

Never commit real customer data, claims, policyholder documents, database backups, credentials, or production exports.

### Store in MongoDB

| Collection | Purpose |
| --- | --- |
| `company_settings` | Company-level operational settings |
| `plan_configuration` | Plan limits and add-on configuration |
| `plans` | Individual insurance plan records |
| `customers` | Customer profiles and claim history |
| `policies` | Policy records and trip details |
| `claims` | Claim submissions, items, and supporting evidence |
| `handlers` | Claims handler records |
| `knowledge_facts` | Structured factual knowledge |
| `knowledge_documents` | RAG document metadata |
| `knowledge_chunks` | Text chunks, metadata, and embeddings |

The JSON and Markdown files in `data/` are fictional seed fixtures, not the production database. Run the seed command to load them into MongoDB. In a real company, new customer and claim records would be written to MongoDB by application workflows, not committed to Git.

Policy wording and the internal claims manual are kept as version-controlled sample source documents in this learning repository and indexed into MongoDB for retrieval. A production company would normally manage approved document originals in a controlled document store, then sync versioned content and embeddings into its search system.

## Requirements

- Node.js 20+
- MongoDB Atlas (Vector Search index for production-scale retrieval)
- OpenRouter API key

## Setup

### 1. Install dependencies

From the repository root:

```bash
npm install
```

### 2. Configure the backend

Copy `server/.env.example` to `server/.env` and configure:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-url>/
MONGODB_DB=atlas_ai
OPENROUTER_API_KEY=your_openrouter_key
OPENROUTER_MODEL=openrouter/free
JWT_SECRET=replace_with_a_long_random_secret
# Set these only when creating/resetting the first administrator:
ADMIN_NAME=Atlas Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=use_a_unique_password_of_at_least_14_characters
```

Keep `server/.env` local. Never put secrets in client-side variables or commit them.

### 3. Load fictional insurance data into MongoDB

From the repository root:

```bash
npm run seed:insurance -w server
```

The seed script is repeatable: it upserts structured records using their stable business IDs and replaces the three seeded knowledge documents before re-embedding them.

It intentionally does not read or import:
- `data/evals/**`
- `data/security/**`

The first run downloads the local embedding model and may take several minutes. Run the seed command again after changing the sample seed files.

### 4. Create the Atlas Vector Search index

In MongoDB Atlas, create a Vector Search index on database `atlas_ai`, collection `knowledge_chunks`, named `insurance_vector_index`:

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
      "path": "tenantId"
    },
    {
      "type": "filter",
      "path": "visibility"
    }
  ]
}
```

The current generic document-chat flow still uses the original `documents` and `chunks` collections. The insurance seed creates separate `knowledge_documents` and `knowledge_chunks` collections so the insurance domain can be developed without mixing it with user-uploaded documents.

### 5. Start the app

```bash
npm run dev
```

- React UI: http://localhost:5173
- API health: http://localhost:4000/api/health

## RAG workflow

1. Approved policy/manual/knowledge source text is loaded by the seed script.
2. Text is split into overlapping chunks.
3. Each chunk is embedded using `Xenova/all-MiniLM-L6-v2` (384 dimensions).
4. Chunk text, embedding, source, version key, tenant, and visibility metadata are stored in MongoDB.
5. A user question is embedded and relevant chunks are retrieved through Atlas Vector Search.
6. The retrieved passages are passed to the LLM as reference context.

## Important security boundary

This repository is a portfolio learning demo, not a production insurance service. It uses JWT authentication, ownership checks for private conversations and attachments, administrator-only shared document management, and customer-visible knowledge retrieval. It is not a general-purpose multi-tenant policy or claims authorization system.

Before handling real customer data, implement full tenant-scoped authorization, audit logs, encryption and retention controls, and independently verify access boundaries. Never let the model choose which customer records it may access. The backend must authorize every requested customer, policy, and claim before retrieving it. Keep internal claims manuals inaccessible to customer-facing roles.

The AI may summarize evidence and suggest a decision for a human handler. It must not independently authorize claim payment or replace required human sign-off.

## Current limitations

- The generic chat route is not yet connected to the insurance collections or seeded insurance knowledge collections.
- The generic upload flow uses its own `documents` and `chunks` collections.
- Scanned PDFs require OCR.
- Add background jobs for large imports and document re-indexing.
- Add tests that verify evaluation and security fixtures are never imported into production collections.



## Accounts, conversations, and administrator knowledge

- Public signup creates regular user accounts only.
- Conversations and messages are stored in MongoDB and scoped to the authenticated owner.
- Only an administrator can upload or delete shared knowledge documents. Uploaded files are embedded into `knowledge_chunks`, the same collection searched by Atlas AI.
- Set a strong random `JWT_SECRET` in `server/.env`. Never commit this file.

Create the first administrator after setting `ADMIN_EMAIL`, `ADMIN_PASSWORD` (14+ characters), and optionally `ADMIN_NAME` in `server/.env`:

```bash
npm run create:admin -w server
```

The command creates the admin account or promotes/resets the account matching `ADMIN_EMAIL`. Keep bootstrap credentials private. This learning app stores its session token in browser local storage; production should use secure HTTP-only cookies, CSRF protection, email verification, password reset, and monitoring.

## Conversation workspace

Signed-in users can find saved chats by title, rename conversations, and export their own saved transcript as a plain-text file. The server checks ownership on reads and renames. Chat history is loaded from MongoDB, and current database account roles are checked on authenticated requests. Exported text may include private content; handle it appropriately.

Run `npm test` for conversation input validation and `npm run build` for a production client build. This is a portfolio/demo application, not a certified insurance production system.
