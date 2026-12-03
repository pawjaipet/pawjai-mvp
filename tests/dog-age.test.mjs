import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import test from "node:test";
import ts from "typescript";

export function loadDogAge() {
  const source = readFileSync(new URL("../utils/dog-age.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const module = { exports: {} };
  new Script(outputText).runInNewContext({ module, exports: module.exports, Intl, Date });
  return module.exports;
}
const { dogAgeMonths, parseBirthMonth, birthMonthFromLegacy, currentMonth } = loadDogAge();
test("age advances without updating the database", () => {
  assert.equal(dogAgeMonths({ birth_month: "2025-11-01", age_months: 1 }, new Date("2026-11-24")), 12);
  assert.equal(dogAgeMonths({ birth_month: "2025-11-01" }, new Date("2026-12-01")), 13);
});
test("legacy age is anchored to upload, not last edit", () => {
  assert.equal(birthMonthFromLegacy(15, "2026-07-21T00:00:00Z"), "2025-04-01");
  assert.equal(dogAgeMonths({ age_months: 15, created_at: "2026-07-21T00:00:00Z" }, new Date("2026-11-24")), 19);
});
test("month boundaries use Thailand time and handle year rollover", () => {
  assert.equal(currentMonth(new Date("2026-12-31T17:00:00Z")), "2027-01");
  assert.equal(dogAgeMonths({ birth_month: "2026-12-01" }, new Date("2026-12-31T17:00:00Z")), 1);
  assert.equal(dogAgeMonths({ birth_month: "2024-02-01" }, new Date("2024-03-01")), 1);
});
test("unknown and invalid values are not invented", () => {
  assert.equal(dogAgeMonths({ birth_month: null, age_months: 24, created_at: "2026-07-21" }), null);
  assert.equal(dogAgeMonths({ age_months: null, created_at: "2026-07-21" }), null);
  assert.equal(parseBirthMonth(""), null);
  assert.throws(() => parseBirthMonth("2026-13"));
  assert.throws(() => parseBirthMonth("2569-11", new Date("2026-11-24")));
  assert.throws(() => parseBirthMonth("2026-12", new Date("2026-11-24")));
  assert.equal(parseBirthMonth("2026-11", new Date("2026-11-24")), "2026-11-01");
});
