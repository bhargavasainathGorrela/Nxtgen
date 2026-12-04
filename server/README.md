# API server setup

1. Create a Neon project and copy its PostgreSQL connection string.
2. Copy `.env.example` to `.env` in this directory and set `DATABASE_URL` to that connection string. Keep `.env` private; never put the URL in the React client or commit it.
3. From this directory, run `npm install` and `npm start`.
4. In `client`, copy `.env.example` to `.env`. Set `REACT_APP_API_URL` to the backend server's URL (use `http://localhost:5000` for local development). Restart or rebuild the React app after changing this value.
5. From `client`, run `npm start`.

The API creates its tables and enables `pgcrypto` in Neon at startup. A new database starts empty; add a user before signing in, for example:

```sql
INSERT INTO users (username, password_hash)
VALUES ('admin', crypt('admin123', gen_salt('bf')));
```

Customer and supplier accounts receive a database-generated unique ID when created; the existing account Code remains user-entered and unique.

`GET /api/accounts/report?type=customer` and `GET /api/accounts/report?type=supplier` return all matching account master records. The report date range is displayed for reference only because accounts do not store a creation date.

The existing app has no user-registration flow. This setup does not migrate business data from the previous SQL Server database. If the `users` table has the old `password` column, startup hashes existing passwords and clears the plaintext values.
