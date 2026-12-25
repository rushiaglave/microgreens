# Setting up Supabase and the admin page

Do this once. It takes about 20 minutes. You need a Supabase account (free).

## What you get

| Address | Who uses it | What it does |
|---|---|---|
| `/` and `/shop` | Customers | Choose products and sizes, place an order. The order is saved and gets a number like PG-1001. The customer can then send it on WhatsApp. Returning customers see "Order again" and their saved address. |
| `/account` | Customers | Saved delivery details, past orders with **Order again**, and **Continue with Google** to keep them on any phone. |
| `/admin` | You and your family | Log in, change prices and sizes, mark products out of stock, see orders and mark them packed, delivered or paid. |

While the coming soon redirect in `vercel.json` is on, customers see the coming soon page, but `/admin` still works, so you can set prices before launch.

## 1. Create the Supabase project

1. Go to supabase.com and sign in.
2. Click **New project**.
3. Name: `prakriti-greens`. Region: **South Asia (Mumbai)**, the closest to your customers.
4. Choose a strong database password and save it somewhere safe.
5. Wait until the project is ready (1–2 minutes).

## 2. Create the tables

1. In the project, open **SQL Editor** → **New query**.
2. Open [supabase/schema.sql](../supabase/schema.sql), copy everything, paste it in and click **Run**. It should say "Success".
3. Make another new query with [supabase/seed.sql](../supabase/seed.sql) and **Run** it. This adds your 35 products.
4. Make a third new query with [supabase/02_customer_accounts.sql](../supabase/02_customer_accounts.sql) and **Run** it. This saves customers' details and order history.

Run them in this order, each once. If you already ran the first two, just run the third.

**About prices:** only the size that had a real price on the old site is on sale. For example, tomato 500g is ₹35, while tomato 1kg and 2kg start hidden with no price. Set those prices in the admin page (step 6). Nothing is sold at a wrong price meanwhile.

## 3. Customer login settings

Customers never make a password. Their first order creates a silent account on their phone, and they can add Google to keep it on any phone.

### 3a. Allow silent accounts

1. Open **Authentication** → **Sign In / Providers** (the name can differ slightly).
2. Keep **Allow new users to sign up** **on**. Customers need it, and it can't give anyone admin access, because only people in the `admins` table can change anything.
3. Turn **on** **Allow anonymous sign-ins**.
4. Turn **on** **Allow manual linking**. This lets a customer attach Google without losing their orders.
5. Click **Save**.

### 3b. Website addresses

1. Open **Authentication** → **URL Configuration**.
2. **Site URL:** `https://www.prakritigreens.com`
3. Under **Redirect URLs**, add both:
   - `https://www.prakritigreens.com/**`
   - `http://localhost:3000/**`

### 3c. Google sign-in (one time, about 15 minutes)

1. In Supabase, open **Authentication** → **Sign In / Providers** → **Google**. Copy the **Callback URL** shown there. It looks like `https://abcd1234.supabase.co/auth/v1/callback`.
2. Go to console.cloud.google.com and sign in with the business's Google account.
3. Create a project called `Prakriti Greens`.
4. Open **APIs & Services** → **OAuth consent screen** (or **Google Auth Platform**):
   - App name: `Prakriti Greens`, with your support email.
   - Audience: **External**.
   - When asked, publish the app (**In production**), so any customer can use it.
5. Open **Credentials** → **Create credentials** → **OAuth client ID**:
   - Type: **Web application**
   - **Authorized JavaScript origins:** `https://www.prakritigreens.com` and `http://localhost:3000`
   - **Authorized redirect URIs:** the Callback URL from step 1
6. Copy the **Client ID** and **Client secret**.
7. Back in Supabase → **Google**: turn it on, paste both, and click **Save**.

Until Google is set up, everything else still works. Only the **Continue with Google** button shows an error.

## 4. Create the admin logins

Admins log in at `/admin` with email and password, separately from customers.

For each person who needs the admin page:

1. Open **Authentication** → **Users** → **Add user** → **Create new user**.
2. Enter their email and a strong password, and tick **Auto confirm user**.
3. Open **SQL Editor** and run this, with their email and name:

```sql
insert into public.admins (user_id, name)
select id, 'Rushikesh' from auth.users where email = 'their-email@example.com';
```

To remove someone's access later:

```sql
delete from public.admins
where user_id = (select id from auth.users where email = 'their-email@example.com');
```

## 5. Connect the website

1. In Supabase, open **Project Settings** → **API Keys** (or **Data API**). Copy:
   - the **Project URL** (looks like `https://abcd1234.supabase.co`)
   - the **anon / publishable** key. It is safe to put on the website. Never use the **service_role / secret** key there.
2. On your computer, add two lines to the `.env.local` file in the project folder:

```text
VITE_SUPABASE_URL=https://abcd1234.supabase.co
VITE_SUPABASE_ANON_KEY=paste-the-anon-key-here
```

3. On Vercel, open your project → **Settings** → **Environment Variables**, add the same two names and values, then redeploy.

## 6. Set your prices

1. Open `www.prakritigreens.com/admin` (or `http://localhost:3000/admin` with `npm run dev`).
2. Log in.
3. For each product:
   - type the price next to each size you sell
   - tick **On sale** for the sizes customers should see
   - use **+ Add size** for a new size, and **Remove** for one you don't sell
   - click **Save changes**
4. Untick **In stock** when a product runs out. Customers see "Out of stock today".

Prices change on the shop immediately. Old orders keep the price they were placed at.

## 7. Handle orders

Open the **Orders** tab. "To deliver" shows orders that are not yet delivered or cancelled.

- Change the status as you go: New → Confirmed → Packed → Out for delivery → Delivered.
- Click **Not paid** to mark an order paid.
- Tap the phone number to call, or **WhatsApp** to message the customer.
- Click **Refresh** to see new orders. The page doesn't update by itself yet.

## 8. Weekly backup

The free plan has no automatic backups. Once a week:

1. Open **Table Editor** → `orders` → **Export** → **CSV**.
2. Do the same for `order_items`, `products` and `product_variants`.
3. Save the files in Google Drive.

## Good to know

- **Pausing:** Supabase pauses a free project after a week with almost no activity, and emails you first. Your orders and visits keep it active. If it pauses, open the project and click **Resume project**.
- **Delivery charge:** free from ₹499, otherwise ₹50. It's set in two places that must match: `constants.ts` (what the cart shows) and `place_order` in `supabase/schema.sql` (what is saved).
- **Spam orders:** anyone can place an order without a password, as before. Supabase limits how many silent accounts one internet connection can create per hour. If fake orders appear, tell me and we'll add a CAPTCHA.
- **Customer details:** the **Table Editor** → `customers` shows each customer's saved name, mobile and address. Customers can only see their own.
- **Changed phone without Google:** the customer's history stays in your admin page, but their new phone starts fresh. They type their details once again.
