import { test } from "node:test";
import { fuzz } from "./fuzz";

// One file per batch, because node runs test files in parallel.
test("no sequence of operator actions breaks the model, batch 4", () => fuzz(3));
