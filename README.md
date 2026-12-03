# Jagan Travels

Full-stack bus booking, travel insights, and dynamic pricing analytics platform, organized into cleanly separated `frontend/` and `backend/` applications.

## Repository Structure

```text
jagantravelsproject/
├── frontend/   # React 19 + Vite SPA
├── backend/    # Spring Boot 3.5 (Java 17, Maven, PostgreSQL, JPA, Mail, Thymeleaf) REST API
└── data/       # POC dataset preparation pipeline (prepare_poc_dataset.py) & cleaned CSVs (poc_final/)
```

## Running the Backend (`backend/`)

Requirements: Java 17+, Maven (or `./mvnw`), PostgreSQL 14+.

1. In pgAdmin (or `psql`), create the `jagantravels` database:
   ```sql
   CREATE DATABASE jagantravels;
   ```
   (Optional) You can also execute [postgres_schema.sql](backend/src/main/resources/postgres_schema.sql) in pgAdmin's Query Tool, or let Spring Boot + `DatabaseInitializer` create all 16 tables and indexes automatically on startup.
2. Configure environment variables as needed:
   - `SERVER_PORT` (default: `8080`)
   - `SPRING_DATASOURCE_URL` (default: `jdbc:postgresql://localhost:5432/jagantravels`)
   - `SPRING_DATASOURCE_USERNAME` (default: `postgres`)
   - `SPRING_DATASOURCE_PASSWORD` (default: empty)
   - `SPRING_MAIL_USERNAME` / `SPRING_MAIL_PASSWORD`
   - `CORS_ALLOWED_ORIGINS` (default: `http://localhost:5173,http://localhost:4173,http://localhost:3000`)
3. Start the server:
   ```bash
   cd backend
   ./mvnw spring-boot:run
   ```

## Running the Frontend (`frontend/`)

Requirements: Node.js 18+ and npm.

1. Copy `.env.example` to `.env` if you want to customize the API URL:
   ```bash
   cd frontend
   cp .env.example .env
   ```
   (`VITE_API_URL` defaults to `http://localhost:8080`.)
2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```

## Preparing the Cleaned POC Dataset (`data/`)

```bash
python3 data/prepare_poc_dataset.py --input-zip /path/to/transactions.csv.zip
```

This cleans the raw Kaggle dataset and outputs the multi-horizon ML pool and 6-route Jagan Travels POC CSVs into `data/poc_final/`.
