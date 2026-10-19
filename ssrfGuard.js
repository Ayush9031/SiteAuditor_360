import dns from "dns/promises";
import net from "net";

/**
 * Checks if an IPv4 address is in a private, loopback, link-local, or reserved range.
 * @param {string} ip 
 * @returns {boolean}
 */
export function isPrivateIPv4(ip) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some(p => isNaN(p) || p < 0 || p > 255)) {
    return true; // Malformed is unsafe
  }

  const [a, b] = parts;

  // 0.0.0.0/8 (Broadcast/current network)
  if (a === 0) return true;

  // 10.0.0.0/8 (Private)
  if (a === 10) return true;

  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;

  // 100.64.0.0/10 (Carrier-Grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;

  // 169.254.0.0/16 (Link-local / Cloud metadata: 169.254.169.254)
  if (a === 169 && b === 254) return true;

  // 172.16.0.0/12 (Private: 172.16.0.0 – 172.31.255.255)
  if (a === 172 && b >= 16 && b <= 31) return true;

  // 192.0.0.0/24, 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0) return true;

  // 192.168.0.0/16 (Private)
  if (a === 192 && b === 168) return true;

  // 198.18.0.0/15 (Network benchmark)
  if (a === 198 && (b === 18 || b === 19)) return true;

  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && parts[2] === 100) return true;

  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && parts[2] === 113) return true;

  // 224.0.0.0/4 (Multicast)
  if (a >= 224 && a <= 239) return true;

  // 240.0.0.0/4 (Reserved)
  if (a >= 240) return true;

  return false;
}

/**
 * Checks if an IPv6 address is private, loopback, or reserved.
 * @param {string} ip 
 * @returns {boolean}
 */
export function isPrivateIPv6(ip) {
  const normalized = ip.toLowerCase();

  // Loopback & Unspecified
  if (normalized === "::1" || normalized === "::") return true;

  // IPv4-mapped IPv6 (::ffff:127.0.0.1 or ::ffff:7f00:1)
  if (normalized.startsWith("::ffff:")) {
    const ipv4Part = normalized.slice(7);
    if (net.isIPv4(ipv4Part)) {
      return isPrivateIPv4(ipv4Part);
    }
  }

  // Unique Local Address (fc00::/7 -> fc00:: to fdff::)
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;

  // Link-Local Unicast (fe80::/10 -> fe80:: to febf::)
  if (/^fe[89ab]/i.test(normalized)) return true;

  // Multicast (ff00::/8)
  if (normalized.startsWith("ff")) return true;

  return false;
}

/**
 * Checks if any IP (IPv4 or IPv6) is considered internal/private.
 * @param {string} ip 
 * @returns {boolean}
 */
export function isPrivateIP(ip) {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIPv4(ip);
  if (version === 6) return isPrivateIPv6(ip);
  return true; // If not valid IP, treat as unsafe
}

/**
 * Validates a user-supplied URL against SSRF, dangerous protocols, and private networks.
 * Resolves DNS to ensure the domain does not point to internal IP ranges.
 * @param {string} rawUrl 
 * @returns {Promise<{ ok: boolean, url?: string, hostname?: string, error?: string }>}
 */
export async function validateSafePublicUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return { ok: false, error: "Please enter a valid website URL." };
  }

  const trimmed = rawUrl.trim();

  // Basic protocol check
  let parsed;
  try {
    // If protocol missing, default to https
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    parsed = new URL(withProto);
  } catch (err) {
    return { ok: false, error: "Invalid URL format. Please provide a valid HTTP or HTTPS address." };
  }

  // Strict protocol enforcement
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "Only HTTP and HTTPS protocols are permitted." };
  }

  const hostname = parsed.hostname.toLowerCase();

  // Obvious localhost / internal patterns
  const blockedHostnames = [
    "localhost",
    "127.0.0.1",
    "0.0.0.0",
    "::1",
    "metadata.google.internal",
    "instance-data",
    "169.254.169.254"
  ];

  if (blockedHostnames.includes(hostname) ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      hostname.endsWith(".arpa") ||
      hostname.endsWith(".lan")) {
    return { ok: false, error: "Access to local or private network domains is blocked for security." };
  }

  // Check if hostname is direct IP literal
  if (net.isIP(hostname)) {
    if (isPrivateIP(hostname)) {
      return { ok: false, error: "Access to private or reserved IP addresses is prohibited." };
    }
  } else {
    // Resolve DNS to verify all target IPs are public
    try {
      const records = await dns.lookup(hostname, { all: true });
      if (!records || records.length === 0) {
        return { ok: false, error: `Could not resolve domain: ${hostname}` };
      }

      for (const record of records) {
        if (isPrivateIP(record.address)) {
          return {
            ok: false,
            error: `Security restriction: Domain '${hostname}' resolves to an internal/private IP (${record.address}). Scan aborted.`
          };
        }
      }
    } catch (dnsErr) {
      return { ok: false, error: `DNS lookup failed for '${hostname}': ${dnsErr.message}` };
    }
  }

  return { ok: true, url: parsed.href, hostname };
}
