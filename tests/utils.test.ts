import { assertEquals, assertRejects } from "@std/assert";
import { addLogAddress, listLogAddresses, parseLogAddresses } from "../src/utils.ts";

Deno.test("parseLogAddresses reads IPv4 addresses and hostnames in server order", () => {
  const response = "logaddress_list: 3 entries\r\n  192.0.2.1:9871\r\nlogs.example.org:65535\r\n192.0.2.1:1\r\n";

  assertEquals(parseLogAddresses(response), [
    { address: "192.0.2.1", port: 9871 },
    { address: "logs.example.org", port: 65535 },
    { address: "192.0.2.1", port: 1 },
  ]);
});

Deno.test("parseLogAddresses ignores empty lists, unrelated output and malformed entries", () => {
  assertEquals(parseLogAddresses("logaddress_list: 0 entries\n"), []);
  assertEquals(parseLogAddresses(""), []);

  const response = [
    'rcon from "192.0.2.1:27015": command "logaddress_list"',
    "256.0.2.1:9871",
    "192.0.2:9871",
    "192.0.2.1:65536",
    "192.0.2.1:0",
    "192.0.2.1:-1",
    "192.0.2.1:123abc",
    "invalid..example.org:9871",
    "logs.example.org:9871",
  ];

  assertEquals(parseLogAddresses(response.join("\n")), [{ address: "logs.example.org", port: 9871 }]);
});

Deno.test("listLogAddresses and addLogAddress use the supplied RCON client", async () => {
  const client = {
    commands: [] as string[],
    execute(command: string) {
      this.commands.push(command);
      return Promise.resolve(command === "logaddress_list" ? "logaddress_list: 1 entry\n192.0.2.1:9871\n" : "added");
    },
  };

  assertEquals(await listLogAddresses(client), [{ address: "192.0.2.1", port: 9871 }]);
  assertEquals(await addLogAddress(client, { address: "logs.example.org", port: 1234 }), "added");
  assertEquals(client.commands, ["logaddress_list", "logaddress_add logs.example.org:1234"]);
});

Deno.test("addLogAddress rejects invalid destinations before executing a command", async () => {
  const commands: string[] = [];
  const client = {
    execute(command: string) {
      commands.push(command);
      return Promise.resolve("");
    },
  };

  for (const address of ["", "999.0.2.1", "bad-.example.org", "a b", "logs.example.org;log off", "192.0.2.1\nlog off", "192.0.2.1:9871"]) {
    await assertRejects(() => addLogAddress(client, { address, port: 9871 }), RangeError);
  }

  for (const port of [0, -1, 1.5, 65536, NaN]) {
    await assertRejects(() => addLogAddress(client, { address: "192.0.2.1", port }), RangeError);
  }

  assertEquals(commands, []);
});

Deno.test("RCON failures are passed through to the caller", async () => {
  const client = { execute: () => Promise.reject(new Error("Disconnected")) };

  await assertRejects(() => listLogAddresses(client), Error, "Disconnected");
  await assertRejects(() => addLogAddress(client, { address: "192.0.2.1", port: 9871 }), Error, "Disconnected");
});
