# Supabase Migrations - Quick Start

## 🚀 Quick Commands

```bash
# Create new migration
npm run migration:new add_my_feature

# Test locally (requires Docker)
npm run db:start    # Start local Supabase
npm run db:reset    # Apply all migrations
npm run db:stop     # Stop local Supabase

# Push to production
npm run db:push

# Check status
npm run db:status

# List migrations
npm run migration:list
```

---

## 📝 Typical Workflow

### 1. First Time Setup

```bash
# 1. Create Supabase project at https://app.supabase.com
# 2. Link to your project
npx supabase link --project-ref your-project-ref

# 3. Push initial schema
npm run db:push
```

### 2. Adding a New Feature

```bash
# 1. Create migration
npm run migration:new add_favorites_table

# 2. Edit the generated .sql file in supabase/migrations/

# 3. Test locally (optional, requires Docker)
npm run db:reset

# 4. Commit to git
git add supabase/migrations/
git commit -m "Add favorites feature"

# 5. Push to production
npm run db:push
```

### 3. Working with Team

```bash
# Pull latest migrations from team
git pull origin main
npm run db:reset  # Apply new migrations locally
```

---

## 📂 File Structure

```
listingloop/
├── supabase/
│   ├── config.toml              # Supabase configuration
│   └── migrations/
│       └── 20251105013327_initial_schema.sql  # Your migration
├── SUPABASE_MIGRATIONS.md       # Detailed guide
└── SUPABASE_QUICK_START.md      # This file
```

---

## 🗄️ Current Schema

Our initial migration includes:

### Tables

- **`user_profiles`** - Extended user data
- **`drives`** - Saved road trip drives
- **`audio_cache`** - Cached TTS audio files
- **`enrichment_cache`** - Cached API responses
- **`usage_logs`** - API usage tracking for billing

### Key Features

- ✅ Row Level Security (RLS) enabled
- ✅ Automatic profile creation on signup
- ✅ Indexes for performance
- ✅ Auto-updating timestamps
- ✅ Cache cleanup functions

---

## ⚠️ Important Rules

1. **Never edit existing migrations** after they're applied to production
2. **Always test locally first** (if possible)
3. **Commit migration files to git** immediately
4. **Use descriptive names** for migrations
5. **One logical change per migration**

---

## 🔗 Next Steps

1. **Create Supabase Account**: https://app.supabase.com
2. **Create New Project**
3. **Link locally**: `npx supabase link --project-ref <your-ref>`
4. **Push schema**: `npm run db:push`
5. **Start building!**

---

## 📚 Resources

- Full Guide: See `SUPABASE_MIGRATIONS.md` in this repo
- Supabase Docs: https://supabase.com/docs
- CLI Reference: https://supabase.com/docs/guides/cli
