import { Checkpoint } from "./checkpoint.js";
import { morningReport } from "./reporter.js";

const checkpoint = new Checkpoint(new URL("../runs/checkpoint.json", import.meta.url).pathname);
if (process.argv[2] === "report") {
  process.stdout.write(morningReport(checkpoint.state));
} else {
  const run = checkpoint.begin();
  console.log(`sonar-night-crew run ${run} started ${checkpoint.state.startedAt}`);
  console.log("Configure Omega + Tirion with a Gemini key, then run a pass. See README.");
}
