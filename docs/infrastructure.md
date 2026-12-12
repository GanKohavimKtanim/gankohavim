# Infrastructure: hosting, domain & DNS

How **https://gankohavim.com** is hosted. For building and editing the site itself, see the [README](../README.md).

---

## Infrastructure overview

```
 Visitor ──▶ gankohavim.com
                 │
                 ▼
   ┌───────────────────────────┐
   │ DNS: DigitalOcean          │  ns1/ns2/ns3.digitalocean.com
   └─────────────┬─────────────┘
                 ▼
   ┌───────────────────────────┐
   │ DigitalOcean App Platform │  Static Site · FRA1 · global CDN · HTTPS
   │ app: gankohavim           │
   └─────────────┬─────────────┘
                 ▲ auto-deploy on push to `main`
   ┌─────────────┴─────────────┐
   │ GitHub                    │  GanKohavimKtanim/gankohavim
   └───────────────────────────┘

 Domain registrar: Spaceship (nameservers pointed to DigitalOcean)
```

| Layer | Provider | Details |
|---|---|---|
| Domain registration | **Spaceship** | `gankohavim.com`, auto-renew ON, renews yearly (Dec 12), transfer lock ON, WHOIS privacy ON |
| DNS | **DigitalOcean** (Networking → Domains) | Nameservers: `ns1.digitalocean.com`, `ns2.digitalocean.com`, `ns3.digitalocean.com` |
| Hosting | **DigitalOcean App Platform** | App `gankohavim`, type **Static Site**, region **FRA1**, Starter plan (**$0/mo**) |
| Starter URL | DigitalOcean | https://gankohavim-t5n5e.ondigitalocean.app |
| TLS / HTTPS | Managed by App Platform | Auto-issued & auto-renewed (Google Trust Services) — nothing to maintain |
| Source code | **GitHub** | Org `GanKohavimKtanim`, repo `gankohavim`, branch `main` |

---

## Deploying

There is no manual deploy step.

1. Commit and push to `main`
2. App Platform builds and deploys automatically (~1–3 min)
3. Check status: DigitalOcean → App Platform → `gankohavim` → **Activity**

**Build settings (App Platform)**

| Setting | Value |
|---|---|
| Build strategy | HTML (static files) |
| Build command | _none_ (`dist/` is built locally with `python3 build.py` and committed) |
| Output directory | **`dist`** |

> ⚠️ The original "coming soon" page lived at the repo root, so the component was set to
> *Output directory: Auto (repo root)*. This landing page builds into `dist/`. **Before the first deploy
> of this codebase**, set App Platform → Settings → Components → Output directory to `dist`,
> otherwise the site will fail with "No components detected" or serve the wrong files.

---

## Domains & routing

| Domain | Role |
|---|---|
| `gankohavim.com` | **Primary** |
| `www.gankohavim.com` | 301 redirect → `https://gankohavim.com` (path preserved) |
| `gankohavim-t5n5e.ondigitalocean.app` | DigitalOcean starter domain |

HTTP → HTTPS redirect is automatic.

---

## DNS records (DigitalOcean zone `gankohavim.com`)

| Type | Hostname | Value | Purpose |
|---|---|---|---|
| NS | `@` | `ns1/ns2/ns3.digitalocean.com` | DigitalOcean is authoritative |
| A | `@` | `162.159.140.98`, `172.66.0.96` | App Platform ingress (auto-managed) |
| AAAA | `@` | `2606:4700:7::60`, `2a06:98c1:58::60` | App Platform ingress IPv6 (auto-managed) |
| CNAME | `www` | `gankohavim-t5n5e.ondigitalocean.app` | www → app (auto-managed) |
| TXT | `@` | `v=spf1 -all` | No mail is sent from this domain (anti-spoofing) |
| TXT | `_dmarc` | `v=DMARC1; p=reject;` | Reject spoofed mail |

⚠️ **Do not edit DNS in Spaceship** — Spaceship's DNS / URL redirect settings are not used.
⚠️ The A / AAAA / CNAME records are managed by App Platform — don't change them by hand.

Lead-alert emails are sent by Google (from the Sheet owner's Gmail), so `v=spf1 -all` and
`p=reject` on this domain don't affect them. Until mail is set up, don't publish an
`@gankohavim.com` contact address on the site, since nothing can receive it.

### Adding email later (Zoho / Google Workspace / Spacemail)
1. Add the provider's **MX** records in DigitalOcean → Networking → Domains → `gankohavim.com`
2. **Replace** the SPF record `v=spf1 -all` with the provider's SPF (e.g. `v=spf1 include:zoho.eu ~all`)
3. Change DMARC to `v=DMARC1; p=none;` while testing, then tighten later
4. Add the provider's DKIM record

---

## Costs

| Item | Cost |
|---|---|
| Domain (Spaceship) | ~$10.88 / year |
| App Platform static site | $0 (up to 3 static apps free) |
| DNS | $0 |
| TLS certificate | $0 |
| **Total** | **~$11 / year** |

A DigitalOcean spend alert is configured at **$5/month** (50% / 75% / 100%), "pause usage" OFF.

> A database is **not** part of this setup, and none is needed: the lead form posts to a free
> Google Apps Script that writes to a Google Sheet in the kindergarten's Google account
> ([setup guide](google-sheets-setup.md)). Without it, the form hands the details to WhatsApp.

---

## Access

| System | Who |
|---|---|
| GitHub org `GanKohavimKtanim` | owners/members of the org |
| DigitalOcean team `gankohavim.com` | team members (invite: Account → Team) |
| Spaceship | domain owner account |

DigitalOcean's GitHub app is installed on the `GanKohavimKtanim` org with access to the `gankohavim` repo only.
2FA should be enabled on GitHub, DigitalOcean and Spaceship.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| Push didn't update the site | DigitalOcean → App → **Activity** — check the build log |
| "No components detected" | The component's output directory must contain `index.html`. For this codebase that's `dist` (see *Deploying*) |
| Site works on phone but not on your computer | Local DNS cache. macOS: `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder` · Firefox: `about:networking#dns` → Clear DNS Cache |
| Certificate error | Make sure no **CAA** record was added in DNS (it would block App Platform's certificate renewal) |
| Domain expired | Spaceship → Domain Manager → check auto-renew & payment card |

Check DNS from a terminal:
```bash
dig +short NS gankohavim.com          # should list ns1/2/3.digitalocean.com
dig +short A gankohavim.com @8.8.8.8  # should list 162.159.140.98 and 172.66.0.96
curl -sI https://www.gankohavim.com   # should be 301 → https://gankohavim.com/
```
