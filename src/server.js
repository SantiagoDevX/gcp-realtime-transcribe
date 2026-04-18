import express from "express";
import http from "http";
import path from "path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import { SpeechClient } from "@google-cloud/speech";
import colors from "colors";

import { config } from "./config.js";
import { registerSocketHandlers } from "./socket/handlers.js";

// ─── Setup ───────────────────────────────────────────────────────────────────

const __dirname = dirname(fileURLToPath(import.meta.url));

if (!config.app.path_credentials) {
  console.error(
    "❌ ERROR: No se encontró la variable GOOGLE_APPLICATION_CREDENTIALS.".red
  );
  //process.exit(1);
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.set("port", config.app.port);
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ─── Google Speech ────────────────────────────────────────────────────────────

const speechClient = new SpeechClient();

// ─── Socket.IO ───────────────────────────────────────────────────────────────

registerSocketHandlers(io, speechClient, config.requestConfig);

// ─── Server Start ─────────────────────────────────────────────────────────────

server.listen(app.get("port"), () => {
  console.log(`🚀 Server running at http://localhost:${app.get("port")}`.bgGreen.bold);
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────

const shutdown = (signal) => {
  console.log(`\n[server] Received ${signal}. Shutting down gracefully…`.yellow);
  io.close(() => {
    server.close(() => {
      console.log("[server] Server closed.".green);
      process.exit(0);
    });
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
