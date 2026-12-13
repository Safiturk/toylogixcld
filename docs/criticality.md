# OpenSSF criticality: measured status

This project does **not** currently have verified evidence of meeting the Claude
for Open Source program's 0.4 criticality threshold. A working installation, MIT
license, passing tests and security checks do not establish that eligibility.

## Baseline measurement

On 2026-12-13, the upstream OpenSSF Criticality Score tool v2.0.4 returned:

```json
{
  "default_score": "0.11128",
  "created_since": 0,
  "updated_since": 0,
  "contributor_count": 1,
  "org_count": 0,
  "commit_frequency": 0.04,
  "recent_release_count": 0,
  "closed_issues_count": 0,
  "updated_issues_count": 0,
  "issue_comment_frequency": 0,
  "github_mention_count": 0
}
```

This is a local tool measurement, not an OpenSSF certification or an Anthropic
eligibility decision. The tool ran with its default scoring configuration and
`-depsdev-disable`, without Google Cloud/BigQuery integration. No downstream usage
is claimed from missing data. The separate public dataset is historical; a newly
created repository should not be assumed to have a published dataset score.

The upstream scorer uses repository longevity, maintenance activity, contributor
and organization breadth, releases, issue activity and external mention signals.
It does not award criticality merely for adding security files or passing tests.
See the [upstream definition](https://github.com/ossf/criticality_score#criticality-score)
and [default weights](https://github.com/ossf/criticality_score/blob/main/config/scorer/original_pike.yml).

## Reproduce the measurement

Obtain the official tool from [OpenSSF releases](https://github.com/ossf/criticality_score/releases).
The Windows amd64 v2.0.4 archive was checked against its published SHA-256 manifest:
`6c0c4ed8b2f2f32da5837c3a428e9d1c96e026580c72e7fac70ebe98f2bef353`.
Authenticate using the tool's documented GitHub-token environment variable;
never commit or print the token. Then run:

```powershell
criticality_score.exe -depsdev-disable -format json https://github.com/Safiturk/toylogixcld
```

## Development priorities

These are real product/contribution improvements, not a way to manufacture a score:

- Add an English interface while preserving the existing Romanian workflows.
- Improve the transition from SQL Editor installations to CLI migration management.
- Expand browser-driven coverage on a disposable Supabase stack.
- Improve demo setup so new users can evaluate the application with synthetic data.

Bug reports and feature requests now have structured issue templates. Verified
releases will describe actual tested changes. Adoption and external contributions
must come from real users and independent contributors over time. Do not generate
empty commits, fake issues, repetitive releases, artificial contributors or claims
of downstream usage to satisfy a program threshold.
