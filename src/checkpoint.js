import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname } from "node:path";

// Crash-safe checkpoint: every finished task id is persisted before the
// next task starts, so a pull-the-plug restart never redoes finished work.
export class Checkpoint {
  constructor(path) {
    this.path = path;
    this.state = { done: {}, startedAt: null, runs: 0 };
    if (existsSync(path)) {
      this.state = JSON.parse(readFileSync(path, "utf8"));
    }
  }
  begin(now = new Date()) {
    this.state.runs += 1;
    this.state.startedAt ??= now.toISOString();
    this.save();
    return this.state.runs;
  }
  isDone(id) { return id in this.state.done; }
  complete(id, result, now = new Date()) {
    this.state.done[id] = { at: now.toISOString(), result };
    this.save();
  }
  save() {
    mkdirSync(dirname(this.path), { recursive: true });
    writeFileSync(this.path, JSON.stringify(this.state, null, 2) + "\n");
  }
}
