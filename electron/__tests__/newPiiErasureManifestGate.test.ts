/** @vitest-environment node */

import { afterEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  newPiiErasureJournalPath,
  newPiiErasureStatus,
  requestNewPiiErasure,
  validateNewPiiErasureManifestCoverage,
} from "../newPiiErasure.js";
import { getDesktopErasurePolicy } from "../erasurePolicy.js";
import { newPiiErasureTargets } from "../../src/shared/lib/localData/newPiiErasureJournal.js";

const PROFILE = "e".repeat(64);
let dir: string;

afterEach(() => {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
});

describe("new-PII erasure manifest coverage gate", () => {
  it("allows only the exact shipped Desktop plan after every surface is mapped", () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "o3dc-manifest-gate-"));
    const policy = getDesktopErasurePolicy();
    const coverage = validateNewPiiErasureManifestCoverage(
      newPiiErasureTargets(),
      policy,
    );

    expect(policy.available).toBe(true);
    expect(policy.blockerCodes).toEqual([]);
    expect(coverage).toEqual({ available: true, blockerCodes: [] });
    expect(() => requestNewPiiErasure(dir, PROFILE)).not.toThrow();
    expect(fs.existsSync(newPiiErasureJournalPath(dir))).toBe(true);
    expect(newPiiErasureStatus(dir, PROFILE)).toMatchObject({
      active: true,
      available: true,
      blockerCodes: [],
      state: "pending",
    });
  });
});
