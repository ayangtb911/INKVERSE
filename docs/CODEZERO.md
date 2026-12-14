# Code0 development activity report

Five activities were performed in VS Code, with the last three reviews completed on 14 December 2026. Code0 assisted with planning, implementation advice and reviews; ChatGPT also assisted. The developer ran local browser and API tests. Source inspection and archive test reruns by ChatGPT are identified separately; they are not represented as unaided developer work. Prompts below are summarized where only a summary is retained.

## 1. Architecture planning — performed in the prototype
- Prompt: review the existing Vite React structure for INKVERSE and suggest a maintainable architecture; do not modify files.
- Observed result: CodeZero suggested API services and separating the upload feature; recommended implementing upload before collision/game code. A workspace path had to be supplied. A requested whole-filesystem search was cancelled.
- Independent review: chose a simpler structure for the deadline, starting with the upload UI and separating the scanner and collision logic into modules. The final project also separates shared vision/navigation/validation from UI and API.
- Outcome: original React starter and upload feature were subsequently run in the browser. Final structure is a ChatGPT-assisted refinement, not solely CodeZero output.
- Evidence: original Code0 chat, if retained; no screenshot attached to this report.

## 2. Image upload component — performed in the prototype
- Prompt: suggest `src/App.jsx` code for uploading and previewing images, validating file type, without changing files or installing packages.
- Observed result: CodeZero supplied React code with drag-and-drop, MIME validation, 10 MB limit, preview via `URL.createObjectURL`, and a disabled processing button until a file was selected.
- Independent review: the supplied snippet only revoked the preview URL on explicit removal and did not reset the file input. ChatGPT-assisted corrections added cleanup and same-file reselection; the user pasted the corrected code and confirmed uploading/previewing a maze.
- Outcome: working upload and preview in prototype. Final implementation uses a bounded 384-pixel canvas and a 15 MB file limit, with temporary object URL revoked after decoding. The developer subsequently confirmed drawing upload and generation in the final running application.
- Evidence: original Code0 chat, if retained; no screenshot attached to this report.

## 3. Computer vision review

- Request: review `shared/vision.js` and `tests/engine.test.js`; explain recognition, thresholding, noise removal and map generation; identify edge cases without modifying files. Access was narrowed to the project after broad search commands were declined.
- Code0 contribution: identified transparency-related marker reliability, over-aggressive margin noise filtering, border clamping in morphology and possible buffer reuse.
- Verification: the developer generated a real 379×384 maze in the running application and inspected the resulting map. The developer's automated suite passed 32 tests. ChatGPT reviewed the archived source and reported transparency and margin-filtering edge cases; morphology artifacts were not independently reproduced and performance was not benchmarked.
- Outcome: retained the working scanner, adjustable cleanup and manual correction; recorded recognition limitations rather than making speculative changes.
- Evidence: Code0 summary retained in conversation; [world editor screenshot](screenshots/world-editor.png) shows the generated maze, not the AI review itself.

## 4. AI navigation and game physics review

- Request: review navigation, game engine and relevant tests; explain A*, collisions, movement and autopilot, and identify limitations without changing files.
- Code0 contribution: identified octile/admissible heuristic, diagonal prevention, clearance-aware navigation and small movement steps; noted the linear `nearestFree` search and potential clearance and waypoint precision edge cases. Code0 reported 21 engine tests passing.
- Verification: ChatGPT inspected the archived navigation source, including the octile heuristic and neighbor guard, and reran the merged archive's 32 tests. The developer had already run all 32 tests locally and confirmed a saved world could be reopened and played. No dedicated reproduction of waypoint precision problems or large-scale performance benchmark was recorded.
- Outcome: retain the functional game engine and record optimization opportunities. No changes made during the review.
- Evidence: Code0 response summary retained in conversation.

## 5. Backend and database security review

- Request: read only `server/src/index.js`, `shared/validation.js` and `tests/api-smoke.mjs`; review API endpoints, MongoDB, validation, errors and security; minimize tool calls and avoid credentials.
- Code0 contribution: read three files; identified strict payload validation and whitelisting, bounded library queries, offline fallback, JSON errors, unauthenticated public writes, missing rate limiting, limited database schema constraints, no initial retry or graceful shutdown, and missing API edge-case tests.
- Verification: developer ran the actual API smoke script both offline and connected. Connected run passed MongoDB create/read/list, health, routing, invalid input and unknown endpoint. Developer saved a real maze from the website, saw it in MongoDB library and confirmed reopening and play. ChatGPT inspected archived server/validation code and reran the 32-test suite. The source confirms unreachable routes return HTTP 200 with `reachable: false`, not a route-related 404. Code0's test-gap comments refer to the three reviewed files, not necessarily the entire suite.
- Outcome: retain the local assessment demo; document the append-only public library, absence of authentication and rate limiting, schema and operational limitations. Avoid broad public deployment without hardening. No changes made during the review.
- Evidence: Code0 detailed review retained in conversation; [cloud library screenshot](screenshots/cloud-library.png) and actual smoke test results in [TESTING.md](TESTING.md).

## Evidence and attribution

The application screenshots show actual runtime outcomes, not fabricated Code0 session screenshots. Original AI chat histories should be retained for verification; any additional screenshots must exclude credentials, account tokens and unrelated information. The developer should personally review the implementation and be able to explain the algorithms, data model and API decisions. Code0 is not required at runtime.
