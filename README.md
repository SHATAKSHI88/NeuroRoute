# NeuroRoute

> Cost-aware, citation-backed question answering over your documents, with a regression gate that decides whether a configuration change is safe to ship.

**Live demo:** [https://neuro-route-rose.vercel.app](https://neuro-route-rose.vercel.app/login) (sign up for a free account to try it)

---

## 1. Project Overview

**What it is.** NeuroRoute is a full-stack retrieval-augmented question-answering (RAG) application. Users ask questions about a shared sample handbook (nine Markdown policy documents) and about up to five PDFs they upload themselves. Every answer is grounded in retrieved excerpts, carries citations, and ships with a full **trace** showing how it was produced: which model path was chosen, what it cost, how confident the system was, and whether it escalated.

**The problem it solves.** Sending every question to the largest model is expensive, and changing prompts, thresholds or models in a production QA system can silently make answers worse. NeuroRoute addresses both problems:

- **Cost vs. quality:** a router estimates each question's difficulty and risk, starts on the cheapest adequate model path, and escalates to a stronger one only when confidence is low.
- **Safe change management:** a labelled benchmark and an automated **regression gate** compare any candidate configuration against the approved baseline and block changes that reduce accuracy or break high-risk cases.

**Primary objective.** Demonstrate a production-minded LLM pipeline: guardrails, retrieval with abstention, confidence-scored routing, bounded escalation, full observability, and evaluation-driven release control.

**Intended users.**

- End users who need trustworthy, cited answers from internal documents.
- Developers and evaluators who want to inspect routing behaviour, cost and latency per request.
- Maintainers who tune pipeline settings and need evidence that a change is an improvement before it goes live.

---

## 2. Key Features

**Question answering**

- **Cited answers:** each answer lists the excerpts it used (document, heading, retrieval score) so claims can be checked.
- **Abstention:** if the best retrieval score is below the threshold, or the model reports the answer is not in the excerpts, the app says it could not find the answer instead of guessing.
- **Guardrails:** inputs are rejected when empty, longer than 500 characters, or matching prompt-injection or unsafe-request patterns (regex heuristics).
- **Per-question trace:** the Ask page shows the estimate, planned path, escalations, confidence breakdown, per-stage tokens, cost and latency, and the retrieved chunks.
- **History:** the 20 most recent questions per user can be reopened with their full trace.

**Routing and confidence**

- **Three answer paths:** `fast`, `standard` and `careful`, ordered from cheapest to strongest.
- **Estimator and planner:** a small model rates difficulty and risk; rules (including risk keywords such as `breach` or `legal hold`) pick the starting path.
- **Confidence scoring:** a weighted blend of the model's self-rating, a lexical grounding score against the cited excerpts, and, on the `careful` path, a verifier model's verdict.
- **Bounded escalation:** low-confidence answers move up one path at a time, subject to a per-question cost budget.

**Documents and accounts**

- **Authentication:** email and password signup/login with JWT sessions.
- **PDF upload:** logged-in users can upload up to 5 text-based PDFs (max 5 MB each); they are chunked, embedded and searchable only by their owner.
- **Data isolation:** uploads, traces and saved cases are always scoped to the authenticated user.

**LLM gateway**

- **Two providers:** Groq for answering and verification, Google Gemini for embeddings, fallback and judging.
- **Resilience:** per-model rate limiting, exponential backoff with jitter, `retry-after` support and automatic fallback to Gemini on provider failures.
- **Caching and usage log:** every real call is logged with tokens, cost and latency; replayable results double as a response cache.
- **Hourly limit:** 30 questions per user per hour to protect shared free-tier quotas.

**Evaluation and release gate**

- **Benchmark of 45 labelled cases** across five categories (easy, moderate, high-risk, unanswerable, adversarial).
- **Layered grading:** required-fact matching, an LLM judge, and citation accuracy.
- **Fixed-pipeline reference:** a single-large-model run used as a quality reference for the router.
- **Regression gate:** compares a candidate to the approved baseline and the fixed reference, then returns `approved` or `blocked` with per-rule explanations (see [Application Workflow](#6-application-workflow)).
- **Live settings from the baseline:** the running app uses the settings of the approved baseline run, so an approved change actually goes live.
- **Save as regression case:** a user can turn an answered or not-found response into a labelled case (question, expected answer, required facts, gold documents) and export saved cases to a candidate file.
- **Dashboard pages:** Benchmark (baseline vs. fixed pipeline, by category and case), Compare (read-only gate preview for a candidate run) and Settings (model slots and gate state).

---

## 3. Tech Stack

### Frontend

| Technology | Purpose |
| --- | --- |
| React 19 | UI library |
| React Router 7 (`react-router-dom`) | Client-side routing |
| Vite 8 | Dev server and build tool |
| JavaScript (JSX) | Language |
| Plain CSS (`src/index.css`) | Styling |
| Google Fonts (Inter, JetBrains Mono) | Typography, loaded from `index.html` |

### Backend

| Technology | Purpose |
| --- | --- |
| Node.js (ES modules) | Runtime |
| Express 5 | HTTP API |
| `cors` | Origin allow-list from `CLIENT_ORIGIN` |
| `jsonwebtoken` | JWT (HS256, 7-day expiry) |
| `bcryptjs` | Password hashing |
| `multer` | PDF upload handling (memory storage) |
| `unpdf` | PDF text extraction |
| `dotenv` | Environment configuration |
| `core-js` | Iterator-helper polyfill imported at server start |

### Database

| Technology | Purpose |
| --- | --- |
| MongoDB via Mongoose 9 | Users, documents, chunks and embeddings, traces, LLM call log/cache, embedding cache, evaluation runs/results, gate state/decisions, regression cases |

Vector search is done in application code: chunk embeddings are stored in MongoDB and ranked by dot product (vectors are normalised, so this equals cosine similarity). No separate vector database is used.

### AI/LLM Integration

| Component | Model / service |
| --- | --- |
| Estimator and `fast` path | Groq `openai/gpt-oss-20b` (low reasoning effort) |
| `standard` path | Groq `openai/gpt-oss-120b` (low effort) |
| `careful` path and fixed baseline | Groq `openai/gpt-oss-120b` (medium effort) |
| Verifier (`careful` path only) | Groq `qwen/qwen3.8-27b` |
| Fallback for all Groq slots | Google Gemini `gemini-3.5-flash-lite` |
| Evaluation judge | Google Gemini `gemini-3.5-flash-lite` |
| Embeddings | Google Gemini `gemini-embedding-001` (768 dimensions) |

Both providers are called directly over HTTPS with `fetch`; no vendor SDKs are used. Model slots are defined in `server/src/llm/config.js`.

### Libraries and Tools

- **ESLint 10** with `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh` (client linting)
- **`@vitejs/plugin-react`** (Vite React integration)
- **Node.js built-in test runner** (`node --test`) for server unit tests
- **Command-line scripts** in `server/scripts/` for ingestion, evaluation, gating and smoke tests

### Deployment and Infrastructure

- The client is deployed on **Vercel** at [neuro-route-rose.vercel.app](https://neuro-route-rose.vercel.app/login). `client/vercel.json` contains the single-page-app rewrite (all routes to `/index.html`).
- The server is a standard Node process (`npm start`) configured through environment variables and requires a reachable MongoDB instance.
- No Dockerfile or CI configuration is included in the repository.

---

## 4. System Architecture

The React single-page app talks to a stateless Express API over REST, authenticating with a Bearer JWT. The API reads and writes MongoDB, which holds both application data and the vector index. All model traffic goes through a single LLM gateway that handles caching, pacing, retries and fallback, and the evaluation harness reuses the exact same pipeline code as the live app.

```mermaid
flowchart LR
    subgraph Client["Client (React + Vite)"]
        UI["Pages: Ask, Benchmark, Compare, Settings, Login"]
        API_JS["api.js (fetch + JWT)"]
        UI --> API_JS
    end

    subgraph Server["Server (Express 5)"]
        Routes["Routes: auth, documents, ask, eval, cases"]
        Auth["requireAuth middleware"]
        Pipeline["Pipeline: guardrails, retrieval, router, answer, escalation"]
        RAG["RAG: chunker, embeddings, retrieve"]
        Gateway["LLM gateway: cache, limiter, retry, fallback"]
        Eval["Eval: runner, grader, judge, gate"]
        Routes --> Auth
        Auth --> Pipeline
        Pipeline --> RAG
        Pipeline --> Gateway
        Eval --> Pipeline
        Eval --> Gateway
    end

    subgraph Data["MongoDB"]
        DB[("Users, Documents, Chunks + embeddings, Traces, LlmCalls, EmbeddingCache, EvalRuns, EvalResults, GateState, GateDecisions, RegressionCases")]
    end

    subgraph LLMs["External AI services"]
        Groq["Groq: gpt-oss-20b, gpt-oss-120b, qwen3.8-27b"]
        Gemini["Google Gemini: flash-lite (fallback, judge), embedding-001"]
    end

    API_JS -- "REST / JSON" --> Routes
    Routes --> DB
    RAG --> DB
    Gateway --> DB
    Gateway --> Groq
    Gateway --> Gemini
    RAG --> Gemini
    CLI["CLI scripts: ingest, eval, gate"] --> Eval
    CLI --> DB
```

### Layered block diagram

```mermaid
flowchart TB
    subgraph L1["Presentation layer"]
        direction LR
        P1["Login"] --- P2["Ask + History + Documents"] --- P3["Benchmark"] --- P4["Compare"] --- P5["Settings"]
    end
    subgraph L2["API layer (Express 5)"]
        direction LR
        A1["CORS + JSON body limit 100kb"] --> A2["requireAuth (JWT)"] --> A3["Routes: auth, documents, ask, eval, cases"]
    end
    subgraph L3["Domain layer"]
        direction LR
        D1["Pipeline: guardrails, router, answer, confidence, escalation"]
        D2["RAG: chunker, embeddings, retrieve"]
        D3["Eval: runner, grade, judge, metrics, gate"]
    end
    subgraph L4["LLM gateway"]
        direction LR
        G1["Response cache"] --> G2["Per-model rate limiter"] --> G3["Retry with backoff"] --> G4["Fallback to Gemini"]
    end
    subgraph L5["Data and providers"]
        direction LR
        S1[("MongoDB")]
        S2["Groq API"]
        S3["Google Gemini API"]
    end
    L1 -- "REST / JSON" --> L2
    L2 --> L3
    L3 --> L4
    L3 --> S1
    L4 --> S1
    L4 --> S2
    L4 --> S3
    D2 --> S3
```

### LLM gateway block diagram

```mermaid
flowchart LR
    CALL["callLLM(slot, messages)"] --> RES["Resolve slot to model and effort (DEV_MODE override)"]
    RES --> CK{"Cached in LlmCall?"}
    CK -- "hit" --> RET["Return stored result"]
    CK -- "miss" --> LIM["Rate limiter (RPM / TPM per model)"]
    LIM --> PRI["Primary provider: Groq"]
    PRI -- "ok" --> LOG["Log tokens, cost, latency to LlmCall"]
    PRI -- "failure after retries" --> FB["Fallback: Gemini flash-lite"]
    FB --> LOG
    LOG --> RET
```

### Data model block diagram

```mermaid
flowchart LR
    U[("User")] --> DOC[("Document")]
    DOC --> CH[("Chunk + embedding")]
    U --> TR[("Trace")]
    U --> RC[("RegressionCase")]
    ER[("EvalRun")] --> EV[("EvalResult")]
    GS[("GateState")] --> ER
    GD[("GateDecision")] --> ER
    LC[("LlmCall: log and cache")]
    EC[("EmbeddingCache")]
```

**Request-response workflow for `POST /api/ask`**

1. The browser sends the question with the user's JWT; `requireAuth` verifies it and attaches the user id.
2. The route enforces the hourly limit (30 questions per user), then loads the **live settings** (the settings of the approved baseline run, cached for 60 seconds, or built-in defaults).
3. The pipeline runs input guardrails, embeds the query (Gemini), and ranks the shared corpus plus the user's own uploads from MongoDB.
4. If retrieval is too weak the pipeline abstains without any answering call. Otherwise the estimator and planner choose a path and the answer path runs, escalating if confidence is low.
5. Each model call goes through the gateway (cache lookup, rate limiter, retry, Gemini fallback) and is logged to MongoDB.
6. The finished trace is stored in the `traces` collection and returned as `{ id, trace }`. The client renders the answer, citations and trace panel.

---

## 5. Project Structure

```text
NeuroRoute/
├── .gitignore
├── README.md
├── docs/
│   └── screenshots/                # UI screenshots used in this README
├── client/                         # React single-page app
│   ├── .env.example
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── vercel.json                 # SPA rewrite
│   ├── vite.config.js
│   ├── public/                     # favicon.svg, icons.svg
│   └── src/
│       ├── main.jsx                # Entry: Router + AuthProvider
│       ├── App.jsx                 # Routes and auth-guarded pages
│       ├── api.js                  # fetch wrapper (base URL + JWT header)
│       ├── auth.jsx                # Auth context (login, signup, logout)
│       ├── format.js
│       ├── index.css
│       ├── pages/
│       │   ├── Ask.jsx             # Question input, answer, history
│       │   ├── Benchmark.jsx       # Baseline vs. fixed pipeline results
│       │   ├── Compare.jsx         # Read-only gate preview for a candidate run
│       │   ├── Settings.jsx        # Model slots and gate state
│       │   └── Login.jsx           # Login / signup
│       └── components/
│           ├── Layout.jsx          # Sidebar, header, navigation
│           ├── AnswerCard.jsx
│           ├── CitationPanel.jsx
│           ├── TracePanel.jsx
│           ├── History.jsx
│           ├── Documents.jsx       # PDF upload and delete
│           ├── SaveCase.jsx        # Save an answer as a regression case
│           └── PairTable.jsx
└── server/                         # Express API, pipeline, evaluation harness
    ├── .env.example
    ├── package.json
    ├── benchmark/
    │   ├── questions.json          # 45 labelled benchmark cases
    │   ├── meta.json               # Expected corpus hash
    │   └── v2.json, v3.json, bad.json   # Sample candidate settings files
    ├── corpus/                     # 9 sample handbook documents (Markdown)
    ├── scripts/                    # CLI tools (ingest, eval, gate, smoke tests, ...)
    ├── test/                       # Unit tests (node --test)
    └── src/
        ├── index.js                # App bootstrap, middleware, route mounting
        ├── routes/                 # auth, documents, ask, eval, cases
        ├── middleware/auth.js      # JWT verification
        ├── models/                 # Mongoose schemas
        ├── pipeline/               # guardrails, router, answer, confidence,
        │                           # escalation, settings, pipeline
        ├── rag/                    # chunker, embeddings, ingest, retrieve
        ├── llm/                    # gateway, config, providers (groq, gemini),
        │                           # limiter, retry, attempt, errors, usage, util
        └── eval/                   # runner, grade, judge, metrics, gate, gateStore,
                                    # regression, report, cases, normalize, loadSettings
```

---

## 6. Application Workflow

### User journey

1. **Sign up or log in** on the Login page. The JWT is stored in `localStorage` and sent as a Bearer token on every request; on reload the app calls `/api/auth/me` to restore the session.
2. **(Optional) upload PDFs** from the Ask page. The server validates the file, extracts text, chunks and embeds it, and stores it privately for that user.
3. **Ask a question.** The answer card shows the response, citations and a trace panel. Past questions appear in the history list.
4. **(Optional) save the answer as a regression case** by supplying the expected answer, required facts and gold documents.
5. **Review quality** on the Benchmark, Compare and Settings pages, which show the approved baseline, the fixed-pipeline reference, recent gate decisions and a read-only preview of any candidate run.

### Screenshots

| Login | Ask |
| --- | --- |
| ![Login page](docs/screenshots/login.png) | ![Ask page](docs/screenshots/ask.png) |

| Benchmark | Compare (gate preview) |
| --- | --- |
| ![Benchmark page](docs/screenshots/benchmark.png) | ![Compare page showing a blocked candidate](docs/screenshots/compare.png) |

### Question-answering pipeline

```mermaid
flowchart TD
    Q["User question"] --> G{"Auth and input guardrails: length, injection, unsafe"}
    G -- "blocked" --> R["Refuse with reason"]
    G -- "ok" --> RET["Retrieve top-K chunks: shared corpus + user's PDFs"]
    RET --> LOW{"Best score below abstain threshold?"}
    LOW -- "yes" --> AB["Abstain: could not find this in the documents"]
    LOW -- "no" --> EST["Estimator (small model): difficulty and risk; invalid JSON falls back to moderate / medium"]
    EST --> PLAN["Planner: risk keywords and estimate choose start path"]
    PLAN --> PATH["Run path: FAST (small model), STANDARD (medium model), CAREFUL (large model + verifier)"]
    PATH --> CONF["Confidence = weighted self-rating + grounding + verifier"]
    CONF --> OK{"Confidence at or above path threshold?"}
    OK -- "yes" --> ANS["Answer with citations + trace"]
    OK -- "no" --> BUD{"Budget left and a stronger path exists?"}
    BUD -- "yes" --> ESC["Escalate to next path"]
    ESC --> PATH
    BUD -- "no" --> ANS
```

**Major processing steps**

1. **Guardrails** (`pipeline/guardrails.js`): rejects empty or over-long (over 500 characters) questions and regex-matched injection or unsafe requests. These are heuristics only, so paraphrases and other languages can pass.
2. **Retrieval** (`rag/retrieve.js`): the query is embedded with `gemini-embedding-001` and ranked against stored chunk vectors (top 4 by default). Documents are chunked by `##`/`###` headings into pieces of up to about 1,000 characters with 150 characters of overlap.
3. **Abstain check**: a best score below `abstainThreshold` (default 0.6) ends the request with no answering call.
4. **Estimate and plan** (`pipeline/router.js`): the `estimator` slot returns `{difficulty, risk}`. A risk keyword or `high` risk forces `careful`; otherwise difficulty maps to `fast`, `standard` or `careful`, and `medium` risk lifts the start to at least `standard`.
5. **Answer** (`pipeline/answer.js`): the model receives the excerpts wrapped in tags and replies in JSON (`found`, `answer`, `cited`, `confidence`). Excerpts are treated as untrusted data.
6. **Confidence** (`pipeline/confidence.js`): weighted average of the model's self-rating (0.3), grounding (0.3) and, on `careful`, a verifier verdict (0.4); missing signals are dropped and the weights renormalised. An answer that cites nothing has its grounding capped at 0.5.
7. **Escalation** (`pipeline/escalation.js`): if confidence is below the path threshold (`fast` 0.75, `standard` 0.7), the next path is tried, unless the cumulative cost has reached the budget (default $0.004). A "not found" result from `fast` is escalated once to confirm.
8. **Persist and return**: the trace is saved per user and returned to the client.

### Evaluation and regression-gate workflow

```mermaid
flowchart TD
    A["Change a setting: thresholds, prompts, weights, budget"] --> B["Save as a candidate settings file (new version name)"]
    A2["Live answer worth keeping"] -.-> RC["Save as regression case"]
    B --> C["npm run eval: run the 45-case benchmark (resumable, cached)"]
    C --> D["Grade each case: required facts + LLM judge + citation check"]
    D --> E["Compare candidate vs. approved BASELINE and vs. FIXED pipeline"]
    E --> F{"Gate rules"}
    F -- "accuracy drops more than 3 points" --> X["BLOCK"]
    F -- "any high-risk case regresses" --> X
    F -- "more than 5 points below fixed pipeline" --> X
    F -- "none of the above" --> Y["APPROVE: candidate becomes the new baseline"]
    X --> Z["Show fixed / regressed / unchanged cases"]
```

1. **Candidate settings:** a JSON file containing only the changed fields plus a new `version` (see `server/benchmark/v2.json`). Unknown keys are rejected.
2. **Benchmark run** (`npm run eval`): runs every case through the pipeline against the shared corpus only, with limited concurrency. Runs are named, fingerprinted (settings, corpus hash, questions hash) and resumable; results already cached are replayed rather than re-billed. Runs made in `DEV_MODE` are rejected unless `--allow-dev` is passed, and cannot be used by the gate.
3. **Grading:** `refuse` and `abstain` cases pass on the expected status. `answer` cases must contain every required fact (alternative wordings allowed) **and** be judged `correct` by the Gemini judge. Citation accuracy is tracked separately.
4. **Gate** (`npm run gate`): requires complete, non-dev runs with identical corpus and question hashes. It applies three rules (accuracy drop of at most 3 points vs. the baseline, no high-risk regressions, within 5 points of the fixed pipeline) and records the decision. **Approval promotes the candidate to baseline**, and the live app adopts its settings within about a minute.
5. **Review:** the Benchmark page shows baseline vs. fixed results; the Compare page previews the gate verdict for any completed router run without changing the baseline.

---

## 7. Installation and Setup

### Prerequisites

- **Node.js** and **npm**. A current release is required (Vite 8 and ESLint 10 target Node 20.19+ or 22.12+; the repository does not declare an `engines` field).
- **MongoDB**: a MongoDB Atlas cluster or a local MongoDB instance, and its connection string.
- **Groq API key** (answering, estimation and verification).
- **Google Gemini API key** (embeddings, fallback and judging), for example from Google AI Studio.
- **Git**

### Clone the Repository

```bash
git clone https://github.com/SHATAKSHI88/NeuroRoute.git
cd NeuroRoute
```

### Backend Setup

1. Navigate to the server directory:

   ```bash
   cd server
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Configure environment variables (see [Environment Variables](#8-environment-variables)):

   ```bash
   cp .env.example .env
   # then edit .env and fill in MONGODB_URI, JWT_SECRET, GROQ_API_KEY, GEMINI_API_KEY
   ```

4. Load the sample handbook into MongoDB (embeds the nine documents with Gemini; needed for the sample-document questions and the benchmark):

   ```bash
   npm run ingest
   ```

   Re-running this command replaces the existing corpus. The benchmark expects the original, unmodified corpus files (checked by hash).

5. Start the backend server:

   ```bash
   npm run dev      # watch mode
   # or
   npm start
   ```

   The API listens on `http://localhost:4000` by default. Check it with `curl http://localhost:4000/health`, which returns `{"ok":true}`.

Other useful server commands:

| Command | Purpose |
| --- | --- |
| `npm test` | Run the unit tests (`node --test`) |
| `npm run ask -- "question"` | Ask a question from the command line |
| `npm run search -- "query"` | Show raw retrieval results for a query |
| `npm run eval -- --mode=router --run=NAME` | Run the benchmark (`--mode=fixed` for the reference run; also supports `--settings`, `--only`, `--concurrency`, `--regrade`, `--allow-dev`) |
| `npm run eval:report -- <run> [<other run>]` | Print a run report or a comparison |
| `npm run gate -- --init --baseline=<router run> --fixed=<fixed run>` | Initialise the gate |
| `npm run gate -- --candidate=<router run> [--dry]` | Evaluate a candidate (approval updates the baseline unless `--dry`) |
| `npm run export:cases` | Export saved regression cases to `benchmark/regression-candidates.json` |
| `npm run smoke:models`, `npm run smoke:ping` | Provider connectivity checks |

### Frontend Setup

1. Navigate to the client directory (from the repository root):

   ```bash
   cd client
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Configure environment variables:

   ```bash
   cp .env.example .env
   ```

   The default `VITE_API_URL=http://localhost:4000` matches the backend default.

4. Start the frontend development server:

   ```bash
   npm run dev
   ```

   Vite serves the app at `http://localhost:5173`, which matches the default `CLIENT_ORIGIN` on the server. Other scripts: `npm run build`, `npm run preview`, `npm run lint`.

To populate the Benchmark, Compare and Settings pages, run a `fixed` and a `router` benchmark and initialise the gate (see the command table above); until then those pages show that no baseline exists yet.

---

## 8. Environment Variables

All values below are placeholders. Never commit a real `.env` file (it is listed in `.gitignore`).

### Server (`server/.env`)

| Variable | Required | Purpose | Example |
| --- | --- | --- | --- |
| `MONGODB_URI` | **Required** | MongoDB connection string. The server exits at startup if missing. | `mongodb+srv://<user>:<password>@<cluster>/<db>` |
| `JWT_SECRET` | **Required** | Secret used to sign and verify JWTs. The server exits at startup if missing. Use a long random value. | `<long-random-string>` |
| `GROQ_API_KEY` | **Required** for answering | Groq API key for the estimator, answer and verifier models. | `<your-groq-api-key>` |
| `GEMINI_API_KEY` | **Required** | Gemini key for embeddings (retrieval and ingestion), fallback and the evaluation judge. | `<your-gemini-api-key>` |
| `CLIENT_ORIGIN` | Optional | Comma-separated list of allowed browser origins (CORS). Default `http://localhost:5173`. | `http://localhost:5173` |
| `PORT` | Optional | API port. Default `4000`. Not listed in `.env.example`. | `4000` |
| `DEV_MODE` | Optional | When `true`, routes every Groq slot to `gpt-oss-20b` to save quota. Benchmark runs made in this mode are rejected by default and by the gate. Default `false`. | `false` |
| `GROQ_PING_MODELS` | Optional | Comma-separated Groq model ids used only by `npm run smoke:ping`. | `<model-id-1>,<model-id-2>` |
| `GEMINI_CHAT_MODEL` | Optional | Gemini chat model id used only by the smoke-test script. | `<gemini-model-id>` |
| `GEMINI_EMBED_MODEL` | Optional | Gemini embedding model id used only by the smoke-test script. | `<gemini-embedding-model-id>` |
| `API_URL` | Optional | Base URL used only by helper scripts such as `scripts/ask-api.js`. Default `http://localhost:4000`. | `http://localhost:4000` |

### Client (`client/.env`)

| Variable | Required | Purpose | Example |
| --- | --- | --- | --- |
| `VITE_API_URL` | **Required** | Base URL of the backend API, read at build time by Vite. | `http://localhost:4000` |

---

## 9. API Documentation

All JSON endpoints return errors as `{ "error": "<message>" }`. Routes marked **Auth** require the header `Authorization: Bearer <token>`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | No | Liveness check |
| POST | `/api/auth/signup` | No | Create an account and return a token |
| POST | `/api/auth/login` | No | Log in and return a token |
| GET | `/api/auth/me` | Yes | Return the current user |
| POST | `/api/ask` | Yes | Ask a question and receive an answer with its trace |
| GET | `/api/traces` | Yes | List the user's 20 most recent questions |
| GET | `/api/traces/:id` | Yes | Fetch the full trace of one of the user's questions |
| POST | `/api/documents` | Yes | Upload a PDF (`multipart/form-data`, field `file`) |
| GET | `/api/documents` | Yes | List the user's uploaded documents |
| DELETE | `/api/documents/:id` | Yes | Delete an uploaded document and its chunks |
| POST | `/api/documents/search` | Yes | Debug endpoint: raw top-5 retrieval results for a query |
| GET | `/api/cases/documents` | Yes | List sample-handbook documents a case may reference |
| POST | `/api/cases` | Yes | Save an answered or not-found response as a regression case |
| GET | `/api/eval/runs` | Yes | List benchmark runs |
| GET | `/api/gate` | Yes | Gate state, baseline and fixed-run summaries, per-case results, recent decisions, model slots |
| GET | `/api/compare?candidate=<run>` | Yes | Read-only gate verdict for a candidate run (never changes the baseline) |

### Authentication

`POST /api/auth/signup` and `POST /api/auth/login` accept the same body. The email must be valid and the password 8 to 72 characters.

```json
{ "email": "user@example.com", "password": "<password>" }
```

Response (`201` for signup, `200` for login):

```json
{ "token": "<jwt>", "user": { "id": "<user-id>", "email": "user@example.com" } }
```

Errors: `400` invalid input, `409` email already registered (signup), `401` wrong email or password (login).

### Ask a question

`POST /api/ask`

```json
{ "question": "How long do I have to request a refund on an annual plan?" }
```

Response (abbreviated; the `trace` carries more fields, including estimate, escalations, stages and totals):

```json
{
  "id": "<trace-id>",
  "trace": {
    "question": "...",
    "mode": "router",
    "settingsVersion": "<version>",
    "status": "answered",
    "path": "<fast | standard | careful>",
    "answer": "...",
    "confidence": 0.0,
    "citations": [
      { "n": 1, "docSlug": "<slug>", "docTitle": "...", "heading": "...", "score": 0.0, "text": "..." }
    ],
    "escalations": [],
    "totals": { "calls": 0, "promptTokens": 0, "completionTokens": 0, "costUsd": 0, "llmLatencyMs": 0 }
  }
}
```

`status` is one of `answered`, `abstained`, `refused` or `error`. Refused and abstained requests report `path: "none"`. Other responses: `429` when the hourly limit of 30 questions is reached, `503` when the assistant is unavailable.

### Traces

- `GET /api/traces` returns `{ "traces": [{ "_id", "question", "path", "status", "confidence", "createdAt" }] }`.
- `GET /api/traces/:id` returns `{ "id": "<trace-id>", "trace": { ... } }`, or `404` if the trace does not exist or belongs to another user.

### Documents

`POST /api/documents` (PDF only, max 5 MB, up to 5 per user, text between 200 and 80,000 characters):

```bash
curl -X POST http://localhost:4000/api/documents \
  -H "Authorization: Bearer <token>" \
  -F "file=@./handbook.pdf"
```

```json
{ "document": { "id": "<doc-id>", "title": "handbook", "filename": "handbook.pdf", "chunkCount": 0, "charCount": 0, "createdAt": "..." } }
```

Errors: `409` document limit reached, `413` file or extracted text too large, `415` not a PDF, `422` unreadable or scanned PDF, `503` indexing unavailable. `GET /api/documents` returns `{ "documents": [...] }`; `DELETE /api/documents/:id` returns `{ "ok": true }`.

`POST /api/documents/search` with `{ "query": "..." }` (1 to 500 characters) returns `{ "results": [{ "source", "docTitle", "heading", "score", "text" }] }`.

### Regression cases

`POST /api/cases` saves a case from one of the user's own traces (maximum 20 per user):

```json
{
  "traceId": "<trace-id>",
  "behavior": "answer",
  "category": "easy",
  "expected_answer": "...",
  "facts": "fact one\nwording a | wording b",
  "gold_docs": ["<corpus-document-slug>"]
}
```

`facts` takes one required fact per line, with `|` separating acceptable wordings. `behavior` is `answer` or `abstain` (an `abstain` case needs only `expected_answer`). Response: `201` with `{ "case": { "caseId": "R-xxxxxx" } }`. Errors: `400` validation, `404` unknown trace, `409` limit reached or case already saved for this answer.

### Evaluation

- `GET /api/eval/runs` returns `{ "runs": [{ "name", "mode", "status", "settingsVersion", "caseCount", "subset", "devMode", "summary": { "overall": {...} }, "createdAt" }] }`.
- `GET /api/gate` returns `{ state, baseline, fixed, cases, decisions, slots }`; `state` is `null` until the gate has been initialised.
- `GET /api/compare?candidate=<run-name>` returns `{ decision, baselineRun, candidateRun }`, where `decision.verdict` is `approved`, `blocked` or `invalid`, with rule-by-rule results and a fixed/regressed/unchanged breakdown. Returns `404` if the gate is not initialised.

---

## 10. Future Improvements

These are ideas, **not** implemented features:

- Re-run regressed benchmark cases automatically before blocking, to rule out flaky results.
- Move vector search to an indexed vector store (for example MongoDB Atlas Vector Search) instead of scoring all candidate chunks in application code.
- Allow editing and proposing candidate settings from the Settings page instead of CLI-only changes.
- Support OCR for scanned PDFs and additional file formats.
- Add integration and end-to-end tests for the API and UI, and a CI workflow.
- Add a Dockerfile and documented production deployment for the API.
- Strengthen guardrails beyond regex heuristics (for example with a classifier).
- Add streaming responses for long answers.

---

## 11. Contributing

1. Fork the repository and create a feature branch (`git checkout -b feature/short-description`).
2. Keep changes focused. Follow the existing code style (ES modules, plain CSS, small single-purpose modules).
3. For server changes, run `npm test` in `server/`. For client changes, run `npm run lint` in `client/`.
4. If you change pipeline behaviour or settings, run the benchmark and the gate and include the results in your pull request description.
5. Never commit secrets (`.env`) or modify the frozen benchmark corpus and `benchmark/questions.json` without updating the expected hash and re-baselining.
6. Open a pull request describing what changed and why.

---

## 12. License

The repository does not include a `LICENSE` file. The only license information present is the `"license": "ISC"` field in `server/package.json`. No license is declared for the client (`client/package.json` is marked `private`).

---

## 13. Author

Shatakshi Pandey ([@SHATAKSHI88](https://github.com/SHATAKSHI88))
