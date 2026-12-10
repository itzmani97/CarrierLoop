export async function up(client) {
  console.log("Running migration: add 'eft' to payment methods check constraint");
  
  // Drop the existing payments_method_check constraint
  await client.query(`
    ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_method_check
  `);

  // Add the updated check constraint including 'eft'
  await client.query(`
    ALTER TABLE payments
      ADD CONSTRAINT payments_method_check
      CHECK (method IN ('bank_transfer', 'cheque', 'cash', 'credit_card', 'wire', 'eft', 'other'))
  `);
  
  console.log("Successfully updated payments_method_check constraint.");
}
