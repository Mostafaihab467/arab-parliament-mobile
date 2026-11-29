# Member app layout reference

| File | Purpose |
|------|---------|
| `member_app_prototype_reference.html` | Your original emerald mockup (same as Downloads). |
| `member_app_blue.html` | Same layout with **Parliament blue** (`#002D5B`) and gold. |

The **React Native** app (`mobile/src`) implements this structure:

- Light gray canvas background (`colors.canvas`)
- White rounded cards + live session **double border**
- Red **منعقدة الآن** pill
- Inset attendance block + **Enter live** navy CTA
- Live floor: dark speaker card → floor controls (2 icon tiles) → queue → session info

Open the blue HTML in a browser to compare. Reload the Expo/dev build to see the same patterns in the native app (the Downloads HTML file itself is not the app).

### Icon PNGs (prototype emojis)

Sources are **Twemoji** 72×72 PNGs (same visuals as the HTML emoji). Files live in `mobile/assets/icons/`. Regenerate with:

```powershell
mobile/scripts/fetch-proto-icons.ps1
```

Mapped in `mobile/src/protoIcons.ts` and used via `ProtoIcon` / `TabBitmapIcon` / `IconTile`.