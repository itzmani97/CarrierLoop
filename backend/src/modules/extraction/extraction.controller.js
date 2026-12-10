import { extractLoadFromEmail, extractLoadFromFile } from "./extraction.service.js";

export async function extract(req, res, next) {
  try {
    const extracted = await extractLoadFromEmail(req.validatedBody.email_text);
    return res.json(extracted);
  } catch (err) {
    next(err);
  }
}

export async function extractFromFile(req, res, next) {
  try {
    const { file, fileName } = req.validatedBody;
    const extracted = await extractLoadFromFile(file, fileName);
    return res.json(extracted);
  } catch (err) {
    next(err);
  }
}
