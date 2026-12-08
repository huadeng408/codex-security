import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { fixturePython } from "./support/python.ts";
import { applyMigrations, migrations } from "../src/workbench/migrations.ts";

export { applyMigrations, migrations };

export function runWorkbenchPython(
  script: string,
  args: string[],
  input?: string,
) {
  const scripts = fileURLToPath(new URL("../../scripts", import.meta.url));
  const program = "import sys\nsys.path.insert(0, sys.argv.pop(1))\n" + script;
  execFileSync(fixturePython, ["-I", "-B", "-c", program, scripts, ...args], {
    input,
  });
}

export function pythonMigrations(
  paths: string[],
  setup = "PRAGMA foreign_keys = ON",
) {
  const script = `
import sqlite3, sys
from contextlib import closing
import workbench_db

setup = sys.stdin.read()
for path in sys.argv[1:]:
    with closing(sqlite3.connect(path)) as database:
        database.row_factory = sqlite3.Row
        database.executescript(setup)
        foreign_keys = database.execute("PRAGMA foreign_keys").fetchone()
        workbench_db.apply_migrations(database)
        assert database.execute("PRAGMA foreign_keys").fetchone() == foreign_keys
        assert not database.execute("PRAGMA ignore_check_constraints").fetchone()[0]
`;
  runWorkbenchPython(script, paths, setup);
}

export function migrationsThrough(version: number) {
  return migrations.filter((item) => item.version <= version);
}

export function openRaw(t: TestContext, path = ":memory:") {
  const database = new DatabaseSync(path);
  t.after(() => database.close());
  return database;
}

export function open(t: TestContext, path = ":memory:", selected = migrations) {
  const database = openRaw(t, path);
  applyMigrations(database, selected);
  return database;
}
