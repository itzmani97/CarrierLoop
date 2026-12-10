import * as customersService from "./customers.service.js";
import { emitDataUpdate } from "../../socket.js";
import { generateCustomerSoaPdf } from "./customers.pdf.js";
import { renderCustomerSoaHtml } from "./customers.html.js";
import { convertHtmlToPdf } from "../../utils/htmlToPdf.js";
import { resolveOrganizationBranding } from "../../utils/pdfBranding.js";

function parseId(idParam) {
  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid id");
    error.status = 400;
    throw error;
  }
  return id;
}

export const customersController = {
  async list(req, res, next) {
    try {
      const result = await customersService.list();
      return res.json(result.rows);
    } catch (error) {
      return next(error);
    }
  },
  async lookup(req, res, next) {
    try {
      const result = await customersService.lookup();
      return res.json(result.rows);
    } catch (error) {
      return next(error);
    }
  },
  async get(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await customersService.get(id);
      if (!result) return res.status(404).json({ message: "Customer not found" });
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async create(req, res, next) {
    try {
      const result = await customersService.create(req.validatedBody);
      emitDataUpdate();
      return res.status(201).json(result);
    } catch (error) {
      return next(error);
    }
  },
  async update(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const result = await customersService.update(id, req.validatedBody);
      if (!result) return res.status(404).json({ message: "Customer not found" });
      emitDataUpdate();
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  },
  async remove(req, res, next) {
    try {
      const id = parseId(req.params.id);
      await customersService.remove(id);
      emitDataUpdate();
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  },
  async streamSoa(req, res, next) {
    try {
      const id = parseId(req.params.id);
      const customer = await customersService.get(id);
      if (!customer) return res.status(404).json({ message: "Customer not found" });

      const includeHistory = req.query.include_history === "true";
      const invoices = await customersService.getOutstandingInvoices(id);
      const payments = includeHistory ? await customersService.getPaymentHistory(id) : [];

      const branding = await resolveOrganizationBranding(req.organizationId);
      const options = {
        company: branding,
        logoUri: branding.logoUri,
        logoBuffer: branding.logoBuffer
      };

      const html = renderCustomerSoaHtml(customer, invoices, payments, options);

      if (req.query.format === "html") {
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.send(html);
      }

      const filename = `statement_of_account_${customer.name.replace(/[^a-zA-Z0-9]/g, "_").toLowerCase()}_${new Date().toISOString().slice(0, 10)}.pdf`;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

      try {
        const pdfBuffer = await convertHtmlToPdf(html);
        return res.send(pdfBuffer);
      } catch (pdfErr) {
        console.warn("Headless browser PDF conversion failed, falling back to PDFKit:", pdfErr.message);
        generateCustomerSoaPdf(res, customer, invoices, payments, options);
      }
    } catch (error) {
      return next(error);
    }
  },
  async merge(req, res, next) {
    try {
      const { sourceCustomerId, targetCustomerId } = req.validatedBody;
      await customersService.merge(sourceCustomerId, targetCustomerId);
      emitDataUpdate();
      return res.json({ success: true, message: "Customers merged successfully" });
    } catch (error) {
      return next(error);
    }
  }
};
