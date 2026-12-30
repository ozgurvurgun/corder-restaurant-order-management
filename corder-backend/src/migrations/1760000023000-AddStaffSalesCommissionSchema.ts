import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStaffSalesCommissionSchema1760000023000
  implements MigrationInterface
{
  name = 'AddStaffSalesCommissionSchema1760000023000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "restaurant_staff"
      ADD COLUMN IF NOT EXISTS "commission_enabled" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "commission_rate" numeric(5, 2) NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      ALTER TABLE "categories"
      ADD COLUMN IF NOT EXISTS "commission_rate" numeric(5, 2) NULL DEFAULT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "products"
      ADD COLUMN IF NOT EXISTS "commission_rate" numeric(5, 2) NULL DEFAULT NULL,
      ADD COLUMN IF NOT EXISTS "commission_fixed" numeric(10, 2) NULL DEFAULT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "restaurants"
      ADD COLUMN IF NOT EXISTS "commission_basis" varchar(16) NOT NULL DEFAULT 'net'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "restaurants"
      DROP COLUMN IF EXISTS "commission_basis"
    `);
    await queryRunner.query(`
      ALTER TABLE "products"
      DROP COLUMN IF EXISTS "commission_fixed",
      DROP COLUMN IF EXISTS "commission_rate"
    `);
    await queryRunner.query(`
      ALTER TABLE "categories"
      DROP COLUMN IF EXISTS "commission_rate"
    `);
    await queryRunner.query(`
      ALTER TABLE "restaurant_staff"
      DROP COLUMN IF EXISTS "commission_rate",
      DROP COLUMN IF EXISTS "commission_enabled"
    `);
  }
}
