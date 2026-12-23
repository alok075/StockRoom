CREATE TYPE "InventoryCountStatus" AS ENUM ('PENDING', 'APPROVED');

CREATE TABLE "inventory_counts" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "site_id" TEXT NOT NULL,
    "item_variant_id" TEXT NOT NULL,
    "counted_quantity" INTEGER NOT NULL,
    "system_quantity" INTEGER NOT NULL,
    "status" "InventoryCountStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_counts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "inventory_counts_quantities_check" CHECK (
        "counted_quantity" >= 0 AND "system_quantity" >= 0
    )
);

CREATE INDEX "inventory_counts_company_id_site_id_status_created_at_idx"
    ON "inventory_counts"("company_id", "site_id", "status", "created_at");
CREATE INDEX "inventory_counts_item_variant_id_company_id_idx"
    ON "inventory_counts"("item_variant_id", "company_id");

ALTER TABLE "inventory_counts"
    ADD CONSTRAINT "inventory_counts_company_id_fkey"
    FOREIGN KEY ("company_id") REFERENCES "companies"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inventory_counts"
    ADD CONSTRAINT "inventory_counts_site_id_company_id_fkey"
    FOREIGN KEY ("site_id", "company_id") REFERENCES "sites"("id", "company_id")
    ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "inventory_counts"
    ADD CONSTRAINT "inventory_counts_item_variant_id_company_id_fkey"
    FOREIGN KEY ("item_variant_id", "company_id") REFERENCES "item_variants"("id", "company_id")
    ON DELETE RESTRICT ON UPDATE RESTRICT;
