# Testing and verification

## Recorded results

- Developer's Windows `npm.cmd test`: 32 passed, 0 failed (21 engine tests, 5 local storage tests, 6 sound tests). Sound tests mock Web Audio; actual playback requires a device check.
- ChatGPT reran the 32 tests on the original archive with Replay, Edit Mode and SFX updates applied: 32 passed, 0 failed. This is an archive check, not a new run on the developer's laptop.
- Developer's live API smoke test initially verified offline response, then passed the connected MongoDB round trip after configuration was fixed. Atlas authentication was resolved by explicitly setting `authSource=admin` and using the database credentials.

```text
PASS: MongoDB create, read, list; test record: [record ID omitted]
PASS: health, route, invalid input, unknown endpoint
```

Record ID omitted from this public report. The test creates a clearly named record and does not remove it.

| Workflow | Recorded status |
|---|---|
| Desktop UI and maze generation | Observed running UI and generated 379Ã—384 maze |
| Mobile UI | Developer reported working on phone |
| Cloud library list | Observed API smoke-test record in browser |
| Cloud save | Observed success banner and maze entry |
| Cloud reopen and play | Developer confirmed working |
| Offline API behavior | Smoke test passed when database was offline |
| Local library | Entries observed in screenshot; dedup/storage unit tests passed |
| Replay, editing and SFX updates | Developer reported updates working; individual device regression details not recorded |
| Lint and production build | Passed: ESLint with zero errors or warnings; production build completed in 690 ms |
| Full manual boundary and device regression | Not exhaustively recorded |

## Reproduce

From project root, with dependencies installed:

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
```

With the backend running (`npm.cmd run dev` or `npm.cmd run start`), run `node tests/api-smoke.mjs` in another terminal. For cloud round trip, configure your own MongoDB and check `/api/health` reports `connected` first.

## Additional checks recommended

Verify invalid/corrupt images, unreachable routes through the API, malformed and oversized JSON, invalid/missing IDs, phone joystick release and rotation, SFX on physical devices, replay and JSON import/export. Review security headers, schema enforcement, rate limiting and cleanup before public deployment. See README for limitations.

