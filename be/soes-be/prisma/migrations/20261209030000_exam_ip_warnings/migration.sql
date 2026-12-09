-- Additive only: existing rows, tables and enum values remain unchanged.
ALTER TYPE "ViolationType" ADD VALUE IF NOT EXISTS 'IP_CHANGED';
ALTER TYPE "ViolationType" ADD VALUE IF NOT EXISTS 'SHARED_IP';
