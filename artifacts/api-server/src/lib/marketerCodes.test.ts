import assert from "node:assert/strict";
import { test } from "node:test";
import { getNextMarketerCode, isUniqueConstraintViolation } from "./marketerCodes";

test("allocates after the highest existing code, not the row count", () => {
  assert.equal(
    getNextMarketerCode([
      "MKT-00001",
      "MKT-00002",
      "MKT-00003",
      "MKT-00004",
      "MKT-00005",
      "MKT-00006",
      "MKT-00008",
    ]),
    "MKT-00009",
  );
});

test("ignores non-sequential legacy codes and preserves the five-digit format", () => {
  assert.equal(getNextMarketerCode(["legacy", "MKT-00042"]), "MKT-00043");
  assert.equal(getNextMarketerCode([]), "MKT-00001");
  assert.equal(getNextMarketerCode(["MKT-99999"]), "MKT-100000");
});

test("recognizes nested PostgreSQL and MySQL unique-constraint errors", () => {
  assert.equal(isUniqueConstraintViolation({ cause: { code: "23505" } }), true);
  assert.equal(isUniqueConstraintViolation({ cause: { code: "ER_DUP_ENTRY" } }), true);
  assert.equal(isUniqueConstraintViolation({ errno: 1062 }), true);
  assert.equal(isUniqueConstraintViolation({ code: "08006" }), false);
});