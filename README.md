# INKVERSE

**Paper becomes a world.** A MERN computer-vision playground that converts a photograph of a drawing into a playable 2D environment. It uses actual image analysis, collision physics and classical AI search rather than prewritten maps or simulated scan results. It makes level creation accessible to students, educators and hobbyists without requiring a dedicated level-design tool.

![Actual output from the bundled sample and A* engine (not a UI screenshot)](docs/sample-engine-output.png)

## What it does

- Upload a drawing or capture one with a supported mobile camera/file picker. Original photos are decoded and processed locally in the browser; only generated map data is sent to the server when saving or verifying a route.
- Adaptive brightness thresholding, connected-component filtering, morphological gap repair, automatic cropping and adjustable sensitivity. A second silhouette mode handles dark objects against a light background.
- Recognize green start markers, red finish markers and yellow checkpoints; select fallback endpoints automatically when markers are absent. Inspect grayscale, raw ink, cleaned mask and final collision map.
- Edit walls, erase artifacts, set endpoints, add checkpoints and undo edits. Preview the A* path and see the number of explored nodes.
- Dedicated gameplay view with a touch joystick, WASD/arrows, smooth diagonal movement, wall collisions, autopilot, route overlay, timer, distance, checkpoints and earned achievements, replay, local autosave and optional synthesized sound effects.
- Save worlds in MongoDB, load saved worlds, or use local storage and JSON import/export. Verify an A* route independently on the Express API.

## Technology and architecture

| Layer | Responsibility |
|---|---|
| React + Vite | Responsive capture, scan controls, editor, game and library |
| Canvas API | Image decoding, raster map visualization and game rendering |
| Shared JavaScript | Adaptive vision, connected components, A* with an octile heuristic, collision clearance, validation |
| Node.js + Express | REST API, independent route analysis and input validation |
| MongoDB + Mongoose | Generated map and endpoint persistence |

```mermaid
flowchart LR
  A[Photo / camera] --> B[Canvas decode]
  B --> C[Vision engine]
  C --> D[Collision map / editor]
  D --> E[Game / A* autopilot]
  D --> F[Express REST API]
  F --> G[(MongoDB)]
  F --> H[Shared A* / validation]
  G --> D
```

`client/src/App.jsx` is the studio workflow; `Game.jsx` is the dedicated game; `MapCanvas.jsx` renders intermediate and edited maps. `shared/vision.js`, `shared/navigation.js`, and `shared/validation.js` contain pure reusable algorithms. The server uses the same validation and route functions. `tests/` contains unit and API smoke tests.

## Setup (Windows / PowerShell)

Requirements: Node.js 22.12+ (Node 24 is fine), npm, Git, and optionally MongoDB Atlas or local MongoDB. VS Code and CodeZero are used during development.

1. Clone or download this repository, preserving `client`, `server`, `shared`, `tests` and `docs`. Open the project root in VS Code.
2. Open a terminal at the project root (the directory with the root `package.json`). Run:

```powershell
npm.cmd install
npm.cmd test
```

3. Start the frontend and backend together:

```powershell
npm.cmd run dev
```

Open `http://localhost:5173` (or the Local address printed by Vite). The API listens at `http://localhost:5000`. Without MongoDB configured, scanning, play, local storage, JSON and route verification still work; the cloud library will say offline.

4. For MongoDB persistence, stop the running process with Ctrl+C. Copy the example environment file:

```powershell
Copy-Item server/.env.example server/.env
```

Open `server/.env`. For local MongoDB, start your local MongoDB service and keep the example URI. For Atlas, use a database user and a connection string from your own cluster, with your current network IP allowed in the Atlas network settings. Put the URI in `MONGODB_URI`. For Atlas, select your database in the URI and use `authSource=admin` when needed for the Atlas database user, for example `mongodb+srv://USERNAME:URL_ENCODED_PASSWORD@YOUR_CLUSTER.mongodb.net/inkverse?retryWrites=true&w=majority&authSource=admin`. Replace placeholders with your own values. Keep the `.env` private. Do not send it to AI tools or commit it. Never enable unrestricted network access merely to get the demo running. Restart `npm.cmd run dev` and check `http://localhost:5000/api/health` for `"database":"connected"`.

5. Test the actual API in a second terminal:

```powershell
node tests/api-smoke.mjs
```

With MongoDB connected, this creates one clearly named test record and verifies it can be retrieved and listed. Otherwise it verifies the offline response. The public demo library is intentionally append-only; remove your test record through your own MongoDB database administration interface if desired.

## Phone demonstration

- Use a trusted Wi-Fi network; connect both devices to it. Keep the development server running on the laptop.
- Use the Network URL printed by Vite on your phone. Do not expose the development server to the public internet or change firewall settings indiscriminately. A phone's camera file picker is browser-dependent; upload a photo from the gallery if the Camera button does not open it.
- Choose **Try a sample map**, then **Generate world**. Inspect recognition outputs. Draw your own map using thick dark ink on white paper and colored markers. Scan in good light from directly above.
- Tap **Play world**. Drag the joystick or press WASD on a laptop. Tap **Autopilot** to see A* compute and follow a route; manual control cancels autopilot. Collect gold checkpoints, reach the coral finish and view achievements.
- Return to Editor, correct the map, verify the server route and save the world to MongoDB. Open Library, reload it and play again.
- The screenshots below are from the running local application; the engine image at the top is a separate computed visualization.

## Screenshots

**Capture and recognition studio**

![Running INKVERSE studio with MongoDB online](docs/screenshots/studio.png)

**Generated collision map and save controls**

![Scanned maze and world editor](docs/screenshots/world-editor.png)

**MongoDB world library**

![Cloud save confirmation and saved worlds](docs/screenshots/cloud-library.png)

## REST API

| Method | Endpoint | Behavior |
|---|---|---|
| GET | `/api/health` | Server and database health |
| POST | `/api/route` | Validate world, compute route, return reachability, nodes and distance |
| GET | `/api/worlds` | List up to 50 recent MongoDB worlds |
| POST | `/api/worlds` | Validate and store a new world |
| GET | `/api/worlds/:id` | Retrieve a saved world |

World payload: `{ name, width, height, map: [0,1,...], start:{x,y}, goal:{x,y}, coins:[{x,y}] }`. Map dimensions are capped at 384 Ã— 384. Bad payloads return HTTP 400, missing IDs return 404, oversized payloads return 413, unavailable MongoDB returns 503. No secrets are required by the client.

## Testing

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

See [testing and verification](docs/TESTING.md). The developer's Windows run reported **32/32 automated tests passed**. The live API smoke test passed health, routing, invalid input, unknown endpoint, and MongoDB create/read/list. The developer also saved a generated maze in the browser, opened it from the cloud library, and confirmed play. ESLint passed with zero errors or warnings. The production build completed successfully in 690 ms.

## AI development experience (Code0)

Code0 was used in VS Code during five development activities. ChatGPT also assisted with implementation, review and troubleshooting. Code0 is not a runtime dependency. The table summarizes contributions and observed verification, rather than attributing all implementation to Code0.

| Activity | Contribution | Verification and outcome |
|---|---|---|
| Architecture planning | Suggested separation of responsibilities and implementation order | Developer ran the prototype; final project separates UI, API and shared algorithms |
| Image upload | Suggested drag-and-drop, validation and preview | Reviewed URL cleanup and same-file reselection; developer confirmed upload/preview |
| Computer vision | Reviewed thresholding, markers, noise cleanup and morphology | Generated a real maze in the UI; engine tests passed; retained adjustable controls and documented edge cases |
| Navigation and physics | Reviewed A*, clearance, collision and autopilot | Code inspection and engine tests support diagonal guard and clearance; developer confirmed playable worlds; optimization concerns retained as limitations |
| Backend and security | Reviewed API, validation, MongoDB and operational risks | Actual API smoke test and browser save/load passed; documented unauthenticated public writes and other deployment limitations |

See [the detailed Code0 activity report](docs/CODEZERO.md) for prompts, findings, verification attribution and decisions.

## Submission checklist

See [submission and GitHub guide](docs/SUBMISSION.md) for the real tests, evidence, and repository steps to complete before submitting.

## Production-style local build

```powershell
npm.cmd run build
npm.cmd start
```

Express serves the built React site and same-origin API at `http://localhost:5000`. For internet deployment use a trusted Node hosting service, configure the MongoDB URI as an environment secret, use HTTPS and restrict access appropriately. No hosting or public URL is provided by this archive.

## Limitations and responsible use

- This is classical computer vision, not Gemini/ChatGPT-level semantic scene understanding or depth reconstruction. It does not recognize arbitrary furniture, infer 3D height or process live video. Use a controlled tabletop drawing or high-contrast silhouette. Images are resampled to at most 384 px per side. Thin ink, shadows, perspective, page edges and similar marker colors can cause errors; sliders and editor provide correction. Closing gaps can also remove intentional small openings.
- A* works on the binary map and conservatively expands walls by a three-pixel player radius. An explicitly selected finish may be unreachable, in which case the app reports no route. Automatic endpoints use reachable floor. Autopilot seeks the finish, not necessarily every checkpoint.
- Local saves are browser/device-specific. Achievements describe a current game run, not a server-verified leaderboard. Public demo library has no authentication or user ownership; do not store private maps, sensitive names or real personal information. Add auth, authorization, rate limiting and moderation before a broad public deployment. No third-party AI service is required at runtime. The library is append-only, lists the latest 50 records, and repeated cloud saves can produce duplicates. Initial MongoDB connection failure requires a restart. Do not expose the write or compute endpoints broadly without rate limiting, appropriate access controls and operational safeguards.

