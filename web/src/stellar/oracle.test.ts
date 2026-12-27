import { describe, expect, it } from "vitest";
import { makeManifest, parseConfiguredHosts, parseManifest } from "./oracle";

describe("public evidence manifests", () => {
  it("normalizes an explicitly configured host list and rejects unsafe or malformed entries", () => {
    expect(
      parseConfiguredHosts(
        "Carrier.example, documents.example,carrier.example",
      ),
    ).toEqual(["carrier.example", "documents.example"]);
    for (const value of [
      "",
      "localhost",
      "127.0.0.1",
      "device.local",
      "example.org:443",
      "https://example.org/",
      "*.example.org",
      "example.org,,example.net",
      "-bad.example",
    ])
      expect(parseConfiguredHosts(value)).toEqual([]);
  });
  it("creates the canonical on-chain representation and recovers it", () => {
    const result = makeManifest("https://example.org/\nhttps://example.net/");
    expect(result.manifest).toBe(
      '{"version":1,"links":["https://example.org/","https://example.net/"]}',
    );
    expect(parseManifest(result.manifest)).toEqual(result.links);
  });
  it("accepts a public raw GitHub file without allowing GitHub page URLs", () => {
    const url = "https://raw.githubusercontent.com/stellar/stellar-protocol/0123456789abcdef/README.md";
    expect(makeManifest(url).links).toEqual([url]);
    expect(() => makeManifest("https://github.com/stellar/stellar-protocol/blob/main/README.md")).toThrow();
  });
  it("accepts the public Fulfill digital test fixture", () => {
    const url = "https://fulfill-topaz.vercel.app/test-evidence/digital-item.txt";
    expect(makeManifest(url).links).toEqual([url]);
  });
  it("rejects private, unsupported, duplicate and secret-bearing URLs", () => {
    for (const value of [
      "",
      "http://example.org/",
      "https://example.org/?key=secret",
      "https://example.org/#x",
      "https://evil.example/",
      "https://example.org/\nhttps://example.org/",
    ])
      expect(() => makeManifest(value)).toThrow();
    expect(() => parseManifest('{ "version": 1, "links": [] }')).toThrow();
    expect(() =>
      makeManifest(
        "https://example.org/a",
        Array.from({ length: 6 }, (_, i) => `https://example.net/${i}`),
      ),
    ).toThrow(/six/);
  });
});
