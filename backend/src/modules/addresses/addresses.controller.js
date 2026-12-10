import * as addressesService from "./addresses.service.js";

export async function getAddresses(req, res, next) {
  try {
    const list = await addressesService.listAddresses();
    return res.json(list);
  } catch (err) {
    next(err);
  }
}

export async function createAddress(req, res, next) {
  try {
    const { name, address, city } = req.body;
    if (!name || !address || !city) {
      return res.status(400).json({ error: "Missing required fields: name, address, city" });
    }
    const newAddr = await addressesService.createAddress({ name, address, city });
    return res.status(201).json(newAddr);
  } catch (err) {
    next(err);
  }
}

export async function deleteAddress(req, res, next) {
  try {
    const { id } = req.params;
    const deleted = await addressesService.deleteAddress(id);
    if (!deleted) {
      return res.status(404).json({ error: "Address not found" });
    }
    return res.json({ success: true, id: deleted.id });
  } catch (err) {
    next(err);
  }
}

export async function updateAddress(req, res, next) {
  try {
    const { id } = req.params;
    const { name, address, city } = req.body;
    if (!name || !address || !city) {
      return res.status(400).json({ error: "Missing required fields: name, address, city" });
    }
    const updated = await addressesService.updateAddress(Number(id), { name, address, city });
    if (!updated) {
      return res.status(404).json({ error: "Address not found" });
    }
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

