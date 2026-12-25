import { createBackend } from "./app.mjs";
import { migratePostgres } from "../scripts/migrate-postgres.mjs";

if (process.env.DATABASE_PROVIDER === "postgres" || process.env.SUPABASE_DB_URL) {
  await migratePostgres();
}
const server = createBackend();
// Fail startup on bad credentials/missing migrations rather than serving an
// apparently healthy deployment that cannot persist data. Never fall back silently.
await server.databaseReady();
const reservationExpiryJob = server.startReservationExpiryJob();
await reservationExpiryJob.run();
const offerExpiryJob = server.startOfferExpiryJob();
await offerExpiryJob.run();
server.on("close", () => {
  reservationExpiryJob.stop();
  offerExpiryJob.stop();
});
const shutdown = () => {
  try { reservationExpiryJob.stop(); } catch {}
  try { offerExpiryJob.stop(); } catch {}
  try {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1000).unref();
  } catch {
    process.exit(0);
  }
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

const port = Number(process.env.PORT ?? 3001);
// const host = process.env.HOST ?? "127.0.0.1";
const host = process.env.HOST ?? "0.0.0.0";

function startListening(retries = 5, delay = 500) {
  server.listen(port, host, () => {
    console.log(`GreenLoop backend: http://${host}:${port}`);
  });
  server.on("error", (err) => {
    if (err.code === "EADDRINUSE" && retries > 0) {
      console.warn(`Port ${port} in use, retrying in ${delay}ms (${retries} attempts left)...`);
      setTimeout(() => {
        try { server.close(); } catch {}
        startListening(retries - 1, delay * 1.5);
      }, delay);
    } else {
      console.error("Server listen error:", err);
      process.exit(1);
    }
  });
}

startListening();
