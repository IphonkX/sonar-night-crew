# Sonar Night Crew

An unattended tech-debt night crew built for the WeMakeDevs Night
Shift hackathon (17 to 24 December 2026). While the team sleeps,
Omega agents scout SonarQube Cloud issues, hand fixes to Tirion, and
merge nothing until tests and the SonarQube quality gate are both
green. The morning report says exactly what changed and what rolled
back, and a crash or pull-the-plug restart resumes from the
checkpoint without redoing finished work.

## How the tools work together

- Omega runs the crew: scout, fixer, gatekeeper, reporter
  (`omega/night-crew.json`). Model calls stay sparse, a few per hour
  for ranking and summary, so a free Gemini tier survives the night.
- Tirion is the coding agent that makes each fix
  (`tirion/fix-prompt.md`), one SonarQube issue at a time, with a
  proving test.
- SonarQube Cloud is the trust boundary. The gatekeeper accepts a
  fix only when the test suite passes and the quality gate on main
  is green, otherwise it rolls back and logs why.
- The deterministic core in `src/` (ranking, safe-fix catalogue,
  gatekeeper decision, checkpoint, morning report) runs with zero
  dependencies and is covered by `node --test`.

## Run

```sh
npm run preflight # readiness check, credential presence only, never values
npm test          # 11 tests, zero dependencies
npm run coverage  # lcov for SonarQube Cloud
npm run demo      # labelled sample pass, separate checkpoint and log
npm run crew      # one real pass, dry-run (add -- --apply to write fixes)
npm run loop      # unattended 6-hour loop, pass every 30 minutes plus a final pass at the 6-hour mark
npm run report    # morning report from the checkpoint
```

Each real pass fetches open issues and the quality gate from the
SonarQube Cloud public API (no token stored), runs the test suite,
applies only the safe-fix catalogue, hands everything else to Tirion
as a rendered prompt, and appends timestamped events to
`runs/events.jsonl`. The checkpoint write is atomic, so killing the
loop mid-pass and restarting resumes without redoing finished tasks,
which `npm run demo` shows twice in a row: the second run skips both
sample tasks. The morning report summarises accepted, rolled-back,
and Tirion-handed work, the unattended span, and what still needs a
human, so nobody has to read the raw log at breakfast.

Configure the model with `omega login google --api-key` and Tirion
with its Google provider. No key is stored in this repository.

## AI tools disclosure

Built during the hackathon window with Tirion, Omega, Gemini
(free tier), and the Muse assistant. Planning was done before the
window opened, code, agents, and the SonarQube project inside it,
per the event rules.
