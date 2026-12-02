import { expect, it } from "vitest";
import { GET } from "./route";

it("answers GET with { ok: true } and status 200", async () => {
  const res = await GET();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
});
