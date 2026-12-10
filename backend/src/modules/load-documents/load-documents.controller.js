import * as loadDocumentsService from "./load-documents.service.js";
import { query } from "../../db/pool.js";

async function verifyLoadAccess(loadIdOrNumber) {
  if (!loadIdOrNumber) return false;
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(loadIdOrNumber);
  const isInt = /^\d+$/.test(loadIdOrNumber);
  
  if (!isUuid && !isInt) return false;

  let res;
  if (isUuid) {
    res = await query("SELECT id FROM loads WHERE id = $1", [loadIdOrNumber]);
  } else {
    res = await query("SELECT id FROM loads WHERE internal_load_number = $1", [parseInt(loadIdOrNumber, 10)]);
  }
  return res.rows.length > 0;
}

export async function listDocuments(req, res, next) {
  try {
    const { internal_load_number, load_id } = req.query;
    if (!internal_load_number && !load_id) {
      return res.status(400).json({ message: "Provide internal_load_number or load_id" });
    }
    
    const hasAccess = (internal_load_number && await verifyLoadAccess(internal_load_number)) || 
                      (load_id && await verifyLoadAccess(load_id));
                      
    if (!hasAccess) {
      return res.status(404).json({ message: "Load not found or inaccessible" });
    }

    const result = await loadDocumentsService.listDocuments(internal_load_number, load_id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function readDocument(req, res, next) {
  try {
    const docPath = req.query.path || "";
    const segments = docPath.split(/[/\\]+/).filter(Boolean);
    const firstSegment = segments[0];

    const hasAccess = await verifyLoadAccess(firstSegment);
    if (!hasAccess) {
      return res.status(404).json({ message: "Document not found or inaccessible" });
    }

    const result = await loadDocumentsService.readDocument(req.query.path, req.query.source);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function readDocumentFile(req, res, next) {
  try {
    const docPath = req.query.path || "";
    const segments = docPath.split(/[/\\]+/).filter(Boolean);
    const firstSegment = segments[0];

    const hasAccess = await verifyLoadAccess(firstSegment);
    if (!hasAccess) {
      return res.status(404).json({ message: "Document not found or inaccessible" });
    }

    const result = await loadDocumentsService.readDocumentFile(req.query.path, req.query.source);
    res.setHeader("Content-Type", result.content_type);
    res.setHeader("Content-Disposition", `inline; filename="${result.file_name}"`);
    return res.send(result.buffer);
  } catch (error) {
    return next(error);
  }
}
