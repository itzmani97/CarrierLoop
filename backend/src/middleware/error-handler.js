export function notFoundHandler(req, res) {
  return res.status(404).json({ message: "Route not found" });
}

export function errorHandler(err, req, res, next) {
  // eslint-disable-next-line no-console
  console.error("Express errorHandler caught error:", err);

  let status = err.status || 500;
  let message = err.message || "Internal server error";

  if (err.code === "23505") {
    status = 400;
    if (err.constraint === "loads_pars_paps_key") {
      message = "This PARS/PAPS number is already attached to another load.";
    } else if (err.constraint === "idx_loads_unique_internal_load_number") {
      message = "This internal load number is already attached to another load.";
    } else {
      message = "A duplicate entry was rejected by the database.";
    }
  }

  if (process.env.NODE_ENV !== "production") {
    return res.status(status).json({ message, stack: err.stack });
  }

  return res.status(status).json({ message });
}
