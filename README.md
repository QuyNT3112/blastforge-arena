# BLASTFORGE ARENA

An original, production-oriented, browser-based 3D multiplayer arena game inspired by classic bomb-placement and arena-survival gameplay.

## Architecture

- **Frontend (`frontend/`)**: React + TypeScript + Vite + Three.js (100% procedural 3D geometry, materials, textures, particles, and animations; zero external 3D models or image assets).
- **Main Backend (`backend/`)**: Node.js + TypeScript + Express + `ws` (WebSocket). Authoritative 25 TPS game simulation, 15 Hz state broadcast, modular services for Auth, Matchmaking, Economy/Wallet Ledger, Shop, Inventory/Loadouts, Progression/Missions/Achievements, Battle Pass/Seasons, Events, Social/Leaderboards, and RBAC Admin/LiveOps.
- **AI Service (`ai-service/`)**: Python + FastAPI. Independent tactical AI engine with A* pathfinding, bomb blast prediction, threat maps, escape-route planning, power-up evaluation, and Easy/Normal/Hard difficulty profiles.
- **Database (`database/`)**: Production PostgreSQL schema (Modules A–K + `admin_audit_logs`) with atomic transactions, idempotency keys, and seed data, plus Redis for real-time room state, matchmaking, caching, and rate limiting.

## Quick Start (Docker Compose - Production Stack)

```bash
docker compose up --build
```

- Frontend: `http://localhost:5173`
- Backend API & WebSocket: `http://localhost:4000`
- AI Service: `http://localhost:8000`

## Quick Start (Local Dev Mode without Docker/Postgres/Redis)

The backend supports `USE_IN_MEMORY_DB=true` (configured in `backend/.env.example`) for instant local testing:

1. **AI Service**:
   ```bash
   cd ai-service
   pip install -r requirements.txt
   uvicorn app.main:app --host 0.0.0.0 --port 8000
   ```
2. **Backend**:
   ```bash
   cd backend
   npm install
   npm run dev
   ```
3. **Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
