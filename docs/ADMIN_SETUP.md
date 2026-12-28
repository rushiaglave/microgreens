# Setting up Supabase and the admin page

Do this once. It takes about 20 minutes. You need a Supabase account (free).

## What you get

| Address | Who uses it | What it does |
|---|---|---|
| `/` and `/shop` | Customers | Choose products and sizes, place an order. The order is saved and gets a number like PG-1001. The customer can then send it on WhatsApp. Returning customers see "Order again" and their saved address. |
| `/account` | Customers | Saved delivery details, past orders with **Order again**, and **Continue with Google** to keep them on any phone. |
| `/admin/billing` | Shop counter | **Billing**: make a shop bill, take cash/UPI, print an 80 mm receipt. `/admin` opens this. |
| `/admin/rates` | You and your family | **Today's rates**: one rate per product (per kg, piece, bunch, dozen...), used by the shop counter and the website. |
| `/admin/orders` | You and your family | Online orders: mark them packed, delivered or paid. |
| `/admin/products` | You and your family | Online sizes (500 g, 1 kg, 1 dozen...). Their prices are worked out from the rate. |
| `/admin/scale` | Shop counter | Connect the weighing scale, see exactly what it sends, adjust settings, and try the scale simulator. |
| `/admin/settings` | You and your family | Shop name, address, phone and GSTIN printed on shop bills. |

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
5. Make a fourth new query with [supabase/03_shop_billing.sql](../supabase/03_shop_billing.sql) and **Run** it. This adds shop billing and changes prices to one rate per product.
6. Make a fifth new query with [supabase/04_receipt_links.sql](../supabase/04_receipt_links.sql) and **Run** it. This adds the Google review and Instagram QR codes printed on shop bills.

Run them in this order, each once. If you already ran some, run only the ones after them.

**About rates:** step 5 works out each product's rate from its current online price (tomato 500 g at ₹35 → ₹70 per kg), so online prices stay the same. When it finishes, the SQL Editor shows a list of online prices that changed. With the current products the list is empty. Sizes that start hidden (like tomato 1 kg) get the right price as soon as you tick **On sale**.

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

## 6. Set your rates

1. Open `www.prakritigreens.com/admin` (or `http://localhost:3000/admin` with `npm run dev`) and log in. It opens **Today's rates**.
2. Type each product's rate. Press **Enter** to jump to the next product. Changed rows turn yellow and show the old rate.
3. Tick or untick:
   - **Shop**: sold at the shop counter
   - **Online**: shown on the website
   - **In stock**: untick when it runs out. Customers see "Out of stock today".
4. Click **Save all** at the bottom.
5. **+ New product** adds a product for the shop counter. It starts as shop-only. To sell it online, add a photo and sizes, then tick **Online**.

Online prices are the rate × the size, rounded to whole rupees. For example, ₹70/kg makes 500 g ₹35, and ₹550/dozen makes 6 pcs ₹275. Changes show on the website immediately. Old orders and bills keep the price they were made at, and every rate change is recorded in the `price_history` table.

**Online sizes** (`/admin/products`): set the weight in grams (or how many, for dozen/piece/tray products) of each size, tick **On sale**, and click **Save changes**. The price column shows what customers will pay.

## 7. Shop billing

Open `/admin/billing` on the shop computer (Chrome or Edge) and log in.

**Making a bill, keyboard only:**

| Key | Does |
|---|---|
| **F2** | Search products. Type a few letters, use ↑ ↓, press **Enter**. |
| **Enter** (weight box empty) | With a scale connected: adds the steady scale weight (marked ⚖ on the bill) |
| type the weight, **Enter** | Adds the item with the typed weight, in **g** or **kg** (click g/kg to switch). A typed weight always wins over the scale. |
| **F4** | Jump to the weight (or quantity) box |
| **Esc** | Cancel the item being added |
| **F8** | Hold this bill (serve the next customer); **Held** brings it back |
| **F9** or **Ctrl+Enter** | Save (and print) |
| **Enter** / **P** after saving | Next bill / print again |

- **By amount ₹:** the customer asks for ₹20 of something: type 20 there. With a scale it shows "Weigh about 571 g"; without one it fills the weight.
- **Pieces, bunches, dozens:** the box asks *How many* instead of a weight.
- **Change a line:** click it, fix the weight, press **Enter**. **×** removes it.
- **Discount:** ₹ or %, before rounding. The total is rounded to the nearest rupee and the round off is shown separately.
- **Payment:** Cash (type what you received to see the change), UPI, or Split (type the cash part; the rest is UPI).
- **Customer:** optional. Type a mobile number and a returning customer's name fills in.
- The bill on screen and held bills are kept on this computer, so a page refresh loses nothing.
- If the internet fails while saving, the bill stays on screen. Press **F9** again: it is never saved twice. (Full offline billing comes later.)

### Connecting the weighing scale

Needs **Chrome or Edge** on the shop computer, and a USB-to-RS232 cable that shows under **Ports (COM & LPT)** in Device Manager.

1. Open **Scale** (`/admin/scale`), click **Connect scale**, and pick the port (for example "USB-SERIAL CH340 (COM3)").
2. Put something on the scale. Under **Raw data**, pieces should appear, and on the right what they mean.
3. If the weight is wrong or missing, change the settings on the same page (speed, parity, separator, unit, reversed digits) and click **Save and apply**. The tips under "First time with a real scale?" say what to try. **Copy log** copies what the scale sent, to send to whoever helps you.
4. Once it works, Billing shows the live weight at the top. Next time the page opens, it reconnects by itself.

The scale weight is used only when it is **steady** and above zero. Negative, overload and old readings are refused, with a message saying what to do. If the scale shows the same weight as the last item and never went back to zero, it asks you to press Enter again. If the cable comes out, Billing says so and typed weights keep working; plug it back in and it reconnects.

No scale yet? On the Scale page, **Use simulator** pretends to be one, including other scale types, so you can practise billing.

**QR codes on the bill:** the bottom of every bill has "Review us on Google" and "Follow us on Instagram" QR codes. Set the links in **Settings → Shop details**. Instagram is filled in already. For Google, open your Google Business Profile, click **Ask for reviews**, and copy the link it shows. A link left empty is not printed.

**Bill numbers** are S-1001, S-1002… in order, even with two computers billing at the same time. In **Settings**, give each billing computer its own code (K1, K2).

**Printer setup (once):** after the first bill, the print window opens.

1. Destination: your thermal printer.
2. **More settings:** Paper size: the printer's 80 mm / receipt size. Margins: **None**. Untick **Headers and footers**.
3. Click Print. Chrome remembers these choices.

To print without the print window every time, start Chrome with `--kiosk-printing` (add it to the end of the Chrome shortcut's Target). Untick **Print the bill automatically** on the billing page if you don't want a printout for every bill.

## 8. Handle orders

Open **Online orders**. "To deliver" shows orders that are not yet delivered or cancelled.

- Change the status as you go: New → Confirmed → Packed → Out for delivery → Delivered.
- Click **Not paid** to mark an order paid.
- Tap the phone number to call, or **WhatsApp** to message the customer.
- Click **Refresh** to see new orders. The page doesn't update by itself yet.

## 9. Weekly backup

The free plan has no automatic backups. Once a week:

1. Open **Table Editor** → `orders` → **Export** → **CSV**.
2. Do the same for `order_items`, `products`, `product_variants`, `bills`, `bill_items` and `payments`.
3. Save the files in Google Drive.

## Good to know

- **Pausing:** Supabase pauses a free project after a week with almost no activity, and emails you first. Your orders and visits keep it active. If it pauses, open the project and click **Resume project**.
- **Delivery charge:** free from ₹499, otherwise ₹50. It's set in two places that must match: `constants.ts` (what the cart shows) and `place_order` in `supabase/03_shop_billing.sql` (what is saved).
- **Bills are never deleted.** A wrong bill is cancelled with a reason and left out of the daily report.
- **Spam orders:** anyone can place an order without a password, as before. Supabase limits how many silent accounts one internet connection can create per hour. If fake orders appear, tell me and we'll add a CAPTCHA.
- **Customer details:** the **Table Editor** → `customers` shows each customer's saved name, mobile and address. Customers can only see their own.
- **Changed phone without Google:** the customer's history stays in your admin page, but their new phone starts fresh. They type their details once again.
