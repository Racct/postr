# Postr Open Studio

[Open the studio](https://racct.github.io/postr/) · [ChatGPT Site](https://postr-open-studio.racctteam.chatgpt.site) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md)

## Prepare and share without an account

Open [Postr](https://racct.github.io/postr/), choose any combination of Instagram, TikTok, YouTube, Facebook, Threads, LinkedIn and X, then add a caption, a public HTTPS link or an original file. You can write a different caption for each app. **Review post** shows the exact text and the next step for each destination. Verify the account and audience before posting.

Use device sharing where available. An app can ignore the attached text, so check it before you publish. Browser links can pass text or a URL but cannot attach your file. Upload the original inside the destination app and use the copy button to paste the missing text. A platform link or share sheet cannot confirm publication.

**Save draft** stores your text, link and selected platforms in this browser. Use **My drafts** to reopen or delete a draft. Reselect the original file when you reopen it. **Save destinations** remembers only the platform names. **Forget choices** clears that preference and leaves saved drafts intact.

## Install Postr and edit offline

Open the editor online and choose **Install Postr** if offered. On iPhone or iPad, use **Add to Home Screen** from the browser’s Share menu. Open the installed app online at least once. The offline copy includes the editor and its local tools. Posting, sign-in and account history need a connection. Browser storage is local and can be cleared by your device. Keep a separate copy of important work.

## Connect a creator account

[Connections and schedules](https://rtdashin.web.app/postr) uses phone verification. Link your JellyJelly profile and check setup for Instagram, YouTube, Facebook and TikTok. New creators can request access. Requests do not enable delivery. Each account needs provider approval, a matching worker, consent and an approved schedule. Use [Posting history](https://rtdashin.web.app/postr#postr-activity) to check receipts for your account. Threads, LinkedIn and X also have manual sharing in the public editor. The optional self-hosted queue below is separate.

Use Extras without an account to edit media locally. Only use content you have permission to share.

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
- Split long posts and draft replies. Local projects never publish.
- Compare engagement from manually entered data, divide a hypothetical tip budget and simulate trades. The local calculator never moves funds. Live campaign controls are restricted to authorized operators in the hosted workspace.

Saved drafts are local to your browser profile. Reattach media in the same order after reopening a project. Keep separate backups. Avoid shared devices for sensitive work.

## Publishing

Use History in the hosted workspace to check recent delivery receipts and connected accounts. The site does not require installing the queue below.

### Optional self-hosted queue

To run your own separate delivery service, provide an authenticated HTTPS connector that supports your target platforms. Keep credentials outside this repository.

1. Create a JSON job using the example under Connector contract. Keep it outside the checkout.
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

Edit web/app.js for tool interfaces, web/core.js for draft logic, web/media.js for rendering and web/style.css for styling. Serve only web/ on static hosting. When changing the web files, update the file list and bump the cache version in web/offline.js so offline users receive a complete copy. The web/lib folder includes reusable JellyJelly compilation, song, audio and video modules. The optional lib directory contains standalone compilation, routing and LinkedIn helpers for Node and Python audio utilities (NumPy required). See [the tests](test/studio.test.mjs) for usage examples.
