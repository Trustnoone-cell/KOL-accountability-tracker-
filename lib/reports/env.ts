type NetlifyEnv = {
  get?: (name: string) => string | undefined;
};

function netlifyEnvGet(name: string): string | undefined {
  const netlify = (globalThis as { Netlify?: { env?: NetlifyEnv } }).Netlify;
  try {
    return netlify?.env?.get?.(name);
  } catch {
    return undefined;
  }
}

export function readEnv(name: string): string | undefined {
  const fromNetlify = netlifyEnvGet(name);
  if (fromNetlify && fromNetlify.trim()) return fromNetlify.trim();
  const fromProcess = process.env[name];
  if (fromProcess && fromProcess.trim()) return fromProcess.trim();
  return undefined;
}

export function reportingConfigured(): boolean {
  const secret = readEnv("REPORT_FINGERPRINT_SECRET");
  return Boolean(secret && secret.length >= 32);
}

export function adminConfigured(): boolean {
  const password = readEnv("REPORT_ADMIN_PASSWORD");
  const sessionSecret = readEnv("REPORT_ADMIN_SESSION_SECRET");
  return Boolean(password && password.length >= 12 && sessionSecret && sessionSecret.length >= 32);
}

export function deployContext(): string {
  return readEnv("CONTEXT") ?? (readEnv("NETLIFY") ? "production" : "dev");
}

export function blobsEnabled(): boolean {
  return Boolean(readEnv("NETLIFY") || readEnv("NETLIFY_BLOBS_CONTEXT") || readEnv("SITE_ID"));
}
