"""
PostgreSQL-first database helpers with clean non-PostgreSQL migration fallback.

On PostgreSQL, `PostgresOnlyBtreeGistExtension` enables `btree_gist` and
`PostgresOnlyExclusionConstraint` creates the real GiST `EXCLUDE USING gist`
constraint protecting half-open booking intervals from double booking at the
database engine level. On SQLite (local fallback without Docker), both safely
no-op while preserving identical migration state (`makemigrations --check`).
"""

from django.contrib.postgres.constraints import ExclusionConstraint
from django.contrib.postgres.operations import BtreeGistExtension


class PostgresOnlyBtreeGistExtension(BtreeGistExtension):
    """Enable PostgreSQL btree_gist extension; safely no-op on non-PostgreSQL DBs."""

    def database_forwards(self, app_label, schema_editor, from_state, to_state):
        if schema_editor.connection.vendor != "postgresql":
            return
        super().database_forwards(app_label, schema_editor, from_state, to_state)

    def database_backwards(self, app_label, schema_editor, from_state, to_state):
        if schema_editor.connection.vendor != "postgresql":
            return
        super().database_backwards(app_label, schema_editor, from_state, to_state)


class PostgresOnlyExclusionConstraint(ExclusionConstraint):
    """PostgreSQL ExclusionConstraint that safely skips DDL on non-PostgreSQL DBs."""

    def constraint_sql(self, model, schema_editor):
        if schema_editor.connection.vendor != "postgresql":
            return ""
        return super().constraint_sql(model, schema_editor)

    def create_sql(self, model, schema_editor):
        if schema_editor.connection.vendor != "postgresql":
            return None
        return super().create_sql(model, schema_editor)

    def remove_sql(self, model, schema_editor):
        if schema_editor.connection.vendor != "postgresql":
            return None
        return super().remove_sql(model, schema_editor)
