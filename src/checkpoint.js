import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";

// Crash-safe checkpoint: every finished task id is persisted before the
// next task starts, so a pull-the-plug restart never redoes finished
// work. Writes are atomic (temp file + rename), so a kill mid-write
// leaves either the old or the new state, never a torn file. A corrupt
// checkpoint is preserved beside the original instead of silently
// discarding the night's record.
export class Checkpoint {
  constructor(path) {
    this.path = path;
    this.state = { done: {}, startedAt: null, runs: 0 };
    if (existsSync(path)) {
      try {
        const parsed = JSON.parse(readFileSync(path, "utf8"));
        if (parsed && typeof parsed.done === "object") this.state = parsed;
      } catch {
        renameSync(path, `${path}.corrupt-${Date.now()}`);
      }
    }
  }
  begin(now = new Date()) {
    this.state.runs += 1;
    this.state.startedAt ??= now.toISOString();
    this.save();
    return this.state.runs;
  }
  isDone(id) {
    return id in this.state.done;
  }
  complete(id, result, now = new Date()) {
    this.state.done[id] = { at: now.toISOString(), result };
    this.save();
  }
  save() {
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.state, null, 2) + "\n");
    renameSync(tmp, this.path);
  }
}
