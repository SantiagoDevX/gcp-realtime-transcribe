# 🎙️ GCP Realtime Transcribe

Aplicación web de transcripción de voz en tiempo real con soporte para **dos motores de reconocimiento**:

- 🌐 **Navegador** — usa la [Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API) nativa del navegador. No requiere credenciales ni servidor externo.
- ☁️ **Google Cloud** — transmite audio al servidor y usa [Google Cloud Speech-to-Text](https://cloud.google.com/speech-to-text) para mayor precisión y soporte de idiomas.

---

## ✨ Características

- Transcripción en tiempo real con resultados provisionales e intermedios
- Toggle de modo para cambiar entre motor del navegador y Google Cloud
- Badge de estado animado (Inactivo / Grabando / Procesando)
- Notificaciones toast en lugar de alertas nativas del navegador
- Temporizador de sesión de grabación
- Copiar y limpiar la transcripción con un clic
- Persistencia del último texto transcrito en `localStorage`
- Diseño glassmorphism dark mode, responsive (mobile-first)

---

## 🗂️ Estructura del proyecto

```
gcp-realtime-transcribe/
├── src/
│   ├── server.js              # Servidor Express + Socket.IO
│   ├── config.js              # Configuración de la app y Speech API
│   ├── socket/
│   │   └── handlers.js        # Manejadores de eventos Socket.IO (por socket)
│   └── public/
│       ├── index.html         # Interfaz de usuario
│       ├── css/
│       │   └── style.css      # Estilos (design tokens, glassmorphism, responsive)
│       ├── js/
│       │   └── main.js        # Lógica del cliente (gcpEngine + browserEngine)
│       └── assets/
│           ├── fonts/         # Fuente Technology (timer)
│           ├── img/           # Logo e ícono
│           └── svg/           # Íconos SVG
├── .env.template              # Plantilla de variables de entorno
├── Dockerfile
└── package.json
```

---

## ⚙️ Requisitos previos

- **Node.js 20 o superior**
- Una cuenta de Google Cloud con la API **Speech-to-Text** habilitada *(solo para el modo Google Cloud)*

---

## 🚀 Configuración e inicio

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

Copia el template y edita el archivo `.env`:

```bash
cp .env.template .env
```

```env
# Ruta al archivo JSON de credenciales de GCP (solo necesario para el modo Google Cloud)
GOOGLE_APPLICATION_CREDENTIALS="./src/config/credentials/tu-archivo.json"

# Puerto del servidor (por defecto 8080)
PORT=8080
```

> **Nota:** Si solo vas a usar el modo **Navegador**, puedes omitir las credenciales de GCP. La app iniciará igualmente.

### 3. Iniciar el servidor

**Desarrollo** (reinicio automático al guardar):
```bash
npm run dev
```

**Producción:**
```bash
npm start
```

Abre [http://localhost:8080](http://localhost:8080) en tu navegador.

---

## 🎛️ Uso

| Acción | Descripción |
|---|---|
| **Seleccionar modo** | Usa el toggle superior para elegir entre *Navegador* o *Google Cloud* |
| **Iniciar grabación** | Haz clic en el botón de micrófono y otorga permisos |
| **Detener grabación** | Haz clic nuevamente en el botón de micrófono |
| **Copiar texto** | Botón *Copiar* — copia todo el texto transcrito al portapapeles |
| **Limpiar** | Botón *Limpiar* — borra la transcripción actual y reinicia el timer |

---

## 🐳 Docker

```bash
docker build -t gcp-realtime-transcribe .
docker run -p 8080:8080 --env-file .env gcp-realtime-transcribe
```

---

## 🛠️ Stack tecnológico

| Capa | Tecnología |
|---|---|
| Runtime | Node.js 20+ (ESM) |
| Servidor | Express 4, Socket.IO 4 |
| Transcripción cloud | Google Cloud Speech-to-Text v1 |
| Transcripción local | Web Speech API (navegador) |
| Frontend | HTML5, CSS3 (custom properties), JavaScript vanilla |
| Fuente | Inter (Google Fonts) |
