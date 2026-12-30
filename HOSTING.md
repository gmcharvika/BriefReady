# BriefReady private demo runbook

## Stage 22 release plan (local only)

The Stage 19B notes below describe the previous production version. Stage 22 keeps
its anonymous production access and makes Gemini a separate server-side opt-in.

1. **Backup approval first.** Confirm the personal remote is the private
   gmcharvika/BriefReady repository. Check Vercel Git integration and workflows
   before pushing so a backup cannot trigger an unapproved deployment. Compare
   remote branch tips first. After explicit approval only, use
   `git push personal refs/heads/upgrade/briefready-demo-v2:refs/heads/upgrade/briefready-demo-v2`.
   Verify the remote hash. Never force a divergent update.
2. **Protected preview after approval.** Use only the existing personal
   `briefready-charv-preview` project. Keep Vercel Standard Protection, with
   production domains public and previews protected. Prepare a clean allowlist
   from the verified commit containing api/backend.py, src/briefready, the
   model and metadata, reports/model_evaluation.json, both worked example
   JSON files, frontend source, public assets, package and lock files, build
   configuration and vercel.json. Follow the Stage 19B isolated-copy packaging
   settings below (runtime requirements, empty install command and bom1).
   Exclude private files, screenshots, Git bundles and local settings.
   Keep Live AI off and omit its key. Retain preview-only demo access and
   Redis configuration. Verify redirects, health, both offline modes, samples,
   history navigation and exports. Preview access differs from the public alias.
3. **Production requires separate approval.** Build with production settings
   instead of promoting a preview with preview credentials. Retain
   `BRIEFREADY_PUBLIC=1`, Vercel system variables, production Redis secrets,
   `DEMO_MODE=true` and no demo digest. Public access requires Vercel
   production and its edge address. Verify in a signed-out browser on
   https://briefready-charv-preview.vercel.app/ without a code. Confirm
   /health, /api/model-info, Offline Demo, ML Only and the HackHub route.
4. **Live AI stays blocked pending billing confirmation and approval.** In
   [AI Studio](https://aistudio.google.com/projects), match the exact key's
   project ID and verify Free Tier. Cross-check that project's billing link in
   [Cloud Billing](https://console.cloud.google.com/billing). If linked,
   unclear or unavailable, keep Live AI disabled. A previous HTTP 200 or
   free model eligibility does not verify account billing. Never paste a key
   into chat or put it in frontend variables. Only after separate approval,
   use a server-only sensitive GEMINI_API_KEY with LIVE_GEMINI_ENABLED=true
   and GEMINI_MODEL=gemini-3.5-flash-lite. Keep DEMO_MODE=true.
   Test first in protected preview with explicit authorization for any
   provider call. Public activation and production secret changes require
   their own approval.
5. **Limits and rollback.** General quotas stay at 20 per address per minute,
   60 globally per minute and 500 per 24 hours. Live generation additionally
   defaults to 2 per address per minute, 5 globally per minute and 30 per
   24 hours. Start public use lower at LIVE_LIMIT_PER_MIN=1,
   LIVE_GLOBAL_PER_MIN=2 and LIVE_GLOBAL_PER_DAY=10, subject to confirmed
   provider limits. Shared windows start on first use. General exhaustion or
   Redis outage blocks all API modes. Dedicated exhaustion leaves offline
   modes available within general limits. These counters cannot guarantee
   zero spend or prevent a distributed user from exhausting a shared budget.
   Monitor both providers. On regression, verify the previous alias target
   and roll back to the recorded working deployment
   `dpl_BHS7Es8HPdNmFU55oFptLbT32Bsz` if still current as the fallback.
   Check /health and remove or protect any remaining live aliases. A rollback
   does not revoke credentials or change project environment settings.

References: [Google billing](https://ai.google.dev/gemini-api/docs/billing),
[Vercel protection](https://vercel.com/docs/deployment-protection) and
[edge headers](https://vercel.com/docs/headers/request-headers).

## Stage 19B public production exception

Only the dedicated Hobby project `briefready-charv-preview` is intended for
anonymous use. Keep Vercel Standard Protection on for previews. Use the stable
production domain `briefready-charv-preview.vercel.app`. The private setup below
still applies to previews. Never import private project files for public testing.

- Use an isolated copy from checkpoint `6a7ccca` with the Stage 19 same-origin
  cookie fix and Stage 19B access middleware. Include the model and metadata,
  evaluation JSON and library example. Exclude secrets, local workspaces,
  screenshots, datasets, notebooks and development environments.
- In the deployment copy, copy requirements-runtime.txt over requirements.txt
  to avoid nested include parsing. Set installCommand to an empty string to
  avoid a duplicate Python install. Keep the existing frontend build, set the
  function region to bom1, and also exclude .venv/** and node_modules/**.
- Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN as Production
  Secrets. Supply BRIEFREADY_PUBLIC=1 only on the production deployment.
  Require Vercel system variables. Omit demo digests and all Gemini credentials
  from Production. Hosted mode forces Offline Demo and local ML.
- Each API request uses the Vercel edge address. Redis receives a keyed
  identifier for one IPv4 address or IPv6 /64. Shared networks share the
  20 requests per minute allowance. The 60 requests per minute and 500 per
  24 hours global counters also include private previews using this database.
  Missing address or quota service fails closed. Monitor the free allowance.
- Verify unauthenticated health, model info, sample analysis and quota response
  on the production alias. To withdraw access, restore the placeholder and
  restrict or remove any remaining public aliases.

## Private preview and legacy setup

Configuration only. These steps create remote resources and require separate owner authorization. Use synthetic projects. The static site, including Model Lab evaluation data, is public to anyone who can reach the site. The API requires a personal bearer code. This provides revocable invitations without user accounts. Anyone with a copy of a code shares its rights and quota.

## Prepare the private repository

1. In GitHub select **New repository** under the Vercel owner's personal account. Choose **BriefReady**, **Private** and leave initial files unchecked. Confirm that the owner's Git author email is verified on GitHub. Keep the existing history.
2. From the project root, check that the worktree is clean and that the last command below prints nothing. Review tracked academic artifacts for local path metadata before inviting teammates. The public model response uses a relative path. The original records in the private repository are unchanged.

   ```powershell
   git status --short
   git check-ignore .env .vercel/project.json
   git ls-files .env
   ```

3. Only after push approval, replace OWNER and use Git Credential Manager or SSH. Never put credentials in a remote URL.

   ```powershell
   git remote add origin https://github.com/OWNER/BriefReady.git
   git push -u origin main
   ```

4. Invite trusted teammates through **Settings > Collaborators**. Work on individual branches and open pull requests to main. Review changes including build scripts, dependency locks, model binaries and deployment settings. Run the README checks before merging. The owner should create the merge commit on main using their linked identity. [Vercel Hobby](https://vercel.com/docs/git) requires the Hobby owner's commit and excludes private organization repositories. Keep production secrets out of previews.

## Prepare invitations and shared quotas

1. Use a password manager to generate an independent **43-character random alphanumeric** code for each person. Keep codes in the manager and share privately. Run the following locally in an interactive terminal once per code. The input is hidden. Only the SHA-256 digest is printed.

   ```powershell
   .\.venv\Scripts\python.exe -c "import getpass,hashlib,re; c=getpass.getpass('Demo code '); assert re.fullmatch('[A-Za-z0-9_-]{43}',c); print(hashlib.sha256(c.encode()).hexdigest())"
   ```

2. In Upstash create one dedicated regional [Free Redis database](https://upstash.com/pricing/redis) near the function region. Leave automatic upgrades and eviction disabled. Use the HTTPS REST URL and standard write token from its REST panel. Stop if a paid plan is required. Keep the database private and separate from other projects.
3. Set only these server variables in Production. Never prefix them with VITE or put them in the repository.

   | Variable | Value |
   | --- | --- |
   | `DEMO_ACCESS_SHA256` | Lowercase digests joined by commas without spaces |
   | `UPSTASH_REDIS_REST_URL` | Dedicated https://HOST.upstash.io endpoint |
   | `UPSTASH_REDIS_REST_TOKEN` | Private REST write token |

   Remove a digest and redeploy to revoke it. Protect or delete old deployment URLs too. For an urgent shutdown disable the deployment or revoke the Redis token. Never add Google credentials, live flags or an API base override. Keep Vercel's automatic system variables enabled.

The hosted entry point skips dotenv, forces offline settings, disables API docs and CORS, checks the model digest before loading and limits numerical library threads. The browser keeps the code in memory until refresh and refuses redirects. Use HTTPS only. Do not log authorization headers, payloads or environment values.

Unauthenticated requests fail before Redis. Every authenticated API call, including the two startup reads, uses one [Redis REST](https://upstash.com/docs/redis/features/restapi) Lua decision. The shared limits are 20 per code per minute, 60 total per minute and 500 total per 24 hours. Windows start at the first accepted request. Redis receives a pseudonymous identifier and counters only. Rejections return 429. Missing configuration or quota service failure returns 503. Denied traffic can still consume infrastructure and Redis commands. Monitor both free allowances. No automatic paid fallback is configured.

## Vercel Hobby

1. Use a personal Hobby account for this noncommercial demo. Connect the owning GitHub identity and grant the GitHub app access only to BriefReady. Choose **Add New > Project**, import BriefReady, use **Other**, root **./**, production branch **main** and Node **24.x**. Leave build and output overrides off. Leave install at default.
2. The checked-in `vercel.json` runs `npm --prefix frontend ci && npm --prefix frontend run build` and publishes `frontend/dist`. The build imports `reports/model_evaluation.json` before API packaging. The [Python function](https://vercel.com/docs/functions/runtimes/python) uses Python 3.13, runtime pins, source and both model files. Rewrites send /health and /api/* to the same function. Do not set SERVE_FRONTEND on Vercel.
3. For a locked first deployment leave the three variables unset. Only deploy after authorization. Open **Firewall > Rules** and create one [fixed-window rate limit](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) matching path starting with `/api` OR equal to `/health`. Count by source IP, 60 requests per 60 seconds, deny excess requests. Publish the rule before adding the three Production variables in **Settings > Environment Variables** and redeploying the reviewed commit. Do not expose a preview with production credentials.
4. Run the acceptance checks below before sharing a URL. Pause the project if any security check fails.

## Render fallback

Use only if necessary and separately authorized. In Render choose **New > Blueprint**, connect the private repository and select `render.yaml` on main. Confirm one **Free** Docker web service, automatic deployment off and no paid resources. Supply the same three variables when prompted. The multi-stage image serves the React build and API from one origin with one Uvicorn worker. Leave the HTTP health-check field blank for TCP checks because /health requires authorization. Use the same Redis database for shared quotas during any transition. Disable unused deployments. [Free services](https://render.com/docs/free) can sleep and have cold starts. Review edge abuse protection separately before sharing.

## Acceptance checks still pending

- On clean Linux verify Python 3.13 wheel resolution, runtime-only imports, native libraries, function bundle size, packaged model checksum and load, cold-start latency, peak memory under concurrent requests and free allowances. Build the Render image separately if needed.
- Verify HTTPS, rewrites preserving the original ASGI path, no cached API responses, no public docs or model files, and 401 without an invitation on all five routes including `POST /api/classify`. Check quota exhaustion returns 429 on classification. Check direct function URLs too. Verify both live POST modes return 403 using a mock transport with outbound Gemini traffic blocked.
- Verify the real Redis script across instances, expiration, 429 limits and failure-closed behavior on a separate test configuration. Confirm edge throttling, header redaction, old deployment restrictions and code revocation.
- With synthetic input confirm offline health, Model Lab metrics, analysis, clarification, correction, export of unresolved items, print and reload. Use the README offline tests for local regression coverage. Local mocks do not establish platform behavior.
