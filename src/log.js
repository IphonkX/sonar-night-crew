import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

// Append-only JSONL event log. Every unattended pass writes timestamped
// events here, so the submitted run log is evidence, not a summary
// written afterwards. Events are flushed synchronously: a pull-the-plug
// kill loses at most the event being written, never earlier ones.
export class EventLog {
  constructor(path) {
    this.path = path;
    mkdirSync(dirname(path), { recursive: true });
  }
  event(type, detail = {}, now = new Date()) {
    const entry = { at: now.toISOString(), type, ...detail };
    appendFileSync(this.path, JSON.stringify(entry) + "\n");
    return entry;
  }
}
