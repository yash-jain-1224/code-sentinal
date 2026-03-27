# Enterprise CT Insider

A scalable, enterprise-grade web application that allows users to upload source code (ZIP files), performs deep automated analysis using a custom LLM, and generates detailed reports along with modernization strategies.

## Architecture Overview

```
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│  React UI   │────▶│  FastAPI      │────▶│  Azure Blob     │
│  (TypeScript)│    │  Backend      │     │  Storage        │
└─────────────┘     └──────┬───────┘     └─────────────────┘
                           │
                    ┌──────▼───────┐     ┌─────────────────┐
                    │  Azure Queue  │────▶│  Worker Service  │
                    │  / Service Bus│     │  (Analysis)      │
                    └──────────────┘     └──────┬──────────┘
                                                │
                                         ┌──────▼──────────┐
                                         │  Custom LLM     │
                                         │  Integration     │
                                         └──────┬──────────┘
                                                │
                                         ┌──────▼──────────┐
                                         │  Report Engine   │
                                         │  (HTML/MD/PDF)   │
                                         └─────────────────┘
```

## Tech Stack

- **Frontend:** React 18 + TypeScript + Zustand + Tailwind CSS
- **Backend:** Python FastAPI (async)
- **LLM:** Custom LLM API integration (OpenAI-compatible)
- **Cloud:** Microsoft Azure
- **Storage:** Azure Blob Storage
- **Database:** Azure Cosmos DB / SQLite (local dev)
- **Auth:** Azure Entra ID (OAuth2/OIDC)
- **Queue:** Azure Service Bus / In-memory (local dev)
- **Monitoring:** Azure Application Insights

## Project Structure

```
code-analysis/
├── frontend/          # React TypeScript application
│   ├── src/
│   │   ├── components/    # Reusable UI components
│   │   ├── pages/         # Page components
│   │   ├── store/         # Zustand state management
│   │   ├── services/      # API client services
│   │   ├── hooks/         # Custom React hooks
│   │   ├── types/         # TypeScript type definitions
│   │   └── utils/         # Utility functions
│   └── ...
├── backend/           # FastAPI Python application
│   ├── app/
│   │   ├── api/           # API route handlers
│   │   ├── services/      # Business logic services
│   │   ├── models/        # Database models
│   │   ├── schemas/       # Pydantic schemas
│   │   ├── core/          # Core configuration
│   │   ├── workers/       # Background job workers
│   │   └── utils/         # Utility functions
│   └── ...
├── infra/             # Infrastructure as Code
│   ├── terraform/
│   └── docker/
└── docs/              # Documentation
```

## Quick Start

### Prerequisites
- Node.js 18+
- Python 3.11+
- Docker (optional)

### Backend Setup
```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

### Docker Setup
```bash
docker-compose up --build
```

## Environment Variables

See `.env.example` files in both `frontend/` and `backend/` directories.

## API Documentation

Once the backend is running, visit:
- Swagger UI: http://localhost:8000/docs
- ReDoc: http://localhost:8000/redoc

## Features

- 🔐 **Authentication** — Azure Entra ID (RBAC) with dev-mode token login
- 📁 **Upload** — Drag-and-drop ZIP upload with progress bar and quick-upload mode
- 🔍 **Code Analysis** — Automated structure, quality, security, and cloud-readiness scanning
- 🤖 **LLM-Powered Insights** — AI generates executive summaries, recommendations, and risk assessments
- 📊 **Reports** — Rich, tabbed report viewer (overview, security, quality, cloud, recommendations)
- 🚀 **Modernization Planner** — Wizard-style UI to choose strategy & cloud, then generate full migration plans
- 📈 **Dashboard** — At-a-glance stats, recent projects, and average scores
- 🔄 **Pipeline** — Background processing with polling, retries, and status tracking
- 🧩 **Reusable UI** — Shared components (Spinner, EmptyState, ProgressBar, ScoreBadge, ConfirmDialog)
- 🎨 **Modern UI** — Tailwind CSS design system with animations, dark sidebar, and responsive layout

## Frontend Pages

| Page | Route | Description |
|------|-------|-------------|
| Login | `/login` | Dev-mode sign-in (email, name, role selector) |
| Dashboard | `/dashboard` | Project stats, recent projects, average scores |
| Projects | `/projects` | Searchable/filterable project list with pagination |
| Project Detail | `/projects/:id` | Project info, analysis status, scores, report links |
| Upload | `/upload` | Drag-and-drop ZIP upload with quick and manual modes |
| Report Viewer | `/reports/:id` | Tabbed report (overview, security, quality, cloud, recommendations, raw) |
| Modernization | `/modernize/:projectId` | Wizard: strategy → cloud → review → generate plan |
| 404 | `*` | Friendly not-found page |

## Backend API Endpoints

| Prefix | Description |
|--------|-------------|
| `POST /api/auth/dev-token` | Get a development JWT token |
| `GET  /api/auth/me` | Current user info |
| `GET  /api/projects` | List projects (search, filter, paginate) |
| `POST /api/projects` | Create a new project |
| `GET  /api/projects/{id}` | Get project details |
| `DELETE /api/projects/{id}` | Delete a project |
| `POST /api/upload` | Upload ZIP to an existing project |
| `POST /api/upload/quick` | Quick-upload: create project + upload in one call |
| `POST /api/analyze` | Trigger code analysis |
| `GET  /api/analyze/{id}/status` | Poll analysis status |
| `GET  /api/reports` | List reports |
| `GET  /api/reports/{id}` | Get report details |
| `GET  /api/reports/{id}/content` | Get rendered report content |
| `POST /api/modernize` | Trigger modernization planning |
| `GET  /api/modernize/{projectId}` | List modernization plans |

## Development

### Running in Development

```bash
# Terminal 1: Backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2: Frontend
cd frontend
npm install
npm run dev
```

The frontend dev server proxies `/api` requests to `http://localhost:8000`.

### Building for Production

```bash
cd frontend
npm run build  # outputs to dist/
```

### Code Quality

```bash
# Frontend
cd frontend
npm run lint          # ESLint
npx tsc --noEmit      # Type check

# Backend
cd backend
pytest                 # Unit tests
```

## License

Proprietary - Enterprise Use Only
