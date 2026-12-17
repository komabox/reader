// Copyright 2026 The Komabox Authors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import type { ChapterRef } from "../types";
import { sortChapters } from "./sortChapters";

const REFS: ChapterRef[] = [
  { id: "ch2", number: 2 },
  { id: "ch10", number: 10 },
  { id: "ch2b", number: 2 },
  { id: "extra", name: "Bonus" },
];

describe("sortChapters", () => {
  it("puts the newest numbered chapters first", () => {
    expect(sortChapters(REFS, "newest").map((ref) => ref.id)).toEqual([
      "ch10",
      "ch2",
      "ch2b",
      "extra",
    ]);
  });

  it("puts the oldest numbered chapters first", () => {
    expect(sortChapters(REFS, "oldest").map((ref) => ref.id)).toEqual([
      "ch2",
      "ch2b",
      "ch10",
      "extra",
    ]);
  });

  it("compares numeric strings by value, not lexicographically", () => {
    const refs: ChapterRef[] = [
      { id: "ten", number: "10" },
      { id: "two", number: "2" },
      { id: "one", number: "1" },
    ];

    expect(sortChapters(refs, "oldest").map((ref) => ref.id)).toEqual(["one", "two", "ten"]);
  });

  it("leaves the input array untouched", () => {
    const input = [...REFS];

    sortChapters(input, "newest");

    expect(input).toEqual(REFS);
  });

  it("prefers explicit host order over chapter number", () => {
    const refs: ChapterRef[] = [
      { id: "ch10", order: 6, number: 10 },
      { id: "vol5", order: 4, name: "Vol. 5" },
      { id: "ch9", order: 3, number: 9 },
      { id: "vol4", order: 1, name: "Vol. 4" },
    ];

    expect(sortChapters(refs, "newest").map((ref) => ref.id)).toEqual([
      "ch10",
      "vol5",
      "ch9",
      "vol4",
    ]);
    expect(sortChapters(refs, "oldest").map((ref) => ref.id)).toEqual([
      "vol4",
      "ch9",
      "vol5",
      "ch10",
    ]);
  });
});
