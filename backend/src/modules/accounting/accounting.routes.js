import { Router } from "express";
import { authenticate, requirePermission } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { accountingController } from "./accounting.controller.js";
import { paymentSchema, accountsPayableSchema, vendorPaymentSchema, bankAccountSchema } from "./accounting.validation.js";

const router = Router();

router.use(authenticate);

// ── Payments (AR - money received from customers) ──
router.get("/payments", requirePermission("accounting.view"), accountingController.listPayments);
router.get("/payments/:id", requirePermission("accounting.view"), accountingController.getPayment);
router.post("/payments", requirePermission("accounting.manage"), validate(paymentSchema), accountingController.createPayment);
router.put("/payments/:id", requirePermission("accounting.manage"), validate(paymentSchema), accountingController.updatePayment);
router.delete("/payments/:id", requirePermission("accounting.delete"), accountingController.removePayment);

// ── Accounts Payable (money owed to vendors) ──
router.get("/payables", requirePermission("accounting.view"), accountingController.listPayables);
router.get("/payables/summary", requirePermission("accounting.view"), accountingController.apSummary);
router.get("/payables/:id", requirePermission("accounting.view"), accountingController.getPayable);
router.post("/payables", requirePermission("accounting.manage"), validate(accountsPayableSchema), accountingController.createPayable);
router.put("/payables/:id", requirePermission("accounting.manage"), validate(accountsPayableSchema), accountingController.updatePayable);
router.delete("/payables/:id", requirePermission("accounting.delete"), accountingController.removePayable);

// ── Vendor Payments (money paid out) ──
router.get("/vendor-payments", requirePermission("accounting.view"), accountingController.listVendorPayments);
router.post("/vendor-payments", requirePermission("accounting.manage"), validate(vendorPaymentSchema), accountingController.createVendorPayment);
router.delete("/vendor-payments/:id", requirePermission("accounting.delete"), accountingController.removeVendorPayment);

// ── Bank Accounts ──
router.get("/bank-accounts", requirePermission("accounting.view"), accountingController.listBankAccounts);
router.get("/bank-accounts/:id", requirePermission("accounting.view"), accountingController.getBankAccount);
router.post("/bank-accounts", requirePermission("accounting.manage"), validate(bankAccountSchema), accountingController.createBankAccount);
router.put("/bank-accounts/:id", requirePermission("accounting.manage"), validate(bankAccountSchema), accountingController.updateBankAccount);
router.delete("/bank-accounts/:id", requirePermission("accounting.delete"), accountingController.removeBankAccount);

// ── Vendor Names (autocomplete) ──
router.get("/vendor-names", requirePermission("accounting.view"), accountingController.vendorNames);

// ── Searchable Payables (for vendor payment dropdown) ──
router.get("/payables-search", requirePermission("accounting.view"), accountingController.searchPayables);

// ── Vendor Payable Statement ──
router.get("/vendor-statement", requirePermission("accounting.view"), accountingController.vendorStatement);

// ── Invoice Search (autocomplete) ──
router.get("/invoices-search", requirePermission("accounting.view"), accountingController.searchInvoices);

// ── Summaries ──
router.get("/ar-summary", requirePermission("accounting.view"), accountingController.arSummary);

// ── Quickpay Fees ──
router.get("/invoices/:id/fees", requirePermission("accounting.view"), accountingController.getInvoiceFees);
router.put("/invoices/:id/fees", requirePermission("accounting.manage"), accountingController.updateQuickpayFee);

export default router;
