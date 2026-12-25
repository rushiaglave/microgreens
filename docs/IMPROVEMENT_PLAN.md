# Prakriti Greens: Improvement Plan

Last updated: 24 December 2026
Status: in progress. The ordering fixes and the Supabase admin page are built (branch `admin-supabase`); Supabase still needs to be set up.

## 1. Summary

Prakriti Greens sells vegetables, fruits, dry fruits and microgreens online. Customers fill a cart on the website and send the order on WhatsApp.

The catalogue, mobile layout and checkout form are a good base. Before taking real orders on the new version, we need to fix pack prices, remove the admin PINs from the code, and save every order in a database.

**Do not deploy or push the current local version until Step 1 is finished.** The live site is still an older version.

## 2. How it works today

| Part | Today |
|---|---|
| Website | React, TypeScript and Vite, with no server |
| Hosting | Vercel free (Hobby) plan, www.prakritigreens.com |
| Products and prices | Written in `constants.ts`; every change needs a new deployment |
| Orders | WhatsApp message only; no saved record |
| Delivery charge | ₹50, free from ₹499 |
| Payment | No payment step on the website |

## 3. Problems to fix

### Critical: before the next deployment

| # | Problem | Effect | Where |
|---|---|---|---|
| 1 | Pack size does not change the price (tomato is ₹35 for both 500g and 2kg) | Loss on every large pack | `constants.ts`, `components/ProductCard.tsx`, `components/CartDrawer.tsx` |
| 2 | Some default sizes do not match the price (potato is priced for 1kg, but 500g is selected first) | Wrong price shown | `constants.ts` |
| 3 | The cart cannot hold two sizes of one product, and changing the size after adding has no effect | Wrong orders | `App.tsx`, `components/ProductCard.tsx` |
| 4 | Admin names and PINs are in the website code | Anyone can read them and use Admin Mode | `constants.ts` |

The PINs must be treated as unsafe. Do not reuse them in the new admin login.

### High: needed for real orders

| # | Problem | Effect | Where |
|---|---|---|---|
| 5 | An order exists only if the customer presses Send in WhatsApp | Lost orders, no sales history | `components/CartDrawer.tsx` |
| 6 | The customer's phone number is optional | Delivery person may be unable to call | `components/CartDrawer.tsx` |
| 7 | Pincode is pre-filled as 411001 and the area check is switched off | Orders from places we cannot serve | `App.tsx`, `components/Navbar.tsx` |
| 8 | Refreshing the page empties the cart | Lost sales | `App.tsx` |
| 9 | `/shop` gives a 404 when opened directly on the live site | Broken shared links | Hosting settings |

### Medium: quality and trust

| # | Problem | Where |
|---|---|---|
| 10 | Login accepts any 10-digit number and does nothing useful | `components/Navbar.tsx` |
| 11 | "View all" links do not open a category | `components/Products.tsx` |
| 12 | Images total 26 MB; some are about 2 MB each | `public/` |
| 13 | No `sitemap.xml` or `robots.txt` for Google | `public/` |
| 14 | Admin order message uses a `role` field that does not exist, so it prints "undefined" | `components/CartDrawer.tsx` |
| 15 | Weekly box details differ: pea and sunflower are offered as living trays but sold only as cut packs | `components/SubscriptionStrip.tsx` |

## 4. Business improvements

Large apps win on speed and range. Prakriti Greens can win on **freshness, trust and regular weekly orders**.

1. **Serve a small area well.** Start with a few pincodes or housing societies and fixed delivery slots. Example: order by 8 pm, receive it the next day between 7 and 10 am.
2. **Harvest or buy after orders close.** This reduces waste and keeps produce fresh.
3. **Build weekly subscriptions** for vegetables, fruits and microgreens.
4. **Check the ₹499 weekly microgreens box.** Its items cost about ₹710 to ₹800 separately, and delivery is free. Compare the price with the real cost.
5. **Make reordering easy** with "repeat last order", Marathi and Hindi, and search for local names such as kanda, onion and कांदा.
6. **Update price and stock daily.** Seasonal items must be hidden out of season. Mango shows as in stock in December.
7. **Publish only claims we can prove.** This covers "100% pesticide-free", "laboratory tested", "GI certified", health claims such as "anti-diabetic", the 4.9 rating and the customer reviews. Remove or replace anything without evidence.
8. **Check FSSAI registration.** An [FSSAI document](https://foscos.fssai.gov.in/assets/docs/Revised_2ndApril2026KindofBusinessEligibility.pdf) lists basic registration at ₹100 for turnover up to ₹1.5 crore. Confirm what applies to us on the FoSCoS portal.

## 5. Recommended setup

WhatsApp stays for talking to customers, but the order is saved first.

```text
Customer places order
        |
Order is checked and saved, and gets an order number
        |
        +--> Owner gets an alert
        +--> Admin page: New > Confirmed > Packed > Out for delivery > Delivered
        +--> Customer can send the order number on WhatsApp
```

| Need | Choice | Cost to start | Important limit |
|---|---|---|---|
| Database and admin login | Supabase Free | ₹0 | 500 MB database; [pauses after 1 week without activity](https://supabase.com/pricing) |
| Hosting | Cloudflare | ₹0 | [Static files are free and unlimited](https://developers.cloudflare.com/workers/platform/pricing/); server code has a limit of 100,000 requests a day |
| Payment | Cash or UPI QR on delivery | ₹0 | Payment must be checked by hand |
| Customer chat | WhatsApp, as now | ₹0 | Messages are sent by hand |

**Why leave Vercel:** its [terms](https://vercel.com/legal/terms) allow the free plan only for personal or non-commercial use. The domain stays the same after the move.

### Information to store

- **Products:** name, local names, category, photo, available or not
- **Pack sizes:** product, size, price, stock
- **Orders:** order number, customer name, phone, address, pincode, slot, total, payment status, order status
- **Order items:** product, size, quantity, price at the time of order
- **Delivery areas:** pincode, delivery charge, active or not

### Safety rules

- The server calculates the final total. It never trusts a price sent by the browser.
- Only logged-in admins can see orders or change products.
- Customers cannot read other customers' orders.
- No passwords, PINs or secret keys in the website code or Git.
- Export a database backup every week.

## 6. Step-by-step plan

### Step 1: Make ordering correct
- [x] Give every pack size its own price
- [x] Allow different sizes of the same product in the cart
- [ ] Keep the cart after a page refresh
- [x] Require a valid 10-digit phone number
- [ ] Accept only pincodes we deliver to (format is checked; the delivery area list is still needed)
- [x] Remove Admin Mode and the PINs
- [ ] Remove the fake customer login
- [ ] Remove claims and reviews we cannot prove

**Done when:** a test order shows the correct size, price, total, phone and pincode, and the built website contains no PINs.

### Step 2: Make the site fast and easy to find
- [ ] Compress and resize images
- [ ] Fix `/shop` and "View all"
- [ ] Add `sitemap.xml`, `robots.txt` and sharing previews
- [ ] Set up a Google Business Profile

**Done when:** all links open directly and no product image is larger than about 150 KB.

### Step 3: Save and manage orders
- [x] Create the database and its access rules (`supabase/schema.sql`)
- [x] Save orders and give each an order number
- [x] Add a secure admin page for orders, prices and stock (`/admin`, see `docs/ADMIN_SETUP.md`)
- [ ] Send the owner an alert for each new order

**Done when:** an order appears on the admin page even if the customer never opens WhatsApp.

### Step 4: Move hosting
- [ ] Deploy to Cloudflare and test on a temporary address
- [ ] Point the domain to Cloudflare
- [ ] Keep Vercel available until the new site is checked

**Done when:** www.prakritigreens.com runs from Cloudflare and a full test order works.

### Step 5: Grow repeat orders
- [ ] Delivery slots and order closing time
- [ ] Repeat last order
- [ ] Weekly subscriptions
- [ ] Marathi and Hindi
- [ ] Online payment, when order volume justifies the fees

## 7. What to measure each week

- Number of orders and average order value
- Customers who ordered again
- Orders delivered on time
- Complaints, replacements and refunds
- Produce wasted (kg or ₹)
- Profit per order after produce, packing and delivery

## 8. Decisions needed

| # | Question | Needed for | Answer |
|---|---|---|---|
| 1 | Which pincodes can we deliver to, and who delivers? | Step 1 | |
| 2 | What is the price of each pack size? Is 1kg double 500g, or discounted? | Step 1 | |
| 3 | Are the reviews, the 4.9 rating and the lab-test claim real? | Step 1 | |
| 4 | Which products do we grow, and which do we buy? | Step 1 | |
| 5 | How many orders do we get each week, and what is the usual amount? | Step 3 | |
| 6 | Who needs admin access? | Step 3 | |
| 7 | What are the delivery slots and the order closing time? | Step 5 | |
