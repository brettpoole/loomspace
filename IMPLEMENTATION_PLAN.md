# Loomspace Code Quality Fixes - Implementation Plan

## Order of Severity

### Batch 1: Critical Security Fixes (Branch: batch/critical-security)
1. **CORS misconfiguration** - Change `allow_origins=["*"]` to specific origins
2. **Hardcoded DB credentials** - Move to env vars in docker-compose.yml
3. **Missing CSRF protection** - Add CSRF middleware/config
4. **Rate limiting** - Add rate limiting to API endpoints
5. **URL validation** - Validate provider URLs before forwarding keys

### Batch 2: Data Integrity Fixes (Branch: batch/data-integrity)
6. **Fernet key derivation** - Add salt and proper key derivation
7. **Destructive settings save** - Prevent silent deletion of unknown profiles
8. **`await db.commit()` error handling** - Add try/except blocks

### Batch 3: Architecture Fixes (Branch: batch/architecture)
9. **App.tsx monolith (~4000 lines)** - Split into focused modules
10. **Provider instantiation in render path** - Use refs/useMemo
11. **Duplicate canvas/lane layout code** - Consolidate in ThreadCanvas

### Batch 4: Medium Priority (Branch: batch/medium)
12. **Unbounded model cache** - Add size limits
13. **Non-deterministic provider IDs** - Use deterministic IDs
14. **`any` types** - Replace with proper types

### Batch 5: Low Priority / Code Smells (Branch: batch/low-priority)
15. **'any' types throughout** - Add proper typing
16. **Unused imports** - Clean up
17. **Test coverage gap** - Add tests for critical paths
18. **Magic numbers** - Define constants
19. **Inline SVGs** - Extract to components
20. **Missing .gitignore entries** - Add gitignore rules

## Validation Contract

For each batch:
- TypeScript compilation passes (`npm run build`)
- Python syntax check passes (`python -m py_compile`)
- Test suite passes (`npm test`)
- No new lint errors
- Security review passes for security fixes
