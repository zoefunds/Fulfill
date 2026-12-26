import { Networks } from "@stellar/stellar-sdk";
import { signTransaction } from "@stellar/varial-sdk";
import { Client } from "../oracle-bindings";
import { RPC } from "./client";

// Dedicated sandbox, not the live buyer-authorized contract.
export const ORACLE_CONTRACT =
  "CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6";
export const TEST_ORACLE =
  "GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG";
export const EVIDENCE_HOSTS = ["example.org", "example.net"] as const;

export function oracleClient(publicKey?: string) {
  return new Client({
    contractId: ORACLE_CONTRACT,
    rpcUrl: RPC,
    networkPassphrase: Networks.TESTNET,
    publicKey,
    signTransaction,
  });
}

/** Match the operator's current test-only allowlist and canonical manifest. */
export function makeManifest(input: string, otherLinks: string[] = []) {
  const links = input
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!links.length) throw Error("Enter at least one public evidence URL.");
  if (new Set(links).size !== links.length)
    throw Error("Remove duplicate URLs from your evidence.");
  for (const link of links) {
    let url: URL;
    try {
      url = new URL(link);
    } catch {
      throw Error("Enter a valid HTTPS URL on each line.");
    }
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.search ||
      url.hash ||
      url.href !== link ||
      link.length > 2048 ||
      !EVIDENCE_HOSTS.some((host) => host === url.hostname)
    )
      throw Error(
        "Only public HTTPS links on example.org and example.net are currently approved for this sandbox. Do not include credentials or query strings.",
      );
  }
  if (new Set([...otherLinks, ...links]).size > 6)
    throw Error(
      "The combined evidence may contain at most six distinct links.",
    );
  const manifest = JSON.stringify({ version: 1, links });
  if (new TextEncoder().encode(manifest).length > 4096)
    throw Error("Evidence manifest exceeds the 4096-byte contract limit.");
  return { links, manifest };
}

export function parseManifest(text: string | null | undefined) {
  if (text == null) return [];
  const value: unknown = JSON.parse(text);
  if (
    !value ||
    typeof value !== "object" ||
    !("version" in value) ||
    value.version !== 1 ||
    !("links" in value) ||
    !Array.isArray(value.links) ||
    value.links.some((link) => typeof link !== "string") ||
    JSON.stringify({ version: 1, links: value.links }) !== text
  )
    throw Error(
      "The stored evidence manifest is not supported by this interface.",
    );
  return value.links as string[];
}
