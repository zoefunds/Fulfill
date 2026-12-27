import { Networks } from "@stellar/stellar-sdk";
import { signTransaction } from "@stellar/varial-sdk";
import { Client } from "../oracle-bindings";
import { RPC } from "./client";

// Dedicated sandbox, not the live buyer-authorized contract.
export const ORACLE_CONTRACT =
  "CBJXGDYPYW55PVY2XLZESR6WMXCBN35VUCQWAKYT6YYNRSOVNLNFSNG6";
export const TEST_ORACLE =
  "GBOQZK7OFMNMKRDGOTA4KAFSUXUCZ7CZ7KND7GYHDOC7DB74NL563WMG";
export const SAMPLE_EVIDENCE_ORDER = "28aeac2d65a8cdf4258c4d1d6411a95bdcf66299c4d5888a1142ddad0498a4dc";
export const SAMPLE_EVIDENCE_DELIVERY = "d281e13c41f88a0b9744a447e676a32a814544fe362053b4885eea990339ac95";
export const SAMPLE_ASSESSMENT = "0x337707af67df6ebcd6fd7f950731a36f18ec15c40683504acfec5047fecd75e6";
/** A malformed configuration disables submissions rather than widening access. */
export function parseConfiguredHosts(input: string): string[] {
  const hosts = input.split(",").map((host) => host.trim().toLowerCase());
  if (
    !hosts.length ||
    hosts.length > 20 ||
    hosts.some((host) => {
      if (
        host.length > 253 ||
        !host.includes(".") ||
        host.endsWith(".local") ||
        host.endsWith(".localhost") ||
        host.endsWith(".internal") ||
        /^\d+(?:\.\d+){3}$/.test(host)
      )
        return true;
      return host
        .split(".")
        .some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
    })
  )
    return [];
  return [...new Set(hosts)];
}

export const EVIDENCE_HOSTS = parseConfiguredHosts(
  import.meta.env.VITE_EVIDENCE_HOSTS ?? "example.org,example.net,raw.githubusercontent.com,fulfill-topaz.vercel.app",
);

export function oracleClient(publicKey?: string) {
  return new Client({
    contractId: ORACLE_CONTRACT,
    rpcUrl: RPC,
    networkPassphrase: Networks.TESTNET,
    publicKey,
    signTransaction,
  });
}

/** Enforce the frontend host configuration and canonical manifest. */
export function makeManifest(input: string, otherLinks: string[] = []) {
  if (!EVIDENCE_HOSTS.length)
    throw Error("No evidence hosts are configured for this frontend.");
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
        `Use public HTTPS links on the configured hosts (${EVIDENCE_HOSTS.join(", ")}). Do not include credentials or query strings.`,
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
