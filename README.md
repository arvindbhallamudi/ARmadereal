# #MadeRealHere — AR story experience

A browser-based augmented reality experience for Capgemini's **#MadeRealHere** campaign.
People scan a QR code, the page opens on their phone, and employee stories appear as
glowing cards placed around them in the room (camera view + motion sensors). No app install.

## The journey

1. **Landing**: the ten storytellers float as a crowd of illustrated faces joined like a map, each taking a turn
   to "speak" their quote. A pulsing **+ You?** bubble sits in the middle.
2. **Add your story first**: visitors build their card (name, role, pillar, quote, illustrated look, or *Surprise me*).
   Their face pops into the middle of the crowd and lines reach out to everyone: *You're on the map.*
   Then they step in with the camera (AR) or without it. Their card appears right in front of them and glides
   out onto the path before the chapters begin. **Skip, explore the stories** goes straight in.
3. **Path of light**: ten story cards sit on a glowing path that winds around the viewer.
   Chapters follow the campaign pillars: Culture → Growth → Pride → Innovation → Purpose → Impact.
   Undiscovered stops show as small beacons; the path lights up as each chapter unlocks.
4. **Guide**: when the next story is off-screen, a "Turn left / Turn right" pill points to it (tap it to turn there).
5. **Collect**: opening a story adds it to *My collection* (kept on the device). Undiscovered people show as silhouettes.
6. **Share / save**: every story can be shared or saved as a 1080×1350 card image.
7. **Add your story**: visitors build their own card (name, role, pillar, quote, illustrated look),
   place it on their path, and save or share it with #MadeRealHere. They can edit or remove it later from the story card.
8. **Chapters**: the Chapters button in the bottom bar (and "Preview the six chapters" on the intro) opens a list of
   all six chapters with their one-liners, the people in each, and progress. Tap a reached chapter to go there.
9. **Finale**: careers link, LinkedIn hashtag, and an invitation to add your own story.

In AR mode, the half-circle button in the top bar (Clear / Soft / Focus) sets how much the camera view is tinted and blurred behind the cards.

## Story backend and admin page

Visitors' stories can be collected for approval: they wait until an admin approves them at
**`admin.html`**, then join the shared map for everyone, in their chapter. Admins can also edit,
reorder, create, reject and delete stories there. It runs on a free Supabase project;
the setup steps are in [`backend/README.md`](backend/README.md). Until it's connected, stories stay on each visitor's phone.

## Works on

- iPhone (Safari 13+) and Android (Chrome), with camera + motion sensors.
- Desktop: drag (or arrow keys) to look around; the intro shows a QR code to open it on a phone.
- Must be served over **HTTPS** (GitHub Pages is) for camera access.

## Editing the stories

Everything editable lives in **`js/stories.js`**:

- `CAMPAIGN.backend`: the Supabase project URL and public key (see backend/README.md).
- `CAMPAIGN`: landing invite line, "You're on the map" text, welcome lines, prologue lines, finale text and links, logo path, optional `submit` link for user stories.
- `CHAPTERS`: pillar titles and intro lines, in path order.
- `STORIES`: one entry per person: name, role, quote (wrap words in `*stars*` to highlight),
  `scene` (two background colours), and `look` (portrait traits, options listed in `js/avatar.js`).

No photos are used; portraits are illustrated from `look`.

## Brand files

Put the official white Capgemini logo at `assets/brand/capgemini-logo-white.svg`.
It then appears on the intro/final screens, the top bar and every card.

## QR code

Open `qr.html` on the live site to get a QR code pointing at the experience (download PNG or print).
Use `qr.html?url=https://your-final-url` to encode a different address.

## Testing shortcuts

- `index.html?skip` jumps straight into the virtual experience.

## Tech

Plain HTML/CSS/JS, no build step. [three.js](https://threejs.org) r160 and
[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) are vendored in `vendor/` (MIT).
