# Supabase Migrations Guide

This guide explains how to manage your database schema through migrations in Supabase.

## 📋 Table of Contents

1. [Initial Setup](#initial-setup)
2. [Creating Migrations](#creating-migrations)
3. [Applying Migrations](#applying-migrations)
4. [Migration Workflow](#migration-workflow)
5. [Best Practices](#best-practices)
6. [Common Commands](#common-commands)
7. [Troubleshooting](#troubleshooting)

---

## Initial Setup

### 1. Install Supabase CLI (Already Done!)

```bash
npm install --save-dev supabase
```

### 2. Initialize Supabase (Already Done!)

```bash
npx supabase init
```

This creates:
- `supabase/config.toml` - Configuration file
- `supabase/migrations/` - Migration files directory

### 3. Link to Your Supabase Project

When you create a project on supabase.com, link it locally:

```bash
npx supabase link --project-ref your-project-ref
```

You'll need:
- **Project Reference ID**: Found in project settings
- **Database Password**: Your Supabase database password

---

## Creating Migrations

### Create a New Migration

```bash
npx supabase migration new <migration_name>
```

Example:
```bash
npx supabase migration new add_favorites_table
```

This creates a timestamped file:
```
supabase/migrations/20251105123456_add_favorites_table.sql
```

### Migration File Structure

Each migration is a SQL file:

```sql
-- Up migration (changes to apply)
CREATE TABLE favorites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES auth.users(id),
  drive_id UUID REFERENCES drives(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_favorites_user_id ON favorites(user_id);

-- RLS Policies
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own favorites"
  ON favorites
  FOR ALL
  USING (auth.uid() = user_id);
```

---

## Applying Migrations

### Apply to Remote (Production) Database

```bash
npx supabase db push
```

This:
1. Reads all migration files in `supabase/migrations/`
2. Checks which ones haven't been applied yet
3. Applies them in order to your remote Supabase database

### Apply to Local Development Database

First, start a local Supabase instance:

```bash
npx supabase start
```

Then apply migrations:

```bash
npx supabase db reset
```

This:
- Drops local database
- Recreates it
- Applies all migrations from scratch

---

## Migration Workflow

### Development Workflow

```
┌─────────────────────────────────────────────────┐
│ 1. Make schema changes                          │
│    - Edit code                                  │
│    - Decide what database changes needed        │
└─────────────────┬───────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────┐
│ 2. Create migration                             │
│    $ npx supabase migration new add_feature_x   │
└─────────────────┬───────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────┐
│ 3. Write SQL in migration file                  │
│    - CREATE TABLE                               │
│    - ALTER TABLE                                │
│    - CREATE INDEX                               │
│    - RLS policies                               │
└─────────────────┬───────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────┐
│ 4. Test locally                                 │
│    $ npx supabase start                         │
│    $ npx supabase db reset                      │
│    - Test your app with new schema              │
└─────────────────┬───────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────┐
│ 5. Commit migration file                        │
│    $ git add supabase/migrations/               │
│    $ git commit -m "Add feature X schema"       │
└─────────────────┬───────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────┐
│ 6. Push to remote (production)                  │
│    $ npx supabase db push                       │
└─────────────────────────────────────────────────┘
```

### Team Workflow

When working in a team:

1. **Pull latest migrations**:
   ```bash
   git pull origin main
   npx supabase db reset  # Apply new migrations locally
   ```

2. **Create your migration**:
   ```bash
   npx supabase migration new my_feature
   ```

3. **Before pushing to remote**:
   - Make sure you've pulled latest changes
   - Test locally first
   - Coordinate with team on breaking changes

4. **Push to production**:
   ```bash
   npx supabase db push
   ```

---

## Best Practices

### ✅ DO

1. **Always test locally first**
   - Run `npx supabase db reset` before pushing to production
   - Test your application with the new schema

2. **Use descriptive migration names**
   ```bash
   ✅ npx supabase migration new add_user_favorites
   ❌ npx supabase migration new update
   ```

3. **One logical change per migration**
   - Easier to debug and rollback
   - Clear history of changes

4. **Add comments in your SQL**
   ```sql
   -- Add favorites feature
   -- Users can save drives they like
   CREATE TABLE favorites (...);
   ```

5. **Always enable RLS on new tables**
   ```sql
   ALTER TABLE my_table ENABLE ROW LEVEL SECURITY;
   ```

6. **Create indexes for foreign keys**
   ```sql
   CREATE INDEX idx_table_user_id ON table(user_id);
   ```

7. **Commit migration files to git**
   - They are your schema version history

### ❌ DON'T

1. **Don't edit old migration files**
   - Once applied to production, they're immutable
   - Create a new migration instead

2. **Don't delete migration files**
   - Breaks the migration chain
   - Other team members will have issues

3. **Don't manually modify production database**
   - Always use migrations
   - Manual changes get lost/overwritten

4. **Don't skip testing**
   - Always test locally before pushing

---

## Common Commands

### Migration Management

```bash
# Create new migration
npx supabase migration new <name>

# List all migrations
npx supabase migration list

# Push migrations to remote
npx supabase db push

# Pull schema from remote (generates migration)
npx supabase db pull
```

### Local Development

```bash
# Start local Supabase (Docker required)
npx supabase start

# Stop local Supabase
npx supabase stop

# Reset local database (reapply all migrations)
npx supabase db reset

# View local database status
npx supabase status
```

### Linking & Setup

```bash
# Link to remote project
npx supabase link --project-ref <ref>

# Get connection string
npx supabase status
```

---

## Example: Adding a New Feature

Let's say you want to add a "Drive Sharing" feature:

### 1. Create Migration

```bash
npx supabase migration new add_drive_sharing
```

### 2. Write Migration SQL

```sql
-- supabase/migrations/20251105150000_add_drive_sharing.sql

-- Create shared_drives table
CREATE TABLE public.shared_drives (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  drive_id UUID NOT NULL REFERENCES drives(id) ON DELETE CASCADE,
  shared_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  shared_with_email TEXT NOT NULL,
  permission TEXT NOT NULL DEFAULT 'view' CHECK (permission IN ('view', 'edit')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_shared_drives_drive_id ON shared_drives(drive_id);
CREATE INDEX idx_shared_drives_shared_by ON shared_drives(shared_by);
CREATE INDEX idx_shared_drives_email ON shared_drives(shared_with_email);

-- Enable RLS
ALTER TABLE public.shared_drives ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can share their own drives"
  ON shared_drives
  FOR INSERT
  WITH CHECK (auth.uid() = shared_by);

CREATE POLICY "Users can view shares they created"
  ON shared_drives
  FOR SELECT
  USING (auth.uid() = shared_by);

-- Update drives table policies to allow access to shared drives
CREATE POLICY "Users can read drives shared with them"
  ON drives
  FOR SELECT
  USING (
    auth.uid() = user_id OR
    id IN (
      SELECT drive_id FROM shared_drives
      WHERE shared_with_email = (SELECT email FROM auth.users WHERE id = auth.uid())
    )
  );
```

### 3. Test Locally

```bash
npx supabase db reset
# Test your app
```

### 4. Push to Production

```bash
npx supabase db push
```

---

## Troubleshooting

### Migration fails with "relation already exists"

**Problem**: Table/index already exists in database

**Solution**:
1. If in development, reset: `npx supabase db reset`
2. If in production, modify migration to use `CREATE TABLE IF NOT EXISTS`

### "Could not connect to database"

**Problem**: Local Supabase not running or remote link broken

**Solutions**:
- Local: Run `npx supabase start`
- Remote: Check `npx supabase link` settings

### Migrations out of sync between team members

**Problem**: Someone pushed migrations you don't have locally

**Solution**:
```bash
git pull origin main
npx supabase db reset  # Reapply all migrations
```

### Need to undo a migration

**Problem**: Applied a bad migration to production

**Solution**:
1. Create a new "rollback" migration that undoes the changes
   ```bash
   npx supabase migration new rollback_feature_x
   ```
2. Write SQL to undo the changes:
   ```sql
   DROP TABLE IF EXISTS bad_table;
   ```
3. Push to production:
   ```bash
   npx supabase db push
   ```

---

## Advanced: Generating Migrations from Schema Changes

If you made changes directly in Supabase Studio or want to sync remote schema:

```bash
# Pull current remote schema and create migration
npx supabase db pull
```

This generates a migration file with the differences between your local migrations and remote schema.

---

## Schema Visualization

View your schema in the Supabase Dashboard:
1. Go to https://app.supabase.com
2. Select your project
3. Go to "Database" → "Tables"
4. Or use "Database" → "Schema Visualizer"

---

## Next Steps

1. **Set up your Supabase project**: https://app.supabase.com
2. **Link your local project**: `npx supabase link`
3. **Push initial schema**: `npx supabase db push`
4. **Start building**: Use the Supabase client in your SvelteKit app

## Useful Resources

- [Supabase CLI Docs](https://supabase.com/docs/guides/cli)
- [Supabase Migrations Guide](https://supabase.com/docs/guides/cli/local-development)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
