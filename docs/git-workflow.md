# Milestone Git workflow

`main` is the reviewed integration branch. Use `feat/mNN-description` from the
latest approved main, or `fix/mNN-description` for corrections. One milestone per
PR, with milestone-prefixed commits; no long-lived develop branch is needed.

Run `npm run check` and `npm run test:e2e`, update the milestone summary, review
the diff, commit, and `git push -u origin HEAD`. The `Open milestone PR` workflow
creates one draft PR per milestone branch targeting main; it preserves existing
PRs and never merges. It can also be manually dispatched on the feature branch.
Branches with no commits ahead of main are skipped successfully, including already
merged milestone branches.

Repository Settings → Actions → General must allow Actions to create PRs. The
workflow requests contents read and pull-requests write only. Repository settings
and branch protection cannot be enabled merely by committing workflows.

GitHub CLI alternative:

```sh
gh auth status
gh pr create --draft --base main --head feat/m00-project-setup --title "M00: Project setup and architecture" --body-file docs/milestones/M00.md
```

PRs created with GITHUB_TOKEN do not trigger normal pull-request workflows. CI
also runs on milestone branch pushes, producing checks for the same commit.
Use an appropriately scoped GitHub App later if PR-event checks are required.

Administrators should protect main, require human approval and the `Quality` and
`Browser smoke tests` checks, and restrict direct pushes. Verify these settings
with repository-level access. A maintainer merges manually after review. M01 must
wait for explicit M00 approval.
