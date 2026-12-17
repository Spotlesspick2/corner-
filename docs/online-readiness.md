# Online readiness and release gates

This is a proposal for review. The PWA has no account, upload, messaging, payments or competitive service. No new infrastructure cost has been committed. Keep practice, study, the diary and progression available locally without a login. Get approval for architectural, spending and privacy decisions before implementation.

## Possible sequence

1. Keep the training engine independent of transport. Use local timestamps for personal logs and monotonic time within a round. A seeded plan can reproduce its scheduled cues only with the same content and engine versions. Never use personal bests, wall time or camera estimates as verified results.
2. Consider opt-in private transfer first. A user would select what to transfer, preview the fields and destination, and be able to revoke access. A possible first payload is a schema version, random operation ID, content version, exercise ID, completion day and completed rounds. Keep names, age, precise times, physical measurements, pulse, diary, camera images, landmarks and voice out. Existing backup codes can contain sensitive information and are unsuitable as network payloads.
3. Keep any future queue separate from the local log. Scope it to a single account and device. Use server authentication and per-record authorisation, encrypted transport, size and type checks, duplicate operation rejection, bounded retries with backoff and deletion markers. Never replay after logout or opt-out. Resolve conflicting edits with the user. Keep deletion and export available. Test duplicate delivery, clock drift, out-of-order updates, offline changes, account switching, revocation and recovery before an opt-in trial.
4. Before social features, require age and jurisdiction review, private defaults, reporting and immediate blocking, staffed review queues, escalation paths and appeals. Do not expose a young person's location, gym, school, contact details or training times. Keep direct contact and media uploads off. Test safeguarding with synthetic accounts and review retention, moderation coverage, response targets and evidence access with qualified specialists.
5. Before competitive play, coordinate with Claude. Prototype locally with synthetic inputs under jitter, loss, reconnection and different frame rates. Evaluate server ownership of session timing, matching, legal action sequences and results. Use bounded inputs and reject duplicate or out-of-session actions. Client-side prediction may smooth presentation. The server must independently validate awards. Treat unusual pose estimates as uncertain. Do not identify players with biometric data or punish them for low frame rates. Provide accessible alternatives and a review route.

## Capacity exercise

Illustrative decimal units, before compression, request overhead, caching or retries. Assume one fresh shell download of about 8 MB per monthly user. For a hypothetical sync trial, assume 12 sessions per user per month, two requests and 2 KB retained per session, all users participating. Excludes voice, tracker, backups, video and multiplayer. Real active installations, uptake, retention and cache churn must be measured before forecasting.

| Monthly users | Shell GB per month | Sync requests per month | New stored MB per month |
| ---: | ---: | ---: | ---: |
| 100 | 0.8 | 2,400 | 2.4 |
| 1,000 | 8 | 24,000 | 24 |
| 10,000 | 80 | 240,000 | 240 |
| 100,000 | 800 | 2,400,000 | 2,400 |
| 1,000,000 | 8,000 | 24,000,000 | 24,000 |

Each full tracker pack adds about 30.6 MB and all five voice packs together add about 110 MB per download. A sync trial with a 12-month retention window at 100,000 monthly users would retain about 28.8 GB of raw records before replicas and indexes. Price requests, storage, egress, compute, backups, monitoring, support and moderation separately using current quotes before approval. Spending limits and an offline fallback are required for a pilot. No rates or free-tier entitlement have been assumed.

Peak multiplayer load requires a separate attendance model. For example, 60 two-player matches starting each minute for 10 minutes, each lasting 10 minutes, implies up to 600 simultaneous matches and 1,200 players in that window. Measure bandwidth and processing per match with a local simulator before estimating deployment costs. Validate minority device performance, failure recovery and fair cancellation before any real trial.
