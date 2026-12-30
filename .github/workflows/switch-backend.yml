name: Switch Backend URL

on:
  workflow_dispatch:
    inputs:
      backend_url:
        description: 'New backend URL (for example, https://your-api.onrender.com)'
        required: false
        default: 'https://examguide-cmc6.onrender.com'
        type: string
      dry_run:
        description: 'Preview changes without committing them'
        required: false
        default: false
        type: boolean

permissions:
  contents: write

concurrency:
  group: switch-backend-url
  cancel-in-progress: false

jobs:
  switch-backend:
    runs-on: ubuntu-latest
    steps:
      - name: Check out repository
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Update backend URLs
        id: update
        env:
          BACKEND_URL: ${{ inputs.backend_url }}
          DRY_RUN: ${{ inputs.dry_run }}
        run: |
          if [ "$DRY_RUN" = "true" ]; then
            if [ -n "$BACKEND_URL" ]; then node scripts/switch-api-url.mjs "$BACKEND_URL" --dry-run; else node scripts/switch-api-url.mjs --dry-run; fi
          else
            if [ -n "$BACKEND_URL" ]; then node scripts/switch-api-url.mjs "$BACKEND_URL"; else node scripts/switch-api-url.mjs; fi
          fi

      - name: Commit and push changes
        if: ${{ !inputs.dry_run }}
        run: |
          if [ -n "$(git status --porcelain)" ]; then
            git config user.name "github-actions[bot]"
            git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
            git add -A
            git commit -m "chore: switch backend API URL"
            git push
          else
            echo "No changes to commit."
          fi
