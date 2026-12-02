-- MinIO is no longer a supported runtime provider. Existing MinIO records must
-- already have been migrated and verified in S3 before removing the enum value.
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ViolationEvidence" WHERE "storageProvider" = 'MINIO')
     OR EXISTS (SELECT 1 FROM "Material" WHERE "storageProvider" = 'MINIO') THEN
    RAISE EXCEPTION 'Cannot remove MINIO provider while MINIO records remain; migrate and verify them in S3 first';
  END IF;
END $$;

ALTER TYPE "FileStorageProvider" RENAME TO "FileStorageProvider_old";

CREATE TYPE "FileStorageProvider" AS ENUM ('S3', 'LOCAL', 'SUPABASE');

ALTER TABLE "Material"
  ALTER COLUMN "storageProvider" DROP DEFAULT;

ALTER TABLE "Material"
  ALTER COLUMN "storageProvider" TYPE "FileStorageProvider"
  USING "storageProvider"::text::"FileStorageProvider";

ALTER TABLE "Material"
  ALTER COLUMN "storageProvider" SET DEFAULT 'LOCAL';

ALTER TABLE "ViolationEvidence"
  ALTER COLUMN "storageProvider" TYPE "FileStorageProvider"
  USING "storageProvider"::text::"FileStorageProvider";

DROP TYPE "FileStorageProvider_old";

COMMIT;
