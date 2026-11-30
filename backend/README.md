# Story backend: collect visitors' stories and approve them

Visitors' stories are sent to a small database. They stay **waiting** until an admin approves them
on the **admin page** (`admin.html`). Then they appear on the shared map for everyone, in their chapter.
Without the backend, everything still works, but stories stay on each visitor's own phone.

The backend is a free [Supabase](https://supabase.com) project. Setup takes about 10 minutes.

## 1. Create the project

1. Sign up at supabase.com and click **New project**. Pick any name (e.g. `maderealhere`), a strong
   database password (you won't need it day to day), and a region close to your visitors.
2. Wait a minute for it to start.

## 2. Create the tables and rules

1. Open **SQL Editor** → **New query**.
2. Paste the whole of [`schema.sql`](schema.sql) and click **Run**.
   This creates the stories table, the security rules, and adds the ten campaign stories (already approved).
   You can run it again later; it won't duplicate anything.

## 3. Create your admin login

1. Open **Authentication** → **Users** → **Add user** → **Create new user**.
2. Enter the **email** (this is your username) and a **password**, tick **Auto Confirm User**, and create it.
3. Back in **SQL Editor**, make that user an admin (use the same email):

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'you@yourcompany.com';
   ```

   Repeat steps 1–3 for anyone else who should approve stories. To remove someone:
   `delete from public.admins where user_id = (select id from auth.users where email = 'them@yourcompany.com');`

4. Recommended: **Authentication** → **Sign In / Providers** → turn off **Allow new users to sign up**.
   (Even if someone signs up, they can't see or change anything unless they're on the admin list.)

## 4. Connect the website

1. Open **Project Settings** → **API** (or **Data API** / **API Keys**). Copy the **Project URL** and the
   **anon public** key.
2. Put them in `js/stories.js`:

   ```js
   backend: { url: "https://YOUR-PROJECT.supabase.co", anonKey: "eyJ..." },
   ```

   The anon key is designed to be public. The rules from step 2 only let it read approved stories
   and send in new ones. Never put the **service_role** key on the website.
3. Commit the change. Once GitHub Pages updates, open `admin.html` on the live site and sign in.

## How it behaves

| Who | Can do |
| --- | --- |
| Visitors | See approved stories. Send in a story (it waits for approval). Change or withdraw their own story from the same phone; a change sends it back for approval. |
| Admins | Sign in at `admin.html`. See every story, approve, reject, take off the map, edit any story (text, chapter, order, portrait, colours), create new ones, delete. |

- A new or edited visitor story is never public until an admin approves it. The database enforces this, not the page.
- Each visitor's phone keeps a secret key for its own story. Nobody else can change it.
- If the backend can't be reached, the map falls back to the ten stories in `js/stories.js`.
- The ten campaign stories now live in the database too. Edit them on the admin page; `js/stories.js` is only the fallback.
