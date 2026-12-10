import * as accountingService from "./accounting.service.js";
import { emitDataUpdate } from "../../socket.js";
import { logActivity } from "../activity/activity.service.js";
import { query } from "../../db/pool.js";

function parseId(idParam) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid id");
    error.status = 400;
    throw error;
  }
  return id;
}

export const accountingController = {
  // ── Payments (AR) ──
  async listPayments(req, res, next) {
    try {
      const { limit, page, search, invoice_id } = req.query;
      const result = await accountingService.listPayments({
        limit, page: Number(page) || 1, search, invoice_id: invoice_id ? Number(invoice_id) : null
      });
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async getPayment(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await accountingService.getPayment(id);
      if (!result) return res.status(404).json({ message: "Payment not found" });
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async createPayment(req, res, next) {
    try {
      const result = await accountingService.createPayment(req.validatedBody);
      const loadRes = await query("SELECT internal_load_number FROM invoices WHERE id = $1", [result.invoice_id]);
      const loadNo = loadRes.rows[0]?.internal_load_number ? `RE${loadRes.rows[0].internal_load_number}` : `ID ${result.invoice_id}`;
      const amtStr = result.amount_usd > 0 ? `USD ${result.amount_usd}` : `CAD ${result.amount_cad}`;
      logActivity(req.user.id, req.user.name, `Recorded customer payment of ${amtStr} for Invoice ${loadNo}`, "payment", result.id);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) { return next(error); }
  },

  async updatePayment(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await accountingService.updatePayment(id, req.validatedBody);
      if (!result) return res.status(404).json({ message: "Payment not found" });
      const loadRes = await query("SELECT internal_load_number FROM invoices WHERE id = $1", [result.invoice_id]);
      const loadNo = loadRes.rows[0]?.internal_load_number ? `RE${loadRes.rows[0].internal_load_number}` : `ID ${result.invoice_id}`;
      const amtStr = result.amount_usd > 0 ? `USD ${result.amount_usd}` : `CAD ${result.amount_cad}`;
      logActivity(req.user.id, req.user.name, `Updated customer payment of ${amtStr} for Invoice ${loadNo}`, "payment", result.id);
      emitDataUpdate();
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async removePayment(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const existing = await accountingService.getPayment(id);
      await accountingService.removePayment(id);
      if (existing) {
        const amtStr = existing.amount_usd > 0 ? `USD ${existing.amount_usd}` : `CAD ${existing.amount_cad}`;
        logActivity(req.user.id, req.user.name, `Deleted customer payment of ${amtStr} (ID: ${id})`, "payment", id);
      }
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) { return next(error); }
  },

  // ── Accounts Payable ──
  async listPayables(req, res, next) {
    try {
      const { limit, page, search, status } = req.query;
      const result = await accountingService.listPayables({
        limit, page: Number(page) || 1, search, status
      });
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async getPayable(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await accountingService.getPayable(id);
      if (!result) return res.status(404).json({ message: "Payable not found" });
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async createPayable(req, res, next) {
    try {
      const result = await accountingService.createPayable(req.validatedBody);
      const amtStr = result.amount_usd > 0 ? `USD ${result.amount_usd}` : `CAD ${result.amount_cad}`;
      logActivity(req.user.id, req.user.name, `Recorded accounts payable of ${amtStr} to vendor '${result.vendor_name}'`, "payable", result.id);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) { return next(error); }
  },

  async updatePayable(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await accountingService.updatePayable(id, req.validatedBody);
      if (!result) return res.status(404).json({ message: "Payable not found" });
      const amtStr = result.amount_usd > 0 ? `USD ${result.amount_usd}` : `CAD ${result.amount_cad}`;
      logActivity(req.user.id, req.user.name, `Updated payable of ${amtStr} for vendor '${result.vendor_name}'`, "payable", result.id);
      emitDataUpdate();
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async removePayable(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const existing = await accountingService.getPayable(id);
      await accountingService.removePayable(id);
      if (existing) {
        const amtStr = existing.amount_usd > 0 ? `USD ${existing.amount_usd}` : `CAD ${existing.amount_cad}`;
        logActivity(req.user.id, req.user.name, `Deleted accounts payable of ${amtStr} for vendor '${existing.vendor_name}'`, "payable", id);
      }
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) { return next(error); }
  },

  // ── Vendor Payments ──
  async listVendorPayments(req, res, next) {
    try {
      const { limit, page, search, payable_id } = req.query;
      const result = await accountingService.listVendorPayments({
        limit, page: Number(page) || 1, search, payable_id: payable_id ? Number(payable_id) : null
      });
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async createVendorPayment(req, res, next) {
    try {
      const result = await accountingService.createVendorPayment(req.validatedBody);
      const amtStr = result.amount_usd > 0 ? `USD ${result.amount_usd}` : `CAD ${result.amount_cad}`;
      logActivity(req.user.id, req.user.name, `Recorded vendor payment payout of ${amtStr}`, "vendor_payment", result.id);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) { return next(error); }
  },

  async removeVendorPayment(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const existingRes = await query("SELECT amount_usd, amount_cad FROM vendor_payments WHERE id = $1", [id]);
      await accountingService.removeVendorPayment(id);
      if (existingRes.rows[0]) {
        const row = existingRes.rows[0];
        const amtStr = Number(row.amount_usd) > 0 ? `USD ${row.amount_usd}` : `CAD ${row.amount_cad}`;
        logActivity(req.user.id, req.user.name, `Deleted vendor payment payout of ${amtStr}`, "vendor_payment", id);
      }
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) { return next(error); }
  },

  // ── Bank Accounts ──
  async listBankAccounts(req, res, next) {
    try {
      const result = await accountingService.listBankAccounts();
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async getBankAccount(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await accountingService.getBankAccount(id);
      if (!result) return res.status(404).json({ message: "Bank account not found" });
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async createBankAccount(req, res, next) {
    try {
      const result = await accountingService.createBankAccount(req.validatedBody);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) { return next(error); }
  },

  async updateBankAccount(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await accountingService.updateBankAccount(id, req.validatedBody);
      if (!result) return res.status(404).json({ message: "Bank account not found" });
      emitDataUpdate();
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async removeBankAccount(req, res, next) {
    try {
      const id = parseId(req.params.id);
      await accountingService.removeBankAccount(id);
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) { return next(error); }
  },

  // ── Vendor Names (autocomplete) ──
  async vendorNames(req, res, next) {
    try {
      const result = await accountingService.getVendorNames();
      return res.json(result);
    } catch (error) { return next(error); }
  },

  // ── Searchable Payables (for vendor payment dropdown) ──
  async searchPayables(req, res, next) {
    try {
      const { q } = req.query;
      const result = await accountingService.searchPayables(q || "");
      return res.json(result);
    } catch (error) { return next(error); }
  },

  // ── Vendor Payable Statement ──
  async vendorStatement(req, res, next) {
    try {
      const { vendor_name } = req.query;
      if (!vendor_name || !vendor_name.trim()) {
        return res.status(400).json({ message: "vendor_name is required" });
      }
      const result = await accountingService.getVendorStatement(vendor_name);
      return res.json(result);
    } catch (error) { return next(error); }
  },

  // ── Invoice Search (autocomplete) ──
  async searchInvoices(req, res, next) {
    try {
      const { q } = req.query;
      const result = await accountingService.searchInvoices(q || "");
      return res.json(result);
    } catch (error) { return next(error); }
  },

  // ── Summaries ──
  async arSummary(req, res, next) {
    try {
      const result = await accountingService.getArSummary();
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async apSummary(req, res, next) {
    try {
      const result = await accountingService.getApSummary();
      return res.json(result);
    } catch (error) { return next(error); }
  },

  // ── Quickpay Fees ──
  async getInvoiceFees(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await accountingService.getInvoiceFees(id);
      if (!result) return res.status(404).json({ message: "Invoice not found" });
      return res.json(result);
    } catch (error) { return next(error); }
  },

  async updateQuickpayFee(req, res, next) {
    try {
      const id = parseId(req.params.id);
      let { quickpay_fee_usd, quickpay_fee_cad } = req.body;
      quickpay_fee_usd = Number(quickpay_fee_usd) || 0;
      quickpay_fee_cad = Number(quickpay_fee_cad) || 0;
      if (quickpay_fee_usd < 0 || quickpay_fee_cad < 0) {
        return res.status(400).json({ message: "Fee amounts must be non-negative" });
      }
      const result = await accountingService.updateQuickpayFee(id, quickpay_fee_usd, quickpay_fee_cad);
      if (!result) return res.status(404).json({ message: "Invoice not found" });
      emitDataUpdate();
      return res.json(result);
    } catch (error) { return next(error); }
  }
};
