// Fixer applies only the safe-fix catalogue. Anything outside it is
// handed to Tirion as a prompt (see tirion/fix-prompt.md) and is never
// auto-merged without the gatekeeper.
export function fixTrailingWhitespace(source) {
  return source.replace(/[ \t]+$/gm, "");
}
export function ensureFinalNewline(source) {
  return source.endsWith("\n") ? source : source + "\n";
}
export function removeEmptyStatements(source) {
  return source.replace(/^([ \t]*);[ \t]*$/gm, "");
}
const FIXES = {
  "empty-statement": removeEmptyStatements,
  "trailing-whitespace": fixTrailingWhitespace,
  "final-newline": ensureFinalNewline,
};
export function applySafeFix(kind, source) {
  const fix = FIXES[kind];
  if (!fix) throw new Error(`no safe fix for ${kind}`);
  const next = fix(source);
  return { changed: next !== source, source: next };
}
