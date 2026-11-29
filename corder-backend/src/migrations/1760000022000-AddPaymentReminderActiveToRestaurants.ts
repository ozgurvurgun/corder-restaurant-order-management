import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPaymentReminderActiveToRestaurants1760000022000
  implements MigrationInterface
{
  name = 'AddPaymentReminderActiveToRestaurants1760000022000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "restaurants"
      ADD COLUMN IF NOT EXISTS "payment_reminder_active" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "restaurants"
      DROP COLUMN IF EXISTS "payment_reminder_active"
    `);
  }
}
