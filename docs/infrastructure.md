# Infrastructure: hosting, domain & DNS

How **https://gankohavim.com** is hosted and where everything is configured.
For building and editing the site itself, see the [README](../README.md).

> This repository is **public**. Never add emails, payment details, addresses, tokens or auth codes here.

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

## DigitalOcean

**Console:** https://cloud.digitalocean.com
**Team:** `gankohavim.com` · **Project:** `gankohavim`

### What's configured

| Resource | Where in the console | Setting |
|---|---|---|
| App | App Platform → `gankohavim` | Static Site, Starter plan ($0), region **Frankfurt (fra1)** |
| App source | App → Settings → Components → `gankohavim` | GitHub `GanKohavimKtanim/gankohavim`, branch `main`, autodeploy **ON** |
| Build | App → Settings → Components | Build strategy HTML, no build command, output dir **`dist`** (see [Deploying](#deploying)) |
| Custom domains | App → Networking → Domains | `gankohavim.com` (PRIMARY, Active), `www.gankohavim.com` (Active), management: **"We manage your domain"** |
| Redirect rule | App → Networking → HTTP redirect rules | `www.gankohavim.com` `/` → `gankohavim.com`, **301** |
| Error page | App → Settings → Components → `gankohavim` → **Custom Pages** | **Error document: `404.html`** (the localized page `build.py` writes to `dist/404.html`; without it visitors get App Platform's generic English 404) |
| Edge caching | App → Networking → Advanced | ON (cannot be disabled for static sites) |
| Email obfuscation | App → Networking → Advanced | ON |
| Static ingress IPs | App → Overview → Networking | `162.159.140.98`, `172.66.0.96` |
| DNS zone | Networking → Domains → `gankohavim.com` | Records listed in [DNS records](#dns-records-digitalocean-zone-gankohavimcom) |
| Spend alert | Billing → Spend alerts | "billing alert", budget **$5/month**, thresholds 50/75/100%, pause usage **OFF** |
| GitHub integration | GitHub → Org settings → GitHub Apps → DigitalOcean | Installed on org `GanKohavimKtanim`, access to repo `gankohavim` only |

### Common tasks

| Task | Steps |
|---|---|
| See deploy status / build logs | App Platform → `gankohavim` → **Activity** → click the deployment |
| Re-deploy manually | App → **Actions → Force rebuild and deploy** |
| Add a DNS record (MX, TXT…) | Networking → Domains → `gankohavim.com` → **Create a record** |
| Add another domain (e.g. `gankohavim.co.il`) | App → Networking → Domains → **Add domain** |
| Invite a team member | Account → Settings → Team → **Invite members** |
| Check charges | Billing → Overview |

> ⚠️ Ignore the AI products in the sidebar (Managed Agents, Inference, Signals) — not used.
> The $5 signup credit is for AI inference only; it does not apply to hosting.

---

## Spaceship

**Console:** https://www.spaceship.com → Launchpad → **Domain Manager**

### What's configured

| Setting | Where | Value |
|---|---|---|
| Domain | Domain Manager → `gankohavim.com` | Registered Dec 12, 2026 |
| Expiry / renewal | Domain Manager → Renewal | Renews **Dec 12, 2027**, auto-renew **ON**, ~$10.88/yr |
| Nameservers | Domain Manager → **Nameservers & DNS** | Custom: `ns1.digitalocean.com`, `ns2.digitalocean.com`, `ns3.digitalocean.com` |
| WHOIS privacy | Domain Manager → Privacy | ON (free) |
| Transfer lock | Domain Manager → Transfer | ON (`clientTransferProhibited`) |
| Connected products | Domain Manager → Connections | **0** — no Spacemail / Web Hosting / Alf / EasyWP trials |

### Not used at Spaceship

| Feature | Why |
|---|---|
| Advanced DNS / DNS Preset Manager | DNS lives at DigitalOcean — changes here have no effect |
| URL redirect | Redirect is done in App Platform |
| Email forwarding | Requires Spaceship DNS — set up email via DigitalOcean DNS instead |
| Unbox trials (Spacemail, Web Hosting, Alf, EasyWP) | Not needed; would auto-charge after 30 days |

### Common tasks

| Task | Steps |
|---|---|
| Check renewal / payment card | Domain Manager → `gankohavim.com` → Renewal; Account → Billing |
| Change nameservers | Domain Manager → `gankohavim.com` → Nameservers & DNS → Custom |
| Transfer the domain out | Domain Manager → Transfer → unlock + get auth code |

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
| Build command | _none_ |
| Output directory | **`dist`** |

> `dist/` is generated locally with `python3 build.py` and committed, so App Platform needs no build
> command. If the output directory is left on *Auto*, App Platform serves the repo root instead, where
> `index.html` is only the old "coming soon" page.
>
> The build also writes `dist/404.html`. App Platform only serves it if **Custom Pages → Error
> document** is set to `404.html` (see [What's configured](#whats-configured)).
>
> App Platform can't add HTTP security headers to a static site, so `build.py` puts a
> Content-Security-Policy and a Referrer-Policy into each page as `<meta>` tags. The CSP allows only the
> site itself, Google Fonts, the Google Maps iframe and Google Apps Script (`script.google.com`,
> `script.googleusercontent.com`) for the form. The build stops if `FORM_ENDPOINT` points anywhere else.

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

Lead-alert emails are sent by Google (from the Sheet owner's Gmail), so `v=spf1 -all` and `p=reject`
don't affect them. Until mail is set up, don't publish an `@gankohavim.com` address on the site.
App Platform's **email obfuscation** (on) rewrites addresses in the HTML, so test any `mailto:` link after adding one.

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

> A database is **not** part of this setup, and none is needed: the lead form posts to a free Google Apps
> Script that writes to a Google Sheet in the kindergarten's Google account ([setup guide](google-sheets-setup.md)).
> Until it's connected, the form hands the parent's details to WhatsApp instead.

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
| "No components detected" / old page shown | The component's output directory must be `dist`, and `dist/index.html` must be committed (run `python3 build.py`) |
| Site works on phone but not on your computer | Local DNS cache. macOS: `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder` · Firefox: `about:networking#dns` → Clear DNS Cache |
| Certificate error | If the zone has any **CAA** record, it must also authorize the CAs App Platform uses (`letsencrypt.org` and `pki.goog`). A CAA record that leaves them out blocks certificate issuance and renewal. With no CAA record at all, any CA may issue. |
| Domain expired | Spaceship → Domain Manager → check auto-renew & payment card |

Check DNS from a terminal:
```bash
dig +short NS gankohavim.com          # should list ns1/2/3.digitalocean.com
dig +short A gankohavim.com @8.8.8.8  # should list 162.159.140.98 and 172.66.0.96
curl -sI https://www.gankohavim.com   # should be 301 → https://gankohavim.com/
```
