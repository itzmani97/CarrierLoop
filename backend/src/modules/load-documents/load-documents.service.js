import fs from "fs/promises";
import path from "path";
import { exec, execFile } from "child_process";
import { promisify } from "util";
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createWorker } from "tesseract.js";
import { env } from "../../config/env.js";

const TEXT_EXTENSIONS = new Set([".txt", ".text", ".log", ".csv", ".json", ".xml", ".eml", ".md"]);
const MAX_FILES = 500;
const OCR_PAGE_LIMIT = 6;
const OCR_RENDER_SCALE = 2;
const execAsync = promisify(exec);
const execFileAsync = promisify(execFile);
const CONTENT_TYPES = {
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".text": "text/plain; charset=utf-8",
  ".log": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".eml": "message/rfc822",
  ".md": "text/markdown; charset=utf-8"
};

function normalizeForCompare(value) {
  return value.toLowerCase();
}

function getRootPath(source) {
  if (source === "confirmations") return path.resolve(env.confirmationsRoot);
  return path.resolve(env.loadDocumentsRoot);
}

function assertInsideRoot(rootPath, absolutePath) {
  const normalizedRoot = normalizeForCompare(rootPath.endsWith(path.sep) ? rootPath : `${rootPath}${path.sep}`);
  const normalizedAbsolute = normalizeForCompare(absolutePath);
  if (!normalizedAbsolute.startsWith(normalizedRoot)) {
    const error = new Error("Invalid document path");
    error.status = 400;
    throw error;
  }
}

async function ensureRootAvailable(rootPath, sourceLabel = "documents") {
  try {
    const stat = await fs.stat(rootPath);
    if (!stat.isDirectory()) {
      const error = new Error(`${sourceLabel} root is not a directory`);
      error.status = 500;
      throw error;
    }
  } catch {
    const error = new Error(`${sourceLabel} root not accessible: ${rootPath}`);
    error.status = 500;
    throw error;
  }
}

async function collectFiles(folderPath, rootPath, files, source) {
  if (files.length >= MAX_FILES) return;
  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  for (const entry of entries) {
    if (files.length >= MAX_FILES) break;
    const absolutePath = path.join(folderPath, entry.name);
    if (entry.isDirectory()) {
      await collectFiles(absolutePath, rootPath, files, source);
      continue;
    }
    if (!entry.isFile()) continue;
    const extension = path.extname(entry.name).toLowerCase();
    const stat = await fs.stat(absolutePath);
    files.push({
      source,
      name: entry.name,
      extension,
      size: stat.size,
      modified_at: stat.mtime.toISOString(),
      relative_path: path.relative(rootPath, absolutePath),
      is_text: TEXT_EXTENSIONS.has(extension) || extension === ".pdf"
    });
  }
}

function hasQueryMatch(value, queryParts) {
  const hay = (value || "").toLowerCase();
  return queryParts.some((part) => hay.includes(part.toLowerCase()));
}

function normalizeExtractedText(value) {
  return String(value || "")
    .replace(/\r/g, "")
    .replace(/\f/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractPdfText(absolutePath) {
  const { stdout } = await execFileAsync("pdftotext", ["-layout", "-nopgbrk", absolutePath, "-"], {
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true
  });
  return normalizeExtractedText(stdout);
}

async function runPdfOcrFallback(absolutePath) {
  const template = env.pdfOcrCommand.trim();
  if (!template) return "";

  const quotedPath = `"${absolutePath.replace(/"/g, '\\"')}"`;
  const command = template.includes("{input}") ? template.replace(/\{input\}/g, quotedPath) : `${template} ${quotedPath}`;
  const { stdout } = await execAsync(command, {
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true,
    shell: true
  });
  return normalizeExtractedText(stdout);
}

function createNodeCanvasFactory() {
  return {
    create(width, height) {
      const canvas = createCanvas(width, height);
      const context = canvas.getContext("2d");
      return { canvas, context };
    },
    reset(target, width, height) {
      target.canvas.width = width;
      target.canvas.height = height;
    },
    destroy(target) {
      target.canvas.width = 0;
      target.canvas.height = 0;
      target.canvas = null;
      target.context = null;
    }
  };
}

async function runBuiltInPdfOcr(absolutePath) {
  const data = await fs.readFile(absolutePath);
  const loadingTask = getDocument({
    data: new Uint8Array(data),
    useWorkerFetch: false,
    isEvalSupported: false,
    standardFontDataUrl: undefined
  });
  const pdf = await loadingTask.promise;
  const worker = await createWorker("eng");
  const canvasFactory = createNodeCanvasFactory();
  const textChunks = [];

  try {
    const pageLimit = Math.min(pdf.numPages, OCR_PAGE_LIMIT);
    for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: OCR_RENDER_SCALE });
      const renderTarget = canvasFactory.create(viewport.width, viewport.height);
      await page.render({
        canvasContext: renderTarget.context,
        viewport,
        canvasFactory
      }).promise;
      const imageBuffer = renderTarget.canvas.toBuffer("image/png");
      const result = await worker.recognize(imageBuffer);
      const pageText = normalizeExtractedText(result.data?.text || "");
      if (pageText) textChunks.push(pageText);
      canvasFactory.destroy(renderTarget);
      page.cleanup();
    }
  } finally {
    await worker.terminate();
    await pdf.destroy();
  }

  return normalizeExtractedText(textChunks.join("\n\n"));
}

export async function readDocumentContent(absolutePath) {
  const extension = path.extname(absolutePath).toLowerCase();
  if (TEXT_EXTENSIONS.has(extension)) {
    return normalizeExtractedText(await fs.readFile(absolutePath, "utf8"));
  }

  if (extension === ".pdf") {
    let extracted = "";
    try {
      extracted = await extractPdfText(absolutePath);
    } catch {}

    if (extracted) return extracted;

    const builtInOcrText = await runBuiltInPdfOcr(absolutePath).catch(() => "");
    if (builtInOcrText) return builtInOcrText;

    const ocrText = await runPdfOcrFallback(absolutePath).catch((error) => {
      if (!env.pdfOcrCommand.trim()) return "";
      const wrapped = new Error(`Failed PDF OCR extraction: ${error.message}`);
      wrapped.status = 500;
      throw wrapped;
    });

    if (ocrText) return ocrText;

    const error = new Error("No extractable text found in PDF, including built-in OCR. If needed, you can still set PDF_OCR_COMMAND for a custom OCR tool.");
    error.status = 422;
    throw error;
  }

  const error = new Error(`Unsupported document type for text extraction: ${extension || "unknown"}`);
  error.status = 415;
  throw error;
}

async function searchFilesWithQuery(folderPath, rootPath, files, source, queryParts, matchedFolders, ancestorMatched = false) {
  if (files.length >= MAX_FILES) return;
  const entries = await fs.readdir(folderPath, { withFileTypes: true });
  for (const entry of entries) {
    if (files.length >= MAX_FILES) break;
    const absolutePath = path.join(folderPath, entry.name);
    const relativePath = path.relative(rootPath, absolutePath);
    if (entry.isDirectory()) {
      const dirMatched = ancestorMatched || hasQueryMatch(entry.name, queryParts) || hasQueryMatch(relativePath, queryParts);
      if (dirMatched) matchedFolders.add(relativePath);
      await searchFilesWithQuery(absolutePath, rootPath, files, source, queryParts, matchedFolders, dirMatched);
      continue;
    }
    if (!entry.isFile()) continue;
    const fileMatched =
      ancestorMatched || hasQueryMatch(entry.name, queryParts) || hasQueryMatch(relativePath, queryParts);
    if (!fileMatched) continue;
    const extension = path.extname(entry.name).toLowerCase();
    const stat = await fs.stat(absolutePath);
    files.push({
      source,
      name: entry.name,
      extension,
      size: stat.size,
      modified_at: stat.mtime.toISOString(),
      relative_path: relativePath,
      is_text: TEXT_EXTENSIONS.has(extension) || extension === ".pdf"
    });
  }
}

async function getAvailableRoots() {
  const candidates = [
    { source: "loads", label: "Load documents", rootPath: getRootPath("loads") },
    { source: "confirmations", label: "Confirmations", rootPath: getRootPath("confirmations") }
  ];
  const available = [];
  const warnings = [];

  for (const item of candidates) {
    try {
      await ensureRootAvailable(item.rootPath, item.label);
      available.push(item);
    } catch (error) {
      warnings.push(error.message);
    }
  }

  if (available.length === 0) {
    const error = new Error(warnings.join(" | "));
    error.status = 500;
    throw error;
  }

  return { available, warnings };
}

export async function listDocuments(internalLoadNumberRaw, loadIdRaw) {
  const internalLoadNumber = (internalLoadNumberRaw || "").trim();
  const loadId = (loadIdRaw || "").trim();
  const queryParts = [internalLoadNumber, loadId].filter(Boolean);
  if (queryParts.length === 0) {
    const error = new Error("Provide internal_load_number or load_id");
    error.status = 400;
    throw error;
  }

  const { available, warnings } = await getAvailableRoots();

  const files = [];
  const matchedFolders = [];
  for (const root of available) {
    const rootMatchedFolders = new Set();
    await searchFilesWithQuery(
      root.rootPath,
      root.rootPath,
      files,
      root.source,
      queryParts,
      rootMatchedFolders,
      false
    );
    for (const folder of rootMatchedFolders) {
      matchedFolders.push({ source: root.source, folder });
    }
    if (files.length >= MAX_FILES) break;
  }

  files.sort((a, b) => new Date(b.modified_at).getTime() - new Date(a.modified_at).getTime());

  return {
    internal_load_number: internalLoadNumber || null,
    load_id: loadId || null,
    search_roots: available.map((item) => ({ source: item.source, path: item.rootPath })),
    warnings,
    matched_folders: matchedFolders,
    total_files: files.length,
    truncated: files.length >= MAX_FILES,
    files
  };
}

function resolveRootForSource(sourceRaw) {
  const source = (sourceRaw || "loads").trim().toLowerCase();
  if (source !== "loads" && source !== "confirmations") {
    const error = new Error("Invalid source");
    error.status = 400;
    throw error;
  }
  return source;
}

export async function readDocument(relativePathRaw, sourceRaw) {
  const relativePath = (relativePathRaw || "").trim();
  if (!relativePath) {
    const error = new Error("path is required");
    error.status = 400;
    throw error;
  }

  const source = resolveRootForSource(sourceRaw);
  const rootPath = getRootPath(source);
  await ensureRootAvailable(rootPath, source === "loads" ? "Load documents" : "Confirmations");

  const absolutePath = path.resolve(rootPath, relativePath);
  assertInsideRoot(rootPath, absolutePath);

  const stat = await fs.stat(absolutePath).catch(() => null);
  if (!stat || !stat.isFile()) {
    const error = new Error("Document not found");
    error.status = 404;
    throw error;
  }

  const content = await readDocumentContent(absolutePath);
  return {
    source,
    path: path.relative(rootPath, absolutePath),
    content
  };
}

export async function readDocumentFile(relativePathRaw, sourceRaw) {
  const relativePath = (relativePathRaw || "").trim();
  if (!relativePath) {
    const error = new Error("path is required");
    error.status = 400;
    throw error;
  }

  const source = resolveRootForSource(sourceRaw);
  const rootPath = getRootPath(source);
  await ensureRootAvailable(rootPath, source === "loads" ? "Load documents" : "Confirmations");

  const absolutePath = path.resolve(rootPath, relativePath);
  assertInsideRoot(rootPath, absolutePath);

  const stat = await fs.stat(absolutePath).catch(() => null);
  if (!stat || !stat.isFile()) {
    const error = new Error("Document not found");
    error.status = 404;
    throw error;
  }

  const extension = path.extname(absolutePath).toLowerCase();
  const contentType = CONTENT_TYPES[extension] || "application/octet-stream";
  const buffer = await fs.readFile(absolutePath);
  return {
    source,
    path: path.relative(rootPath, absolutePath),
    file_name: path.basename(absolutePath),
    content_type: contentType,
    buffer
  };
}
