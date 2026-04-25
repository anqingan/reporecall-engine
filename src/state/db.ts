import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { schemaStatements } from "./schema.ts";

export class Database {
  readonly sqlite: DatabaseSync;

  constructor(dbPath: string) {
    mkdirSync(dirname(dbPath), { recursive: true });
    this.sqlite = new DatabaseSync(dbPath);
    this.sqlite.exec("PRAGMA foreign_keys = ON");
    for (const statement of schemaStatements) {
      this.sqlite.exec(statement);
    }
  }

  all<T>(sql: string, params: Record<string, unknown> = {}): T[] {
    return this.sqlite.prepare(sql).all(params) as T[];
  }

  get<T>(sql: string, params: Record<string, unknown> = {}): T | undefined {
    return this.sqlite.prepare(sql).get(params) as T | undefined;
  }

  run(sql: string, params: Record<string, unknown> = {}): void {
    this.sqlite.prepare(sql).run(params);
  }
}
