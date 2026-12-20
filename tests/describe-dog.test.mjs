import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

async function loadModel(file) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  });
  return import("data:text/javascript," + encodeURIComponent(outputText));
}

const { describeDog } = await loadModel("../utils/describe-dog.ts");
const { DOG_BREED_OPTIONS } = await loadModel("../utils/dog-breeds.ts");

const parse = text => describeDog(text, DOG_BREED_OPTIONS);

test("English and Thai descriptions produce the same filter selections", () => {
  for (const text of ["Small, calm and good with cats", "ตัวเล็ก ใจเย็น อยู่กับแมวได้"]) {
    assert.deepEqual(parse(text), { answers: { 0: ["Small"], 3: ["Low"], 9: ["Cat-friendly"] }, age: [0, 7] });
  }
});

test("breed, age, activity and family filters combine", () => {
  assert.deepEqual(parse("medium energy French Bulldog puppy good with kids"), {
    answers: { 2: ["French Bulldog"], 3: ["Medium"], 10: ["Kid-friendly"] }, age: [0, 1],
  });
  assert.deepEqual(parse("โกลเด้นสูงวัย").age, [7, 7]);
});

test("unsupported and negated requests do not apply filters", () => {
  for (const text of ["", "purple", "not good with cats", "เข้ากับแมวไม่ได้"]) assert.equal(parse(text), null);
});
