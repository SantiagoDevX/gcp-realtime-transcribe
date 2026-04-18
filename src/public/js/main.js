// ─── Socket ───────────────────────────────────────────────────────────────────
const socket = io();

// ─── State ────────────────────────────────────────────────────────────────────
let isRecording = false;
let currentMode = "browser"; // "browser" | "gcp"
let currentTranscript = "";

// ─── DOM Elements ─────────────────────────────────────────────────────────────
const appCard       = document.getElementById("app-card");
const recordButton  = document.getElementById("record-button");
const buttonCopy    = document.getElementById("copy-button");
const buttonClear   = document.getElementById("clear-button");
const transcriptEl  = document.getElementById("transcript");
const timerEl       = document.getElementById("timer");
const statusBadge   = document.getElementById("status-badge");
const modeBtns      = document.querySelectorAll(".mode-btn");

// ─── Toast Notifications ──────────────────────────────────────────────────────
/**
 * @param {string} message
 * @param {"error"|"success"|"info"} [type="info"]
 * @param {number} [duration=4000]
 */
const showToast = (message, type = "info", duration = 4000) => {
  const container = document.getElementById("toast-container");
  const toast = document.createElement("div");
  toast.className = `toast toast--${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add("toast--exit");
    toast.addEventListener("animationend", () => toast.remove(), { once: true });
  }, duration);
};

// ─── Status Badge ─────────────────────────────────────────────────────────────
/** @param {"idle"|"recording"|"processing"} state */
const updateStatusBadge = (state) => {
  const labels = { idle: "Inactivo", recording: "Grabando", processing: "Procesando" };
  statusBadge.textContent = labels[state] ?? "Inactivo";
  statusBadge.className = `badge badge--${state}`;
};

// ─── Timer ────────────────────────────────────────────────────────────────────
let timerInterval = null;
let timerSeconds = 0;

const startTimer = () => {
  timerSeconds = 0;
  timerEl.textContent = "00:00";
  timerInterval = setInterval(() => {
    timerSeconds++;
    const m = Math.floor(timerSeconds / 60).toString().padStart(2, "0");
    const s = (timerSeconds % 60).toString().padStart(2, "0");
    timerEl.textContent = `${m}:${s}`;
  }, 1000);
};

const stopTimer = () => { clearInterval(timerInterval); timerInterval = null; };
const resetTimer = () => { stopTimer(); timerSeconds = 0; timerEl.textContent = "00:00"; };

// ─── UI state helpers ─────────────────────────────────────────────────────────
const setRecordingUI = (recording) => {
  isRecording = recording;
  recordButton.classList.toggle("is-recording", recording);
  recordButton.setAttribute("aria-label", recording ? "Detener transcripción" : "Iniciar transcripción");
  recordButton.setAttribute("title",       recording ? "Detener transcripción" : "Iniciar transcripción");
  modeBtns.forEach((btn) => (btn.disabled = recording));
};

// ─── GCP Engine (Socket.IO + server-side Speech-to-Text) ─────────────────────
const gcpEngine = (() => {
  let stream = null;
  let audioContext = null;
  let audioInput = null;
  let processor = null;

  const start = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioContext = new AudioContext();
      audioInput = audioContext.createMediaStreamSource(stream);
      processor = audioContext.createScriptProcessor(1024, 1, 1);

      audioInput.connect(processor);
      processor.connect(audioContext.destination);

      processor.onaudioprocess = (e) => {
        const f32 = e.inputBuffer.getChannelData(0);
        const i16 = new Int16Array(f32.length);
        for (let i = 0; i < f32.length; i++) {
          i16[i] = Math.max(-32768, Math.min(32767, Math.floor(f32[i] * 32768)));
        }
        socket.emit("audioData", i16.buffer);
      };

      socket.emit("startTranscription");
      setRecordingUI(true);
      startTimer();
      updateStatusBadge("recording");
    } catch (err) {
      const messages = {
        NotAllowedError: "Acceso al micrófono denegado. Habilítalo en la configuración del navegador.",
        TypeError:       "Acceso al micrófono denegado. Habilítalo en la configuración del navegador.",
        NotFoundError:   "No se encontró ningún micrófono. Asegúrate de que esté conectado.",
      };
      showToast(messages[err.name] ?? "Error desconocido al acceder al micrófono.", "error");
      console.error("[gcp] getUserMedia failed:", err.message);
    }
  };

  const stop = () => {
    processor?.disconnect();
    if (processor) processor.onaudioprocess = null;
    audioInput?.disconnect();
    stream?.getTracks().forEach((t) => t.stop());
    if (audioContext && audioContext.state !== "closed") audioContext.close();
    audioContext = audioInput = processor = stream = null;
    socket.emit("stopTranscription");
    setRecordingUI(false);
    stopTimer();
    updateStatusBadge("idle");
    localStorage.removeItem("lastTranscript");
  };

  return { start, stop };
})();

// ─── Browser Engine (Web Speech API) ─────────────────────────────────────────
const browserEngine = (() => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;

  const isSupported = () => Boolean(SpeechRecognition);

  const start = () => {
    if (!isSupported()) {
      showToast("Tu navegador no soporta la Web Speech API. Usa Chrome o Edge.", "error");
      return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "es-ES";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          currentTranscript += result[0].transcript + " ";
          localStorage.setItem("lastTranscript", currentTranscript);
          updateStatusBadge("recording");
        } else {
          interim += result[0].transcript;
          updateStatusBadge("processing");
        }
      }
      transcriptEl.value = currentTranscript + interim;
      transcriptEl.scrollTop = transcriptEl.scrollHeight;
    };

    recognition.onerror = (event) => {
      const ignore = ["no-speech", "aborted"];
      if (!ignore.includes(event.error)) {
        showToast(`Error de reconocimiento: ${event.error}`, "error");
        console.error("[browser] SpeechRecognition error:", event.error);
      }
    };

    recognition.onend = () => {
      // Auto-restart only if still recording (e.g. browser times out after silence)
      if (isRecording) recognition.start();
    };

    recognition.start();
    setRecordingUI(true);
    startTimer();
    updateStatusBadge("recording");
  };

  const stop = () => {
    if (recognition) {
      recognition.onend = null; // prevent auto-restart
      recognition.stop();
      recognition = null;
    }
    setRecordingUI(false);
    stopTimer();
    updateStatusBadge("idle");
    localStorage.removeItem("lastTranscript");
  };

  return { start, stop, isSupported };
})();

// ─── Mode Switcher ────────────────────────────────────────────────────────────
const switchMode = (mode) => {
  if (isRecording) return; // safety guard
  currentMode = mode;
  appCard.dataset.mode = mode;

  modeBtns.forEach((btn) => {
    const isActive = btn.dataset.mode === mode;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
};

modeBtns.forEach((btn) => {
  btn.addEventListener("click", () => switchMode(btn.dataset.mode));
});

// ─── Record Button ────────────────────────────────────────────────────────────
recordButton.addEventListener("click", () => {
  if (isRecording) {
    if (currentMode === "gcp") gcpEngine.stop();
    else browserEngine.stop();
  } else {
    if (currentMode === "gcp") gcpEngine.start();
    else browserEngine.start();
  }
});

// ─── Action Buttons ───────────────────────────────────────────────────────────
buttonCopy.addEventListener("click", () => {
  const text = transcriptEl.value.trim();
  if (!text) { showToast("No hay texto para copiar.", "info"); return; }
  navigator.clipboard
    .writeText(text)
    .then(() => showToast("Texto copiado al portapapeles.", "success"))
    .catch(() => showToast("No se pudo copiar el texto.", "error"));
});

buttonClear.addEventListener("click", () => {
  currentTranscript = "";
  transcriptEl.value = "";
  resetTimer();
  localStorage.removeItem("lastTranscript");
});

// ─── GCP Socket Events ────────────────────────────────────────────────────────
socket.on("transcription", (data) => {
  if (currentMode !== "gcp") return;
  if (data.isFinal) {
    currentTranscript += data.text + " ";
    localStorage.setItem("lastTranscript", currentTranscript);
    updateStatusBadge("recording");
  } else {
    updateStatusBadge("processing");
  }
  transcriptEl.value = currentTranscript + (data.isFinal ? "" : data.text);
  transcriptEl.scrollTop = transcriptEl.scrollHeight;
});

socket.on("transcriptionError", (message) => {
  showToast(`Error de transcripción: ${message}`, "error");
  if (isRecording && currentMode === "gcp") gcpEngine.stop();
});

socket.on("connect_error", (err) => {
  console.error("[socket] Connection error:", err.message);
  if (currentMode === "gcp") showToast("No se puede conectar con el servidor.", "error");
});

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  const saved = localStorage.getItem("lastTranscript");
  if (saved) { currentTranscript = saved; transcriptEl.value = saved; }

  // Default mode: browser (if Web Speech API is available), else GCP
  const defaultMode = browserEngine.isSupported() ? "browser" : "gcp";
  switchMode(defaultMode);
});
