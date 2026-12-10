import * as statementsService from "./statements.service.js";
import { generateStatementPdfFromDb, generateOwnerOpStatementPdfFromDb } from "./statements.pdf.js";

const parseId = (v) => {
  const id = Number(v);
  if (!Number.isInteger(id) || id <= 0) {
    const error = new Error("Invalid id");
    error.status = 400;
    throw error;
  }
  return id;
};

// Fetch list of all statements
export async function getStatements(req, res, next) {
  try {
    const list = await statementsService.listStatements();
    res.json(list);
  } catch (err) {
    next(err);
  }
}

// Fetch single statement detail (with trips list)
export async function getStatementById(req, res, next) {
  try {
    const statement = await statementsService.getStatementById(parseId(req.params.id));
    if (!statement) {
      return res.status(404).json({ error: "Pay statement not found" });
    }
    res.json(statement);
  } catch (err) {
    next(err);
  }
}

// Query approved unbilled trips within a date range for a driver
export async function compileTrips(req, res, next) {
  try {
    const { driverId, startDate, endDate } = req.query;
    if (!driverId || !startDate || !endDate) {
      return res.status(400).json({ error: "Missing compile query parameters: driverId, startDate, endDate" });
    }
    const trips = await statementsService.compileApprovedTrips(
      parseId(driverId),
      startDate,
      endDate
    );
    res.json(trips);
  } catch (err) {
    next(err);
  }
}

// Create a new pay statement
export async function createStatement(req, res, next) {
  try {
    const statement = await statementsService.createStatement(req.body, req.user?.id);
    res.status(201).json(statement);
  } catch (err) {
    next(err);
  }
}

// Delete pay statement
export async function deleteStatement(req, res, next) {
  try {
    await statementsService.deleteStatement(parseId(req.params.id));
    res.json({ message: "Statement deleted successfully" });
  } catch (err) {
    next(err);
  }
}

// Update statement status (Paid, Draft, etc.)
export async function updateStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ error: "Missing required field: status" });
    }
    const statement = await statementsService.updateStatementStatus(parseId(req.params.id), status);
    res.json(statement);
  } catch (err) {
    next(err);
  }
}

// Download pay statement PDF
export async function getStatementPdf(req, res, next) {
  try {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=statement-${req.params.id}.pdf`);
    await generateStatementPdfFromDb(parseId(req.params.id), req.organizationId, res);
  } catch (err) {
    next(err);
  }
}

// Download owner-operator pay statement PDF
export async function getOwnerOpStatementPdf(req, res, next) {
  try {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename=owner-op-statement-${req.params.id}.pdf`);
    await generateOwnerOpStatementPdfFromDb(parseId(req.params.id), req.organizationId, res);
  } catch (err) {
    next(err);
  }
}

// Retrieve all owner-operator statements
export async function getOwnerOpStatements(req, res, next) {
  try {
    const list = await statementsService.listOwnerOpStatements(req.organizationId);
    res.json(list);
  } catch (err) {
    next(err);
  }
}

// Compile pending loads for an owner-op statement by date range
export async function compileOwnerOpLoads(req, res, next) {
  try {
    const { startDate, endDate, driverId } = req.query;
    if (!startDate || !endDate) {
      return res.status(400).json({ error: "Missing compile query parameters: startDate, endDate" });
    }
    const loads = await statementsService.compileOwnerOpLoads({
      startDate,
      endDate,
      organizationId: req.organizationId,
      driverId: driverId ? parseId(driverId) : null
    });
    res.json(loads);
  } catch (err) {
    next(err);
  }
}

// Create a new owner-op statement
export async function createOwnerOpStatement(req, res, next) {
  try {
    const statement = await statementsService.createOwnerOpStatement(req.body, req.organizationId);
    res.status(201).json(statement);
  } catch (err) {
    next(err);
  }
}

// Update an existing owner-op statement
export async function updateOwnerOpStatement(req, res, next) {
  try {
    const statement = await statementsService.updateOwnerOpStatement(
      parseId(req.params.id),
      req.body,
      req.organizationId
    );
    res.json(statement);
  } catch (err) {
    next(err);
  }
}

// Update status of an owner-op statement
export async function updateOwnerOpStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!status) {
      return res.status(400).json({ error: "Missing required field: status" });
    }
    const statement = await statementsService.updateOwnerOpStatementStatus(parseId(req.params.id), status, req.organizationId);
    res.json(statement);
  } catch (err) {
    next(err);
  }
}

// Delete an owner-op statement
export async function deleteOwnerOpStatement(req, res, next) {
  try {
    await statementsService.deleteOwnerOpStatement(parseId(req.params.id), req.organizationId);
    res.json({ message: "Owner-operator statement deleted successfully" });
  } catch (err) {
    next(err);
  }
}
