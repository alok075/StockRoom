-- CreateEnum
CREATE TYPE "MovementType" AS ENUM ('RECEIPT', 'DISPATCH', 'ADJUSTMENT', 'REVERSAL');

-- CreateTable
CREATE TABLE "movements" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "site_id" TEXT NOT NULL,
    "item_variant_id" TEXT NOT NULL,
    "location_id" TEXT,
    "actor_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "type" "MovementType" NOT NULL,
    "reason" TEXT NOT NULL,
    "reference" TEXT,
    "reversal_of_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "movements_reversal_of_id_key" ON "movements"("reversal_of_id");

-- CreateIndex
CREATE INDEX "movements_company_id_site_id_item_variant_id_created_at_id_idx" ON "movements"("company_id", "site_id", "item_variant_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "movements_company_id_created_at_id_idx" ON "movements"("company_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "sites_id_company_id_key" ON "sites"("id", "company_id");

-- CreateIndex
CREATE UNIQUE INDEX "locations_id_site_id_key" ON "locations"("id", "site_id");

-- CreateIndex
CREATE UNIQUE INDEX "item_variants_id_company_id_key" ON "item_variants"("id", "company_id");

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_reversal_of_id_fkey" FOREIGN KEY ("reversal_of_id") REFERENCES "movements"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_site_id_company_id_fkey" FOREIGN KEY ("site_id", "company_id") REFERENCES "sites"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_item_variant_id_company_id_fkey" FOREIGN KEY ("item_variant_id", "company_id") REFERENCES "item_variants"("id", "company_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "movements" ADD CONSTRAINT "movements_location_id_site_id_fkey" FOREIGN KEY ("location_id", "site_id") REFERENCES "locations"("id", "site_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE movements ADD CONSTRAINT movement_quantity CHECK (
  quantity BETWEEN -2147483647 AND 2147483647 AND quantity <> 0
  AND (type <> 'RECEIPT' OR quantity > 0)
  AND (type <> 'DISPATCH' OR quantity < 0)
  AND ((type = 'REVERSAL') = (reversal_of_id IS NOT NULL))
);

CREATE FUNCTION reject_movement_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Movements are immutable. Record a reversal instead.';
END;
$$;

CREATE TRIGGER immutable_movements BEFORE UPDATE OR DELETE ON movements
FOR EACH ROW EXECUTE FUNCTION reject_movement_change();
