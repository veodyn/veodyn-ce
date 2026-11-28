import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const existsSyncMock = vi.fn<(path: string) => boolean>();

vi.mock("node:fs", () => {
  const existsSync = (path: string) => existsSyncMock(path);
  return { existsSync, default: { existsSync } };
});

const ORIGINAL_ENV = { ...process.env };

describe("activePack", () => {
  beforeEach(() => {
    vi.resetModules();
    existsSyncMock.mockReset();
    delete process.env.NEXT_PUBLIC_REDASH_URL;
    delete process.env.NEXT_PUBLIC_DEMO_PACK;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("real backend, no demo pack requested: resolves to the empty pack", async () => {
    process.env.NEXT_PUBLIC_REDASH_URL = "https://redash.example.com";
    existsSyncMock.mockReturnValue(false);

    const mod = await import("./next.config");

    expect(mod.activePack()).toBe("./src/lib/mock-data/packs/empty.ts");
    expect(mod.default.turbopack?.resolveAlias?.["@/lib/mock-data/packs/active"]).toBe(
      "./src/lib/mock-data/packs/empty.ts",
    );
  });

  it("mock mode, no demo pack requested: resolves to the neutral pack", async () => {
    existsSyncMock.mockReturnValue(false);

    const mod = await import("./next.config");

    expect(mod.activePack()).toBe("./src/lib/mock-data/packs/neutral/index.ts");
  });

  it("mock mode, la requested, pack missing on disk: throws the missing-pack error", async () => {
    process.env.NEXT_PUBLIC_DEMO_PACK = "la";
    existsSyncMock.mockReturnValue(false);

    await expect(import("./next.config")).rejects.toThrow(/src\/lib\/mock-data\/packs\/la is not on disk/);
  });

  it("mock mode, la requested, pack present on disk: resolves to the la pack", async () => {
    process.env.NEXT_PUBLIC_DEMO_PACK = "la";
    existsSyncMock.mockReturnValue(true);

    const mod = await import("./next.config");

    expect(mod.activePack()).toBe("./src/lib/mock-data/packs/la/index.ts");
  });

  it("real backend AND la requested: throws the contradiction error, regardless of pack presence", async () => {
    process.env.NEXT_PUBLIC_REDASH_URL = "https://redash.example.com";
    process.env.NEXT_PUBLIC_DEMO_PACK = "la";
    existsSyncMock.mockReturnValue(true);

    await expect(import("./next.config")).rejects.toThrow(/NEXT_PUBLIC_REDASH_URL is also set/);
  });
});
