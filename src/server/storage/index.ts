import { createHash, createHmac } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Report file storage (spec §11): local disk (`storage/reports/`, never under
 * public/) or any S3-compatible service, chosen by STORAGE_DRIVER.
 * Downloads always go through an API route that checks permissions.
 */
export interface Storage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(key: string): Promise<void>;
}

const safeKey = (key: string) => {
  if (!/^[\w./-]+$/.test(key) || key.includes("..")) throw new Error(`Bad storage key: ${key}`);
  return key;
};

export function localStorage(root = process.env.STORAGE_DIR || path.join(process.cwd(), "storage", "reports")): Storage {
  const file = (key: string) => path.join(root, safeKey(key));
  return {
    async put(key, data) {
      await mkdir(path.dirname(file(key)), { recursive: true });
      await writeFile(file(key), data);
    },
    async get(key) {
      try {
        return await readFile(file(key));
      } catch {
        return null;
      }
    },
    async delete(key) {
      await rm(file(key), { force: true });
    },
  };
}

/** Minimal S3 client (AWS Signature V4, path-style) — no SDK needed. */
export function s3Storage(env = process.env): Storage {
  const endpoint = (env.S3_ENDPOINT ?? "").replace(/\/$/, "");
  const bucket = env.S3_BUCKET ?? "";
  const accessKey = env.S3_ACCESS_KEY ?? "";
  const secretKey = env.S3_SECRET_KEY ?? "";
  const region = env.S3_REGION || "us-east-1";
  if (!endpoint || !bucket || !accessKey || !secretKey) throw new Error("S3 storage needs S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY");
  const host = new URL(endpoint).host;
  const sha = (d: Buffer | string) => createHash("sha256").update(d).digest("hex");
  const hmac = (k: Buffer | string, d: string) => createHmac("sha256", k).update(d).digest();

  async function request(method: "PUT" | "GET" | "DELETE", key: string, body?: Buffer, contentType?: string) {
    const pathPart = `/${bucket}/${safeKey(key).split("/").map(encodeURIComponent).join("/")}`;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const date = amzDate.slice(0, 8);
    const payloadHash = sha(body ?? "");
    const headers: Record<string, string> = { host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate, ...(contentType ? { "content-type": contentType } : {}) };
    const signed = Object.keys(headers).sort();
    const canonical = [method, pathPart, "", ...signed.map((h) => `${h}:${headers[h]}`), "", signed.join(";"), payloadHash].join("\n");
    const scope = `${date}/${region}/s3/aws4_request`;
    const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha(canonical)].join("\n");
    const key4 = hmac(hmac(hmac(hmac(`AWS4${secretKey}`, date), region), "s3"), "aws4_request");
    const signature = createHmac("sha256", key4).update(toSign).digest("hex");
    const auth = `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signed.join(";")}, Signature=${signature}`;
    const { host: _h, ...sendHeaders } = headers;
    void _h;
    return fetch(`${endpoint}${pathPart}`, { method, headers: { ...sendHeaders, authorization: auth }, body: body ? new Uint8Array(body) : undefined });
  }

  return {
    async put(key, data, contentType) {
      const res = await request("PUT", key, data, contentType);
      if (!res.ok) throw new Error(`S3 upload failed: ${res.status}`);
    },
    async get(key) {
      const res = await request("GET", key);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`S3 download failed: ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    },
    async delete(key) {
      const res = await request("DELETE", key);
      if (!res.ok && res.status !== 404) throw new Error(`S3 delete failed: ${res.status}`);
    },
  };
}

let instance: Storage | null = null;
export function storage(): Storage {
  return (instance ??= process.env.STORAGE_DRIVER === "s3" ? s3Storage() : localStorage());
}
