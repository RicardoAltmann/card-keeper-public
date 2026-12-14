import { describe, expect, it } from "vitest";
import { privateRequestAllowed } from "./private-access";
const env = {
  CARDKEEPER_ACCESS_REQUIRED: "true",
  CARDKEEPER_ACCESS_AUDIENCE: "test-aud",
  CARDKEEPER_ACCESS_EMAIL: "owner@example.com",
  CARDKEEPER_ACCESS_HOST: "private.example.com",
};
const request = new Request("https://private.example.com/app");
describe("private release access", () => {
  it("accepts only the real runtime identity for the configured audience", async () => {
    expect(await privateRequestAllowed(request, env, { aud: "test-aud", getIdentity: async () => ({ email: "owner@example.com" }) })).toBe(true);
    expect(await privateRequestAllowed(request, env, { aud: "another-aud", getIdentity: async () => ({ email: "owner@example.com" }) })).toBe(false);
    expect(await privateRequestAllowed(request, env, { aud: "test-aud", getIdentity: async () => ({ email: "other@example.com" }) })).toBe(false);
  });
  it("rejects missing context, partial setup, and other hosts", async () => {
    expect(await privateRequestAllowed(request, env, undefined)).toBe(false);
    expect(await privateRequestAllowed(request, { CARDKEEPER_ACCESS_REQUIRED: "true" }, undefined)).toBe(false);
    expect(await privateRequestAllowed(new Request("https://preview.example.com/"), env, { aud: "test-aud", getIdentity: async () => ({ email: "owner@example.com" }) })).toBe(false);
  });
});
