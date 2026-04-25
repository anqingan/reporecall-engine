import { resolve } from "node:path";
import { RuntimeRegistry } from "./runtime.ts";
import { Database } from "./state/db.ts";
import { registerRepoFunctions } from "./functions/repo.ts";
import { registerMemoryFunctions } from "./functions/memory.ts";
import { registerReplayFunctions } from "./functions/replay.ts";
import { startServer } from "./daemon/server.ts";

const port = Number(process.env.REPORECALL_PORT || 4310);
const dbPath = resolve(process.env.REPORECALL_DB_PATH || "./data/reporecall.db");

const db = new Database(dbPath);
const runtime = new RuntimeRegistry();

registerRepoFunctions(runtime, db);
registerMemoryFunctions(runtime, db);
registerReplayFunctions(runtime, db);

startServer(runtime, port);
