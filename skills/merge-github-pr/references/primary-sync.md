# Synchronize the primary checkout

Use only after a confirmed merge with a known commit and permission for local synchronization.

1. Resolve canonical paths from `git rev-parse --show-toplevel` and `git worktree list --porcelain`. In a non-bare repository the first entry is primary. Stop if bare, missing or ambiguous. Verify that origin matches the merged base repository.
2. Record current and primary branch, HEAD and `git status --short --untracked-files=all`. Check operation state and ownership. Stop if the target is busy, dirty, detached, mid-operation, shared with an active task, or if main belongs to another worktree.
3. From a linked worktree, preserve it entirely. Update the primary checkout only if it is already on main. Never switch its branch from a linked session.
4. From the primary checkout itself, stay on main. A switch to main is also allowed from the exact merged local PR branch only after matching its upstream repository, branch and unchanged reviewed head SHA. Recheck ownership and cleanliness immediately before switching. Otherwise leave the branch intact.
5. Recheck that the primary checkout is clean, idle and on main. Run `git -C "$primary" pull --ff-only origin main`. Verify clean main, report its SHA and check `git -C "$primary" merge-base --is-ancestor "$merge_commit" HEAD`. Later main commits are allowed.

If any step is unsafe or fails, report the completed remote merge and pending local sync with its cause. Never stash, reset, detach, force, prune or remove work to make sync possible.
