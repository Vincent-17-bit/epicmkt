# Supabase deploy: the two secrets

The "Deploy Supabase" workflow needs two repository secrets. Never paste their values into chat, issues or code.

## 1. Create the access token

1. Open https://supabase.com/dashboard/account/tokens
2. Choose Generate new token, name it `epicmkt-github-deploy`, and copy it once (it is not shown again).
3. The account that makes it must be an owner of the project.

## 2. Find the project reference

Open the project in the dashboard. The reference is the 20 lowercase letters after `/project/` in the address bar (also under Project Settings, General, Reference ID).

## 3. Add both in GitHub

Repository, Settings, Secrets and variables, Actions, New repository secret. Add each one:

| Name | Value |
| --- | --- |
| `SUPABASE_ACCESS_TOKEN` | the token from step 1 |
| `SUPABASE_PROJECT_REF` | the 20 letters from step 2 |

## 4. Check they work

Actions, "Deploy Supabase", Run workflow. Open the run and read the Secrets job summary: it says "Supabase deploy is set up for project ..." when both secrets are present and the token can see the project. It never prints the values.

## What the workflow does when something is missing

- On pull requests the Secrets job only warns (yellow annotation and a summary); it never blocks the pull request.
- On a manual run the Database and Edge functions jobs fail with a red "Add the SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF repository secrets first" message. Nothing is skipped quietly.
- A migration the database rejects shows as SKIPPED in the summary table and fails the run.

## When it runs

- Automatically on every push to `main` that touches `supabase/` or the workflow: the database catch-up, then the edge functions whose folder changed in that push (every function when `supabase/functions/_shared` or `supabase/config.toml` changed).
- By hand: Actions, "Deploy Supabase", Run workflow. The "Edge functions" box defaults to `seller-media-ticket seller-media3d-finalize seller-set-phone`; type any folder names under `supabase/functions/`.

Until the two secrets exist, every such push shows a red Database job that says so.

## Rotating

Generate a new token, replace the `SUPABASE_ACCESS_TOKEN` secret, then delete the old token on the Supabase tokens page.
