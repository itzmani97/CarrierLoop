import { generateLetterheadPdf } from "./letterhead.pdf.js";
import { resolveOrganizationBranding } from "../../utils/pdfBranding.js";

export const letterheadController = {
  async generate(req, res, next) {
    try {
      const {
        date,
        reference,
        body,
        isBlank,
        includeSignature,
        signerName,
        signerTitle,
        textAlign,
        refAlign,
        verticalCenter
      } = req.body || {};

      const company = await resolveOrganizationBranding(req.user?.organizationId);
      const sanitizedRef = (reference || "").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
      const filename = (isBlank === true || isBlank === "true")
        ? "company_blank_letterhead.pdf"
        : `letter_${sanitizedRef || "official"}_${new Date().toISOString().slice(0, 10)}.pdf`;

      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

      generateLetterheadPdf(res, {
        date,
        reference,
        body,
        isBlank: isBlank === true || isBlank === "true",
        includeSignature: includeSignature !== false && includeSignature !== "false",
        signerName,
        signerTitle,
        textAlign: textAlign || "left",
        refAlign: refAlign || "left",
        verticalCenter: verticalCenter !== false && verticalCenter !== "false",
        company
      });
    } catch (error) {
      return next(error);
    }
  },

  async downloadBlank(req, res, next) {
    try {
      const includeSignature = req.query.signature !== "false";
      const company = await resolveOrganizationBranding(req.user?.organizationId);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", 'attachment; filename="company_blank_letterhead.pdf"');

      generateLetterheadPdf(res, {
        isBlank: true,
        includeSignature,
        company
      });
    } catch (error) {
      return next(error);
    }
  }
};
