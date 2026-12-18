# Start, share and stop ShopperIQ Audit yourself

Open the **Terminal** app on your Mac (press Cmd + Space, type `Terminal`, press Return).

## A. Use it only on this Mac

```bash
cd ~/Documents/kush/ECOM
```

```bash
npm run dev
```

Open the `http://localhost:...` address that it prints. Press **Ctrl + C** to stop.

## B. Share it with someone (Cloudflare link)

```bash
cd ~/Documents/kush/ECOM
```

```bash
npm run share
```

Wait until it prints **Ready! Your link: https://...trycloudflare.com**, then send that link to anyone. Cloudflare usually needs a few minutes, sometimes much longer, so start it well before you need it.

- Keep the window open, the Mac's lid open and the internet on.
- Press **Ctrl + C** to stop sharing.
- You get a new link each time, so don't stop it while you still need the link.

## C. Read the enquiries people send

```bash
cd ~/Documents/kush/ECOM
```

```bash
npm run db:studio
```

Open the address it prints and choose the **Lead** table.

## D. Back up your data

All audits and leads are in one file. This saves a dated copy to your Desktop. It contains contact details, so keep it private.

```bash
sqlite3 ~/Documents/kush/ECOM/prisma/dev.db ".backup '$HOME/Desktop/shopperiq-$(date +%F).db'"
```

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "Another next dev server is already running" | Nothing is wrong. Open the `localhost` address shown in the message |
| "Already being shared in another window" | Press Ctrl + C in that window, or run the `kill` command it prints |
| The link stopped working | Press Ctrl + C, run `npm run share` again and send the new link |
| "Site not found" on a new link | Wait a few minutes and reload |
| `Cannot find module` | Run `npm install`, then `npm run setup` |
| `cloudflared: command not found` | Run `brew install cloudflared` |
| "Browser engine was unavailable" in reports | Run `npx playwright install chromium` |
