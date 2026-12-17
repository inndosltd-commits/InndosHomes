import { Storage } from "@google-cloud/storage";
import { pipeline } from "node:stream/promises";

const SIDECAR = "http://127.0.0.1:1106";
const dryRun = process.argv.includes("--dry-run");

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function parseLocation(raw, label) {
  const normalized = raw.trim().replace(/^gs:\/\//i, "").replace(/^\/+/, "");
  const slash = normalized.indexOf("/");
  if (slash < 1) throw new Error(`${label} must include a bucket and prefix.`);
  const bucket = normalized.slice(0, slash);
  const prefix = normalized.slice(slash + 1).replace(/^\/+|\/+$/g, "");
  return { bucket, prefix: prefix ? `${prefix}/` : "" };
}

function sourceClient() {
  return new Storage({
    projectId: "",
    credentials: {
      audience: "replit",
      subject_token_type: "access_token",
      token_url: `${SIDECAR}/token`,
      type: "external_account",
      credential_source: {
        url: `${SIDECAR}/credential`,
        format: { type: "json", subject_token_field_name: "access_token" },
      },
      universe_domain: "googleapis.com",
    },
  });
}

function destinationClient() {
  return new Storage({
    projectId: required("MIGRATION_GCS_PROJECT_ID"),
    credentials: {
      client_email: required("MIGRATION_GCS_CLIENT_EMAIL"),
      private_key: required("MIGRATION_GCS_PRIVATE_KEY").replace(/\\n/g, "\n"),
    },
  });
}

async function copyPrefix(source, destination, sourceLocation, destinationLocation, stats) {
  const sourcePath = parseLocation(sourceLocation, "Source storage path");
  const destinationPath = parseLocation(destinationLocation, "Destination storage path");
  const sourceBucket = source.bucket(sourcePath.bucket);
  const destinationBucket = destination.bucket(destinationPath.bucket);
  let query = { prefix: sourcePath.prefix, autoPaginate: false };

  while (query) {
    const [files, nextQuery] = await sourceBucket.getFiles(query);
    for (const sourceFile of files) {
      const relativeName = sourceFile.name.slice(sourcePath.prefix.length);
      if (!relativeName || sourceFile.name.endsWith("/")) continue;

      const targetFile = destinationBucket.file(`${destinationPath.prefix}${relativeName}`);
      const [sourceMetadata] = await sourceFile.getMetadata();
      const [targetExists] = await targetFile.exists();
      if (targetExists) {
        const [targetMetadata] = await targetFile.getMetadata();
        if (sourceMetadata.crc32c && sourceMetadata.crc32c === targetMetadata.crc32c) {
          stats.skipped += 1;
          continue;
        }
        throw new Error("A destination object already exists with different or unverifiable contents. No overwrite was made.");
      }

      if (dryRun) {
        stats.wouldCopy += 1;
        stats.bytes += Number(sourceMetadata.size || 0);
        continue;
      }

      const targetMetadata = {
        contentType: sourceMetadata.contentType || "application/octet-stream",
        metadata: sourceMetadata.metadata || {},
      };
      for (const field of ["contentEncoding", "contentDisposition", "contentLanguage", "cacheControl"]) {
        if (sourceMetadata[field]) targetMetadata[field] = sourceMetadata[field];
      }

      await pipeline(
        sourceFile.createReadStream(),
        targetFile.createWriteStream({
          resumable: Number(sourceMetadata.size || 0) > 8 * 1024 * 1024,
          metadata: targetMetadata,
        }),
      );
      stats.copied += 1;
      stats.bytes += Number(sourceMetadata.size || 0);
    }
    query = nextQuery || null;
  }
}

async function main() {
  const sourcePrivate = required("PRIVATE_OBJECT_DIR");
  const sourcePublic = required("PUBLIC_OBJECT_SEARCH_PATHS")
    .split(",").map((value) => value.trim()).filter(Boolean);
  const targetPrivate = required("MIGRATION_PRIVATE_OBJECT_DIR");
  const targetPublic = required("MIGRATION_PUBLIC_OBJECT_SEARCH_PATHS")
    .split(",").map((value) => value.trim()).filter(Boolean);
  if (sourcePublic.length !== targetPublic.length) {
    throw new Error("The source and destination public path lists must have the same number of entries and order.");
  }

  const source = sourceClient();
  const destination = destinationClient();
  const stats = { copied: 0, skipped: 0, wouldCopy: 0, bytes: 0 };
  await copyPrefix(source, destination, sourcePrivate, targetPrivate, stats);
  for (let index = 0; index < sourcePublic.length; index += 1) {
    await copyPrefix(source, destination, sourcePublic[index], targetPublic[index], stats);
  }
  if (stats.copied + stats.skipped + stats.wouldCopy === 0) {
    throw new Error("No objects were found under the configured source prefixes.");
  }
  console.log(
    `${dryRun ? "Storage dry run" : "Storage copy finished"}: ` +
    `${stats.wouldCopy} would copy, ${stats.copied} copied, ` +
    `${stats.skipped} checksum-matched, ${stats.bytes} bytes.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Storage copy failed.");
  process.exitCode = 1;
});
