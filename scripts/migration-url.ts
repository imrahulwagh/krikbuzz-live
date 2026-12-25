// Neon transaction pooling cannot preserve Prisma's session advisory lock.
export function migrationUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Invalid migration database URL");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw new Error("Expected PostgreSQL migration URL");
  if (!/^ep-[a-z0-9-]+-pooler\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname))
    return value;
  url.hostname = url.hostname.replace(/-pooler\./, ".");
  return url.href;
}
