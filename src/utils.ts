/** A UDP receiver listed by the server. */
export interface LogAddress {
  /** The IPv4 address or hostname of the receiver. */
  address: string;
  /** The UDP port, from 1 to 65535. */
  port: number;
}

/** The part of an authenticated RCON client used by the log address helpers. */
export interface RconClient {
  /** Run a console command and return the server's response. */
  execute(command: string): Promise<string>;
}

function isValidAddress(address: string): boolean {
  if (typeof address !== "string" || address.length > 253) {
    return false;
  }

  const labels = address.split(".");
  if (/^[\d.]+$/.test(address)) {
    return labels.length === 4 && labels.every((octet) => /^(0|[1-9]\d{0,2})$/.test(octet) && Number(octet) <= 255);
  }

  return labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

function isValidPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

/**
 * Parses the response to `logaddress_list` in server order.
 * Ignores headers, unrelated console output and malformed entries.
 * Hostnames are returned as written, without a DNS lookup.
 */
export function parseLogAddresses(response: string): LogAddress[] {
  const addresses: LogAddress[] = [];

  for (const line of response.split("\n")) {
    const match = /^([^:]+):(\d{1,5})$/.exec(line.trim());
    if (!match) {
      continue;
    }

    const address = match[1];
    const port = Number(match[2]);
    if (isValidAddress(address) && isValidPort(port)) {
      addresses.push({ address, port });
    }
  }

  return addresses;
}

/** Fetches the server's current log receivers using an authenticated RCON client. */
export async function listLogAddresses(client: RconClient): Promise<LogAddress[]> {
  return parseLogAddresses(await client.execute("logaddress_list"));
}

/**
 * Sends `logaddress_add` and returns the server's response.
 * @throws {RangeError} If the address or port is invalid.
 */
export async function addLogAddress(client: RconClient, { address, port }: LogAddress): Promise<string> {
  if (!isValidAddress(address) || !isValidPort(port)) {
    throw new RangeError("Expected an IPv4 address or hostname and a port from 1 to 65535");
  }

  return await client.execute(`logaddress_add ${address}:${port}`);
}
