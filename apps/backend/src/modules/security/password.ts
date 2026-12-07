import { randomBytes, scrypt, scryptSync, timingSafeEqual } from "node:crypto";
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
function derive(password: string, salt: string, length: number): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(password, salt, length, options, (error, key) => error ? reject(error) : resolve(key)));
}
const dummySalt = randomBytes(16).toString("hex");
const dummyHash = `scrypt:${dummySalt}:${scryptSync(randomBytes(32), dummySalt, 64, options).toString("hex")}`;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string | null | undefined): Promise<boolean> {
  const valid = typeof encoded === "string" && /^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(encoded);
  const [, salt, hash] = (valid ? encoded! : dummyHash).split(":");
  const derived = await derive(password, salt!, 64) as Buffer;
  const matches = timingSafeEqual(derived, Buffer.from(hash!, "hex"));
  return valid && matches;
}
