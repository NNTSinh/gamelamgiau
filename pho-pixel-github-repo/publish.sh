#!/usr/bin/env bash
# Usage: ./publish.sh <ten-repo>      (can: git + GitHub CLI `gh auth login` da dang nhap)
set -e
REPO="${1:-pho-pixel-cho-de-nang}"
git init -b main
git add -A
git commit -m "Pho Pixel - Cho De Nang: scrolling street map"
gh repo create "$REPO" --public --source=. --push
gh api -X POST "repos/{owner}/$REPO/pages" -f "source[branch]=main" -f "source[path]=/" || true
echo "Game se co mat sau ~1 phut tai: https://$(gh api user -q .login).github.io/$REPO/"
