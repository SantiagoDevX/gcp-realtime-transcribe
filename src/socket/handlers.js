import colors from "colors";

/**
 * Gracefully ends and destroys a Google Speech streaming recognize stream.
 * @param {import("@google-cloud/speech").v1.StreamingRecognizeStream | null} stream
 * @returns {null}
 */
const destroyStream = (stream) => {
  if (stream && !stream.destroyed) {
    stream.end();
    stream.destroy();
  }
  return null;
};

/**
 * Registers all Socket.IO event handlers for a given IO server instance.
 * Each connected socket manages its own independent speech streaming session.
 *
 * @param {import("socket.io").Server} io
 * @param {import("@google-cloud/speech").SpeechClient} speechClient
 * @param {object} requestConfig - Google Speech streaming request config
 */
export const registerSocketHandlers = (io, speechClient, requestConfig) => {
  io.on("connection", (socket) => {
    console.log(`[socket] Client connected: ${socket.id}`.blue);

    /** @type {import("@google-cloud/speech").v1.StreamingRecognizeStream | null} */
    let recognizeStream = null;

    socket.on("startTranscription", () => {
      if (recognizeStream && !recognizeStream.destroyed) {
        console.warn(`[socket] Stream already active for ${socket.id}`.yellow);
        return;
      }

      console.log(`[socket] Starting transcription for ${socket.id}`.green);

      recognizeStream = speechClient
        .streamingRecognize(requestConfig)
        .on("error", (err) => {
          console.error(`[speech] Error for ${socket.id}:`.bgRed, err.message);
          socket.emit("transcriptionError", err.message);
          recognizeStream = destroyStream(recognizeStream);
        })
        .on("data", (data) => {
          const result = data.results?.[0];
          if (!result?.alternatives?.[0]) return;

          const transcript = result.alternatives[0].transcript;
          const isFinal = result.isFinal;

          socket.emit("transcription", { text: transcript, isFinal });
        });
    });

    socket.on("audioData", (data) => {
      if (!recognizeStream || recognizeStream.destroyed) {
        console.warn(`[socket] Received audio but stream is not active for ${socket.id}`.yellow);
        return;
      }
      recognizeStream.write(data);
    });

    socket.on("stopTranscription", () => {
      console.log(`[socket] Stopping transcription for ${socket.id}`.red);
      recognizeStream = destroyStream(recognizeStream);
    });

    socket.on("disconnect", (reason) => {
      console.log(`[socket] Client disconnected: ${socket.id} (${reason})`.yellow);
      recognizeStream = destroyStream(recognizeStream);
    });
  });
};
