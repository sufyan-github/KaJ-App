import { createServer, Server } from "node:http";
import { AddressInfo } from "node:net";

import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

import { S3StorageAdapter } from "../src/infra/storage/s3.adapter";
import { StorageStartupCheck } from "../src/infra/storage/storage-startup.check";

const KEY = "a".repeat(32);
const SECRET = "b".repeat(64);

describe("the photo storage check at start", () => {
  let server: Server;
  let calls: string[];
  let answer: { body: string; status: number };
  let errors: jest.SpyInstance;
  let logs: jest.SpyInstance;

  beforeEach(async () => {
    calls = [];
    answer = { body: "", status: 200 };
    server = createServer((request, response) => {
      calls.push(request.method!);
      request.resume().on("end", () => {
        response.writeHead(request.method === "PUT" ? answer.status : 204);
        response.end(request.method === "PUT" ? answer.body : undefined);
      });
    });
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
    errors = jest.spyOn(Logger.prototype, "error").mockImplementation();
    logs = jest.spyOn(Logger.prototype, "log").mockImplementation();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  });

  const check = (over: Record<string, string> = {}) => {
    const config = new ConfigService({
      S3_BUCKET: "photos",
      S3_ENDPOINT: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      S3_KEY: KEY,
      S3_REGION: "auto",
      S3_SECRET: SECRET,
      ...over,
    });
    const storage = new S3StorageAdapter(config, { now: () => new Date() });
    return new StorageStartupCheck(config, storage);
  };

  it("sends one file, deletes it and says it passed", async () => {
    await expect(check().run()).resolves.toBe(true);
    expect(calls).toEqual(["PUT", "DELETE"]);
    expect(logs).toHaveBeenCalledWith("Photo storage check passed");
    expect(errors).not.toHaveBeenCalled();
  });

  it("logs the store's reason and no key", async () => {
    answer = {
      body: `<Error><Code>Unauthorized</Code><Message>No ${KEY}</Message></Error>`,
      status: 401,
    };
    await expect(check({ S3_SECRET: `${SECRET} ` }).run()).resolves.toBe(false);
    const line = String(errors.mock.calls[0]![0]);
    expect(line).toContain("HTTP 401 Unauthorized No <hidden>");
    expect(line).toContain("access key id: 32 characters");
    expect(line).toContain("secret: 65 characters");
    expect(line).toContain("spaces around: S3_SECRET");
    expect(line).not.toContain(KEY);
    expect(line).not.toContain(SECRET);
  });

  it("hides a key put in the bucket or region box", async () => {
    answer = { body: "", status: 403 };
    await check({ S3_BUCKET: SECRET, S3_REGION: KEY }).run();
    const line = String(errors.mock.calls[0]![0]);
    expect(line).toContain("bucket=<hidden>, region=<hidden>");
    expect(line).not.toContain(SECRET);
    expect(line).not.toContain(KEY);
  });

  it("does not throw when the address is wrong", async () => {
    await expect(check({ S3_ENDPOINT: "nonsense" }).run()).resolves.toBe(false);
    expect(String(errors.mock.calls[0]![0])).toContain("not an address");
  });
});
