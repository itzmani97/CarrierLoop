import * as invoicesService from "./invoices.service.js";
import { emitDataUpdate, emitEntityUpdate } from "../../socket.js";
import { generateInvoicePdfFromDb } from "./invoices.pdf.js";
import { generateServiceInvoicePdfFromDb } from "./invoices.service-pdf.js";
import { logUserAction } from "../activity/activity.service.js";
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

function parseLimit(limitParam) {
  if (limitParam == null || limitParam === "") return null;
  if (String(limitParam).toLowerCase() === "all") return null;

  const limit = Number(limitParam);
  if (!Number.isInteger(limit) || limit <= 0) {
    const error = new Error("Invalid limit");
    error.status = 400;
    throw error;
  }

  return limit;
}

export const invoicesController = {
  async list(req, res, next) {
    try {
      const limit = req.query.limit || null;
      const page = Number(req.query.page) || 1;
      const search = req.query.search || "";
      const status = req.query.status || "";
      const result = await invoicesService.list({ limit, page, search, status });
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async meta(req, res, next) {
    try {
      const result = await invoicesService.getMeta();
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async get(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await invoicesService.get(id);
      if (!result.rows[0]) return res.status(404).json({ message: "Invoice record not found" });
      return res.json(result.rows[0]);
    } catch (error) {
      return next(error);
    }
  },
  async create(req, res, next) {
    try {
      const result = await invoicesService.create(req.validatedBody);
      emitDataUpdate();
      if (result.rows[0]) emitEntityUpdate("INVOICE", result.rows[0].id);
      return res.status(201).json(result.rows[0]);
    } catch (error) {
      return next(error);
    }
  },
  async update(req, res, next) {
    try {
      const id = parseId(req.params.id);

      // Fetch old invoice details for audit log
      const oldRes = await query("SELECT internal_load_number, amount_usd, amount_cad, status, submitted_at, due_date FROM invoices WHERE id = $1", [id]);
      const oldInvoice = oldRes.rows[0];

      const result = await invoicesService.update(id, { ...req.validatedBody, version: req.body.version });
      if (!result || result.rows.length === 0) return res.status(404).json({ message: "Invoice record not found" });
      const newInvoice = result.rows[0];

      await logUserAction(req, `Edited Invoice: ${newInvoice.internal_load_number}`, "invoice", id, {
        oldValue: oldInvoice,
        newValue: {
          internal_load_number: newInvoice.internal_load_number,
          amount_usd: newInvoice.amount_usd,
          amount_cad: newInvoice.amount_cad,
          status: newInvoice.status,
          submitted_at: newInvoice.submitted_at,
          due_date: newInvoice.due_date
        }
      });

      emitDataUpdate();
      if (newInvoice) emitEntityUpdate("INVOICE", id);
      return res.json(newInvoice);
    } catch (error) {
      if (error.status === 409) return res.status(409).json({ message: error.message });
      return next(error);
    }
  },
  async remove(req, res, next) {
    try {
      const id = parseId(req.params.id);
      await invoicesService.remove(id);
      emitDataUpdate();
      emitEntityUpdate("INVOICE", id);
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  },
  async arSummary(req, res, next) {
    try {
      const result = await invoicesService.getARSummary();
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async generatePdf(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const invoiceQueryResult = await invoicesService.get(id);
      const invoice = invoiceQueryResult.rows[0];
      if (!invoice) {
        return res.status(404).json({ message: "Invoice not found" });
      }
      const loadNumber = invoice.internal_load_number || "";
      const filename = loadNumber ? `RE${loadNumber}.pdf` : `invoice_${id}.pdf`;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      if (invoice.invoice_type === 'service') {
        await generateServiceInvoicePdfFromDb(id, res);
      } else {
        await generateInvoicePdfFromDb(id, res);
      }
    } catch (error) {
      if (error.message === "Invoice not found") {
        return res.status(404).json({ message: "Invoice not found" });
      }
      return next(error);
    }
  }
};
