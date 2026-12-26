# MeetSpace

A browser-based video meeting app — create a meeting, share a link, and talk with video, audio, chat and screen sharing. Built as the internship project described in the MeetSpace PRD, System Design and DevOps Guide.

**Stack:** React 18 + Vite + Tailwind CSS + Zustand + React Router · Node.js + Express 5 + MongoDB 8 + Mongoose · Socket.IO · native WebRTC (mesh) · JWT in an httpOnly cookie + bcrypt · Zod validation · Vitest + Supertest.

<img width="1920" height="1080" alt="Screenshot (724)" src="https://github.com/user-attachments/assets/170b71dd-cd2f-4612-893d-f3eb13cecfbb" />
<img width="1920" height="1080" alt="Screenshot (717)" src="https://github.com/user-attachments/assets/28c822f6-963e-400b-aafa-21e732aae08c" />
<img width="1920" height="1080" alt="Screenshot (715)" src="https://github.com/user-attachments/assets/fadbe220-e321-4aee-809d-0d99c4c977a4" />
<img width="1920" height="1080" alt="Screenshot (713)" src="https://github.com/user-attachments/assets/6fb98118-c5e1-4470-bfd4-d50e2e5a658a" />

https://drive.google.com/file/d/1LypxcKxrMgbDNOZJJPtlfixkrGSmBbHb/view?usp=sharing

---

## What's in the box

| Feature | Where |
|---|---|
| Register, login, logout (hashed passwords, session survives refresh) | `client/src/pages/Login.jsx`, `Register.jsx`, `server/src/controllers/authController.js` |
| Create an instant meeting or schedule one | `client/src/pages/Dashboard.jsx`, `server/src/controllers/meetingController.js` |
| Pre-join screen: camera preview, device pickers, mic/camera toggles | `client/src/pages/PreJoin.jsx` |
| Video and audio call (WebRTC mesh) | `client/src/lib/mesh.js`, `client/src/pages/MeetingRoom.jsx` |
| Mute, camera off, leave — others see it within a second | `client/src/components/ControlBar.jsx`, socket `media:state` |
| Screen share | `ControlBar.jsx` → `Mesh.replaceVideoTrack` |
| In-meeting chat, saved to MongoDB | `client/src/components/ChatPanel.jsx`, `server/src/sockets/index.js` |
| Waiting room: host admits, denies, removes, ends for all | `client/src/components/PeoplePanel.jsx`, `server/src/sockets/lobbyStore.js` |
| Scheduled meetings and history | `Dashboard.jsx` (Upcoming / Past), `GET /api/meetings` |
| Raise hand and reactions | `ControlBar.jsx`, socket `hand:raise` / `reaction:send` |
| Meeting ended screen with chat history | `client/src/pages/MeetingEnded.jsx` |
| Dark / light theme, remembered | `client/src/store/themeStore.js` |

---

## Folder structure

```
meetspace/
  client/                     React app (Vite)
    src/
      components/             AppHeader, ControlBar, ChatPanel, PeoplePanel, VideoTile, ThemeToggle, …
      pages/                  Landing, Login, Register, Dashboard, PreJoin, MeetingRoom, MeetingEnded, NotFound
      store/                  authStore, themeStore (Zustand)
      lib/                    api.js (fetch wrapper), mesh.js (WebRTC mesh)
      styles/                 index.css (Tailwind + component classes)
    Dockerfile, nginx.conf, vite.config.js, tailwind.config.js
  server/
    src/
      config/env.js           environment variables
      models/                 User, Meeting, Participant, Message
      controllers/            authController, meetingController
      routes/                 authRoutes, meetingRoutes
      middleware/auth.js      JWT sign/verify, cookie helpers
      sockets/                index.js (presence, chat, lobby, host controls, signaling), lobbyStore.js
      utils/                  code.js (meeting codes), validators.js (Zod schemas)
      app.js                  Express app (imported by tests)
      index.js                starts the server
    tests/                    api.test.js, sockets.test.js
    Dockerfile, vitest.config.js
  .github/workflows/ci-cd.yml
  docker-compose.yml          local development stack
  docker-compose.prod.yml     production stack
  Caddyfile, livekit.yaml
  .env.example
```

---

## Run it locally in VS Code

### 1. Prerequisites

- **Node.js 20 or newer** (the brief targets Node 24 LTS; 20+ works)
- **MongoDB** — either a local install, or a free MongoDB Atlas cluster
- **VS Code** with the built-in terminal

Check your versions:

```bash
node -v
npm -v
```

### 2. Start MongoDB

**Option A — local install.** Start the service:

- Windows: MongoDB runs as a service after install. Check with `mongosh --eval "db.runCommand({ping:1})"`
- macOS (Homebrew): `brew services start mongodb-community`
- Linux: `sudo systemctl start mongod`

Your connection string is `mongodb://127.0.0.1:27017/meetspace`.

**Option B — MongoDB Atlas.** Create a free cluster, add a database user, allow your IP under *Network Access*, then copy the connection string and add the database name:

```
mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/meetspace?retryWrites=true&w=majority
```

### 3. Open the project

Unzip the folder, then in VS Code: **File → Open Folder → `meetspace`**.

### 4. Configure the backend

```bash
cd server
npm install
```

Copy `server/.env.example` to `server/.env` and fill it in:

```env
MONGO_URI=mongodb://127.0.0.1:27017/meetspace
JWT_SECRET=replace-with-a-long-random-string
PORT=5000
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
```

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Start the API:

```bash
npm run dev
```

You should see `MeetSpace API listening` and `MongoDB connected`. Check it in a browser: <http://localhost:5000/api/health> → `{"status":"ok","db":"connected"}`.

### 5. Configure and start the frontend

Open a **second terminal** in VS Code:

```bash
cd client
npm install
npm start
```

> The script is `npm run dev`; `npm start` is an alias for it.

Open <http://localhost:5173>. Vite proxies `/api` and `/socket.io` to port 5000, so no extra config is needed. `client/.env.example` can stay empty for local development.

### 6. Try it with two people

1. Register an account in a normal browser window.
2. Create a meeting — you land on the pre-join screen. Allow camera and mic, then click **Join now**.
3. Copy the meeting link (or the code) and open it in an **incognito window**.
4. Enter a name as a guest and join. Both windows should now show two video tiles.
5. Open the chat, send a message, mute your mic, share your screen, raise your hand.
6. As the host, open **People** to remove the guest or **End for all**.

To test the waiting room, tick **Waiting room for guests** when creating the meeting — the guest waits until you click **Admit**.

> Browsers only allow camera and microphone access on `https://` or `localhost`. If you open the app from another device on your network by IP address, the camera will be blocked.

---

## Scripts

**server/**

| Command | What it does |
|---|---|
| `npm run dev` | Start with nodemon (reloads on change) |
| `npm start` | Start once |
| `npm test` | Run the Vitest suite (33 tests: API + Socket.IO) |
| `npm run lint` | ESLint |

**client/**

| Command | What it does |
|---|---|
| `npm run dev` / `npm start` | Vite dev server on port 5173 |
| `npm run build` | Production build into `client/dist` |
| `npm run preview` | Serve the production build |
| `npm run lint` | ESLint |

The server tests use `mongodb-memory-server`, which downloads a MongoDB binary the first time they run — no local database is needed for `npm test`.

---

## API reference

| Method and path | Purpose | Auth |
|---|---|---|
| `POST /api/auth/register` | Create an account | Public |
| `POST /api/auth/login` | Log in, sets the httpOnly cookie | Public |
| `POST /api/auth/logout` | Clear the cookie | Public |
| `GET /api/auth/me` | Current user | User |
| `POST /api/meetings` | Create or schedule a meeting | User |
| `GET /api/meetings` | My upcoming and past meetings | User |
| `GET /api/meetings/:code` | Meeting details (limited public fields) | Public |
| `POST /api/meetings/:code/token` | Get a media token | User, or an admitted guest |
| `POST /api/meetings/:code/lobby-token` | Get a lobby-only token (waiting room) | Guest |
| `PATCH /api/meetings/:code/end` | End the meeting | Host |
| `GET /api/meetings/:code/messages` | Chat history | Participant |
| `GET /api/health` | Health check (also checks MongoDB) | Public |

## Socket events

| Event | Direction | Meaning |
|---|---|---|
| `room:join` | Client → server | Enter a room; the ack returns the existing peers |
| `room:peers`, `room:peer-joined`, `room:peer-left` | Server → client | Presence |
| `chat:send`, `chat:new` | Both | Chat messages |
| `media:state`, `room:media` | Both | Mute / camera state |
| `hand:raise`, `room:hand` | Both | Raise hand |
| `reaction:send`, `reaction:new` | Both | Emoji reactions |
| `lobby:request`, `lobby:admit`, `lobby:deny`, `lobby:list` | Both | Waiting room |
| `host:remove`, `meeting:end`, `meeting:ended` | Both | Host controls |
| `signal` | Both | WebRTC SDP and ICE candidates (mesh) |

The server checks identity, room membership and host role on every event. The role always comes from the verified JWT — never from anything the client sends.

---

## Data model

| Collection | Fields | Index |
|---|---|---|
| `users` | name, email, passwordHash, createdAt | email (unique) |
| `meetings` | code, title, hostId, status, scheduledAt, waitingRoom, endedAt | code (unique), hostId |
| `participants` | meetingId, userId, guestName, role, joinedAt, leftAt | meetingId |
| `messages` | meetingId, senderId, senderName, text, createdAt | meetingId + createdAt |

---

## Docker

With Docker Desktop running:

```bash
cp .env.example .env      # set JWT_SECRET
docker compose up --build
```

Open <http://localhost:8080>. Useful commands: `docker compose ps`, `docker compose logs -f server`, `docker compose down`.

The compose file also starts Redis and a LiveKit dev server, ready for the SFU phase described in the brief.

---

## Deployment (from the brief)

1. Create an Ubuntu VPS, a non-root deploy user with SSH key login, and install Docker.
2. Point `meet.example.com` and `livekit.example.com` at the server.
3. Open TCP 22, 80, 443, 7881 and UDP 7882.
4. Copy `docker-compose.prod.yml`, `Caddyfile`, `livekit.yaml` and a `.env` to `/opt/meetspace`.
5. Replace `OWNER` in `docker-compose.prod.yml` with your lowercase GitHub owner name.
6. Add `VPS_HOST`, `VPS_USER` and `VPS_SSH_KEY` as repository secrets. Pushing to `main` runs the tests, publishes both images to GHCR and deploys.

Roll back by running the same compose commands with `TAG` set to an earlier commit SHA.

---

## Known limitations

- **Media path is the WebRTC mesh.** The brief says to build the mesh first and move to LiveKit for the product phase. The mesh is fully implemented and tested; the LiveKit service, config and compose entries are included, but the token endpoint still returns `mode: "mesh"` and the client does not yet use `livekit-client`. A mesh is comfortable for about 4 participants.
- **No recording.** Recording (F11) is a *Could* priority in the brief and is not implemented.
- **Waiting-room state is in memory.** Pending and admitted guests live in the server process, so a restart clears them and multiple API instances would need Redis.
- **No TURN server.** Calls work on the same network and on most home networks; strict office firewalls may block the media. Add a TURN server to `ICE_SERVERS` in `server/src/controllers/meetingController.js` if needed.
- **Tested on Linux with Node 20 and Chromium.** Not tested on Safari, iOS, or a physical phone.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Missing required environment variables` | Copy `server/.env.example` to `server/.env` and fill in `MONGO_URI` and `JWT_SECRET` |
| `ECONNREFUSED 127.0.0.1:27017` | MongoDB is not running — start the service, or use an Atlas URI |
| `MongooseServerSelectionError` with Atlas | Add your current IP under Atlas → Network Access, and check the password in the URI |
| Login works but refresh logs you out | `CLIENT_ORIGIN` must match the URL you open the app on (default `http://localhost:5173`) |
| Camera preview is black | Allow camera permission in the browser; check no other app is using the camera |
| Two tabs don't see each other | Both must be on the same meeting code, and both must have clicked **Join now** |
| `npm test` fails downloading MongoDB | The first run downloads a binary; check your internet connection or run it again |
| Port 5000 already in use | Change `PORT` in `server/.env` and the proxy target in `client/vite.config.js` |
