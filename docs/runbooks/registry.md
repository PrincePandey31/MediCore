# Registry troubleshooting

- **401**: log in again and set the bearer token, not the refresh cookie.
- **403**: check the role with `/api/v1/auth/me`; receptionists register patients, admins provision staff.
- **404**: the requested patient or provider may be missing or outside the caller's permitted relationship. Use the correct synthetic account and resource ID.
- **409**: check existing registration UUID, email, department name or provider schedule. Never create a new UUID just to retry a registration whose outcome is unknown.
- **Schedule migration fails**: inspect overlap in the development database before retrying. The query below finds conflicting window IDs without reading any patient data. Make an intentional, reviewed correction; do not reset the database or edit the applied migration. If Prisma marks the new migration failed, follow its failed-migration recovery procedure after confirming no partial changes remain.

```sql
SELECT a.id, b.id, a."providerId"
FROM "ProviderSchedule" a JOIN "ProviderSchedule" b
ON a."providerId" = b."providerId" AND a.id < b.id
AND a."startsAt" < b."endsAt" AND b."startsAt" < a."endsAt";
```

- **Test port already in use**: inspect `docker ps` before stopping any container. Never remove an unrelated project or its volumes.
- **Slow password test**: preserve the Phase 3 test-specific timeout change; do not weaken scrypt settings.
