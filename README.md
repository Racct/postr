# Postr Open Studio

[Open the studio](https://racct.github.io/postr/) · [ChatGPT Site](https://postr-open-studio.racctteam.chatgpt.site) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md)

Write once, select your platforms, and review the post. Finish in each app or send through a publisher you control. Find the JellyJelly mini-apps under Extras. No studio account or API keys required. Bring your own media or use clips you have permission to reuse from JellyJelly. This independent toolkit does not log into JellyJelly or retrieve private content.

## Try it locally

Use Node.js 20 or newer. No package installation or build step is needed.

    git clone https://github.com/Racct/postr.git
    cd postr
    npm test
    npm start

Open http://127.0.0.1:4781 in a recent desktop browser. The package is marked private to prevent accidental npm uploads. You can fork and redistribute the source under the [MIT license](LICENSE).

## What you can do

- Trim and crop video, assemble a compilation and write timed captions. Choose a browser that supports MediaRecorder and your input codecs. Keep the tab visible while recording in real time.
- Make a track in Song Studio or mix audio files. Export your work locally.
- Write posts, prepare a crosspost job, schedule through your publisher and draft replies. Saving a draft alone never publishes.
- Compare engagement from manually entered data, divide a hypothetical tip budget and simulate trades. No money or orders move.

Saved drafts are local to your browser profile. Reattach media in the same order after reopening a project. Keep separate backups. Avoid shared devices for sensitive work.

## Publishing

For manual posting, open the selected apps from Review post. Some apps support prefilled text or links. Others require pasting the caption and attaching the original media. Checked boxes are personal progress indicators only.

For automatic delivery, expand **Send through my publisher** and provide a trusted HTTPS endpoint and short-lived publishing token. The browser sends a separate request immediately for each destination, including the scheduled time if present. Your connector must honor that time and support CORS preflight for POST, Content-Type, Authorization and Idempotency-Key on your chosen studio origin. Verify delivery with the provider. Do not also submit the same job through the CLI.

### Self-hosted queue

The public site also exports JSON. Actual delivery requires a trusted HTTPS connector that **you operate**, with your own platform permissions and account mappings. There are no bundled social accounts, OAuth service or direct platform adapters. Choose only destinations your connector supports.

1. Export a job from the crosspost tool. Keep it outside the checkout.
2. Set POSTR_WEBHOOK_URL to your connector endpoint (no embedded credentials, query or fragment). Supply POSTR_WEBHOOK_TOKEN to the worker via your secret manager. Use one private working directory per account configuration.
3. Review the normalized caption, media, schedule, platforms and connector origin. Verify your connector's account mappings separately. Copy the digest printed by the first command into the second.

       node scripts/publish.mjs /path/to/job.json
       node scripts/publish.mjs /path/to/job.json --approve DIGEST
       node scripts/publish.mjs --run

4. Schedule the last command once per minute with your scheduler, using the same working directory and environment. Jobs without a schedule are due at the next run. Stop the scheduler before removing a pending JSON file to cancel it.

### Connector contract

The worker sends one HTTPS POST per destination with a bearer token and an Idempotency-Key. The body has the same format as the export, with one platform per request.

    {"version":1,"caption":"Hello","media":"","platforms":["Threads"],"scheduledAt":null}

Authenticate requests, enforce allowed accounts, validate provider limits, deduplicate by key and return 2xx only after durable acceptance. Only accept media from trusted storage you control. Never fetch arbitrary links. Check final publication at the provider.

The local queue contains plaintext jobs. Restrict access to the operator. Anyone who can write there can authorize jobs. Identical normalized jobs for the same endpoint share one approval. Each attempt creates a claim before sending. A matching .accepted file records connector acceptance. For a claim without acceptance, check the connector and platform by key. Only if you verify no delivery occurred, stop the worker and remove that specific .claim to retry. Preserve receipts across restarts.

## Customize

Edit web/app.js for tool interfaces, web/core.js for draft logic, web/media.js for rendering and web/style.css for styling. Serve only web/ on static hosting. The web/lib folder includes reusable JellyJelly compilation, song, audio and video modules. The optional lib directory contains standalone compilation, routing and LinkedIn helpers for Node and Python audio utilities (NumPy required). See [the tests](test/studio.test.mjs) for usage examples.
