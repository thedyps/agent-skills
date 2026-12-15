# Publish a blocker comment

Use only for a blocked merge with explicit comment permission. Keep review-only and readiness-only results private.

- Recheck the exact PR URL, head and state. Stop if merged or changed. Inspect existing comments for equivalent findings at that SHA.
- Draft one Korean summary unless another language was requested. Include 병합 불가 or 병합 보류, head SHA, review scope, findings with severity, file and line, evidence, impact and minimum fix. List check names, links and results. Distinguish pending, skipped and unperformed work.
- Remove secrets, machine paths and private logs. Write the exact Markdown to a temporary UTF-8 file outside the repository. Use `gh pr comment "$url" --body-file "$comment_file"` and retain the returned URL.
- On uncertain delivery, look for the comment before retrying. Never overwrite unrelated comments or submit a formal review. Report the URL or return the draft and failure reason privately.
