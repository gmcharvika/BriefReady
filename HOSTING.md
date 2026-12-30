# BriefReady private demo runbook

## Stage 23 | Independent V2 release

Only use the personal Hobby project **briefready-charv-v2** for V2.
Never promote, alias or deploy V2 to briefready-charv-preview. The Stage 19B
section below describes V1 only. Its Redis, deployment and environment stay
separate. The stable source tag is briefready-v1-stable at 6f67ddb.

### Release identifiers

- V2 domain reserved for promotion: https://briefready-charv-v2.vercel.app/
- V2 project `prj_0m4Tx5lOXDTVWmokIVhS8psn6Kdk`, Mumbai deployment
  `dpl_7rAJW1hroGAr2Fhg12rLzh3MPHm4`, application source `d53395e`.
- V1 https://briefready-charv-preview.vercel.app/ remains on
  `dpl_BHS7Es8HPdNmFU55oFptLbT32Bsz`. This is a separate site, never a
  deployment target for V2. The fallback for reviewers is to use that URL.
- [Classroom rehearsal](STAGE21A_DEMO.md) describes the offline route.
  Its Stage 21A hosting notes predate this independent release.

### Administrator controls

Open [V2 environment variables](https://vercel.com/gmcharvikas-projects/briefready-charv-v2/settings/environment-variables).
Choose Production. Change LIVE_GEMINI_ENABLED to false to turn Live AI off
or true to enable it with the existing sensitive GEMINI_API_KEY. Keep
DEMO_MODE=true so the default remains offline. No VITE_ credentials.
The backend defaults to gemini-3.5-flash-lite. Verify the exact key's project
is still Free Tier before enabling. Never link billing.

Set LIVE_GLOBAL_PER_DAY to a positive integer (initially 10). The minute
settings are LIVE_LIMIT_PER_MIN=1 per network and LIVE_GLOBAL_PER_MIN=2.
Save changes, then in V2 Deployments redeploy the verified V2 production
source with the updated settings. Check /health and reload the dropdown.
Environment edits do not change existing deployments. Old deployment URLs
must remain protected. For emergency revocation, revoke the key at Google.

BRIEFREADY_PUBLIC=1 and BRIEFREADY_REDIS_FREE=1 require Vercel production,
the exact V2 system project ID and its edge address. This mode uses no Redis.
Limits are per warm process, reset on restart and multiply across instances.
The day window is 24 hours from first use. They are **not shared quotas**.
Google's provider limits still apply. No anonymous admin controls exist.
Leaving the flag unset restores fail-closed Redis requirements. Only do that
with separately authorized V2 Redis credentials, never V1's.

### Packaging and rollback

Use an isolated copy of the tracked runtime files only, including both worked
JSON examples, frontend sources and manifests, Python package and entry point,
model and metadata, evaluation JSON and .python-version. Use requirements-runtime.txt
as requirements.txt in that copy. Set installCommand to an empty string,
regions to ["bom1"] and exclude .venv and node_modules from the function.
Verify the project ID before deploying. Stage with `vercel --prod --skip-domain`,
check the protected deployment, then promote only that V2 deployment.
Keep Standard Protection for deployment URLs. For rollback use a previously
verified **V2** deployment in this project. For the first release there is no
earlier V2 build. Disable Live AI and redeploy if needed or withdraw only
the V2 alias and direct reviewers to the existing V1 URL.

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
