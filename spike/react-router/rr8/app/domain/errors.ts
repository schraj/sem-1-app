export class DatabaseUnavailableError extends Error {
  constructor() { super("database unavailable"); this.name = "DatabaseUnavailableError"; }
}
