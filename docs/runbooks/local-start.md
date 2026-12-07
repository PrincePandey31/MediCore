# Local startup troubleshooting

If an address is in use, inspect it before stopping anything:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 3100,5100,8100 -ErrorAction SilentlyContinue
```

Check the owning process with `Get-Process -Id <PID>`. If you change API ports, update both the backend `.env` and the frontend `.env.local`. If the frontend port changes, update WEB_ORIGIN to match. Restart affected services after changing configuration.

The API health endpoint does not test a database or queue yet. A green status is not evidence that clinical workflows exist.
