# WhatsLandlord SaaS Plans, Strict Limits & US-Timezone Overage Billing Specification

> **Status:** Ready for Implementation (Waiting for Final Sign-Off)  
> **Scope:** `whatslandlord-backend` + `Frontend` (Web) + `app` (Mobile iOS/Android)  
> **Non-Regression Rule:** Reports, General Ledger / Accounting, Tenant Rent Invoices, Tenant Payments, Dashboard Metrics, Inactive Tenants Menu, Tenants, Owners, Maintenance, Communication, and Auth remain **100% untouched**.

---

## 1. Final Plan Matrix (Dynamic via `SaaSPlan` Table)

| Plan | Monthly Price | Yearly Price | Max Properties | Max Units | Overage / Rules |
|---|---|---|---|---|---|
| **Free Trial** | `$0` (14 Days) | — | **10** | **10** | No Credit Card Needed. Prevents Trial → Tier 1 downgrade conflict. |
| **Tier 1** (*Small Portfolios*) | **$15 / mo** | **$120 / yr** (`$10/mo`, Save 33%) | **10** | **10** | Strict block on 11th Property or 11th Unit (`403 PLAN_LIMIT_EXCEEDED`). |
| **Tier 2** (*Growing Portfolios*) | **$25 / mo** | **$180 / yr** (`$15/mo`, Save 40%) | **50** | **50** | Label updated to **Properties** (consistent across Web & Mobile). Strict block on 51st. |
| **Tier 3** (*Large Portfolios*) | **$50 / mo** | **$360 / yr** (`$30/mo`, Save 40%) | **100** | **100** | Label updated to **Properties**. Strict block on 101st. |
| **Tier 4** (*Enterprise*) | **$75 / mo** base | **$600 / yr** (`$50/mo` min) | **Unlimited** | **100 included** | **101+ units allowed** (`+$0.50/mo` per unit above 100). Monthly renewal = `$75 + overage`; Yearly = monthly `overage` only. |

- **Existing Companies:** Currently active companies in DB stay untouched on their existing subscriptions until they renew or upgrade.
- **Dynamic Sync Everywhere:** Landing Page (`GET /auth/plans`), Manager Billing (`/admin/billing` + Mobile `CompanySettingsScreen`), Upgrade Modals, and Super Admin Plans (`SubscriptionPlansPage` + Mobile `SubscriptionsScreen`) all read live prices, yearly prices, overage rates, and limits from `SaaSPlan` in MySQL.

---

## 2. Strict Counting & Zero-Bypass Rules (Rule A — Strict)

### 2.1 How Active Properties & Units Are Counted
- **Properties (`currentProperties`):**
  - Counted: `Active`, `Draft`, `Under Review`, `Archived` (`status NOT IN ['Inactive', 'Deleted']`).
  - Excluded: `Inactive` and `Deleted` (Restore Bin) properties.
- **Units (`currentUnits`):**
  - Counted: All non-deleted units belonging to counted properties (`Occupied`, `Vacant`, `Reserved`, `UnderMaintenance`, `Vacant_Needs_Preparation`).
  - Excluded: Units in `restore_bin` (`getSoftDeletedSets`), and units whose parent property is `Inactive` or `Deleted`.
  - *(Note: `Unit` has no `Inactive` status in Prisma `UnitStatus` enum; deleted units are tracked via `restore_bin`.)*
- **Company-Wide Totals:** `maxProperties` and `maxUnits` are checked independently across the entire company (e.g., 2 properties totaling 10 units on Tier 1 blocks the 11th unit across either property).
- **Inactive Tenants:** Completely unaffected (plans limit only Properties and Units, never Tenants).

### 2.2 Zero-Partial-Write & Zero-Bypass Enforcement
Every mutation path checks the limit **before any DB insert/update**:
1. **Create Property (`property.service.ts`):** Checks `currentProperties + 1 > maxProperties`.
2. **Bulk Import Properties (`property.service.ts`):** Checks `currentProperties + importCount > maxProperties` upfront.
3. **Edit Property Status (`property.service.ts`):** If a property is transitioning from `Inactive` or `Deleted` → active/draft (`Active`, `Draft`, `Under Review`, `Archived`), checks `currentProperties + 1 > maxProperties`.
4. **Create Unit / Create Occupied Unit (`unit.controller.ts`):** Checks `currentUnits + 1 > maxUnits`.
5. **Multi-Unit Batch Pre-Check (`POST /units/check-limit`):** Called by Web `NewUnitPage.tsx` (and Mobile batch create) **before** creating any unit in a batch loop, checking `currentUnits + batchCount > maxUnits`. Eliminates the partial-add bug where units 9 & 10 saved before unit 11 failed!
6. **Bulk Import Units (`unit.controller.ts`):** Checks `currentUnits + units.length > maxUnits` upfront.
7. **Restore Bin (`restoreBin.controller.ts`):** Restoring a `Property` or `Unit` checks `currentProperties + 1 > maxProperties` or `currentUnits + 1 > maxUnits`. At `10/10`, restore is blocked with `403 PLAN_LIMIT_EXCEEDED`.

---

## 3. Tier 4 US-Timezone (`America/New_York`) Overage Billing Cron

Runs daily inside `server.ts` alongside the existing US Eastern Time cron (`timezone: 'America/New_York'`, using `getNewYorkDateStr()` / `getNewYorkDate()` from `billingAutomation.service.ts`).  
Existing `generateAutoInvoices()` and `generateAutoLateFees()` for tenant rent are **not modified**; Tier 4 SaaS billing runs in an isolated, idempotent service (`processTier4SaaSBilling()`).

### 3.1 How Billing Cycles & Amounts Work
- **Tier 4 Monthly (`$75/mo` base):**
  - When `planEndsAt` (30-day cycle in `America/New_York`) is reached:
    - Computes live `extraUnits = Math.max(0, currentActiveUnits - 100)`.
    - Overage = `Math.round(extraUnits * overageRate * 100) / 100` (where `overageRate = 0.50`).
    - Generates **one combined** `Pending` `SaaSInvoice` for **`$75 + overage`** (never splits into two separate invoices).
- **Tier 4 Yearly (`$600/yr` base already paid):**
  - Base `$50/mo × 12 = $600` is covered for 365 days.
  - Every 30-day NY billing anchor after upgrade/signup (`cycleIndex = 1..11`):
    - Computes live `extraUnits = Math.max(0, currentActiveUnits - 100)`.
    - **If `extraUnits === 0`:** Creates **nothing** (`$0`, no invoice).
    - **If `extraUnits > 0`:** Generates a `Pending` `SaaSInvoice` for **only `extraUnits × $0.50`** (e.g., 101 units → `$0.50`, 102 units → `$1.00`).
  - At day 365 (`planEndsAt`), annual renewal includes `$600` (+ any final month's overage if applicable).

### 3.2 All 7 Edge-Case Protections (Zero Bugs / Zero Double Billing)
1. **Repeated Cron / Server Restart Idempotency:**
   - Every generated cycle invoice gets a deterministic unique key stored in `SaaSInvoice.transactionId`, e.g.:
     - Monthly combined: `T4-M-<companyId>-<YYYY-MM-DD>`
     - Yearly overage: `T4-Y-OVG-<companyId>-<YYYY-MM-DD>`
   - Before creation, queries existing invoice with that `transactionId` (plus in-process lock). Re-running cron multiple times on the same day or after restarts **never creates duplicate invoices**.
2. **Unit Deleted Before Cycle ("hat jaane par count na ho"):**
   - Uses **live active unit snapshot** (`currentActiveUnits`), never an incremental `+1` counter.
   - If a user adds 105 units and deletes 5 before the billing date (`100` left), `extraUnits = 0` → **`$0` billed**.
   - Additionally, whenever an unpaid `Pending` overage invoice is viewed or opened for payment on `/admin/billing` (or refreshed by cron), its pending amount syncs to live `extraUnits` — and if the user reduced units back to `<= 100` before paying, the unpaid `Pending` overage invoice is automatically voided/cancelled (`$0`). *(Paid historical invoices are immutable.)*
3. **Unit Deleted & Re-Created / Restored ("re-create par double count na ho"):**
   - At `102` active units (`$1.00`), deleting 1 (`101`) and adding/restoring 1 (`102`) still evaluates `102 - 100 = 2` → `$1.00`, **never** `3`.
4. **US Timezone & Daylight Saving Safety:**
   - Uses `timezone: 'America/New_York'` and `getNewYorkDateStr()` (`en-CA` `YYYY-MM-DD` formatting), preventing UTC/IST date skew around midnight.
5. **Mid-Cycle Upgrade to Tier 4:**
   - Upgrading from Trial/Tier 1/2/3 to Tier 4 resets the NY billing anchor to the upgrade date (`now`), so prior days on lower tiers never generate back-dated overage.
6. **Cents Floating-Point Precision:**
   - Exact rounding (`Math.round(extraUnits * 0.5 * 100) / 100`) prevents JS float errors (e.g. `$1.50`, not `$1.50000000002`).
7. **Concurrent Cron Execution Guard:**
   - Module-level boolean mutex ensures if a run is still executing, overlapping triggers exit immediately.

---

## 4. End-to-End Payment & Limit Popup Flow (Web + Mobile)

1. **Limit Hit (Property / Unit / Batch / Restore):**
   - Backend rejects **before** writing any record (`403 PLAN_LIMIT_EXCEEDED`).
   - Web (`PlanLimitReachedModal`, `z-[99999]`) and Mobile (`PropertiesScreen` safe modal switching without iOS nested-modal hiding) display:
     - Active Tier name + current usage (e.g., `10 / 10 Properties`)
     - **Close / Cancel** button
     - **Upgrade Plan** button
   - Background form inputs stay intact (not cleared).
2. **Upgrade Selection + Authorize.Net Accept Hosted:**
   - Clicking **Upgrade Plan** opens Tier selection (`Tier 1`–`Tier 4` filtered/highlighted with **Monthly / Yearly** toggle and live DB prices) — identical checkout UX to the Landing Page.
   - Selecting a Tier and clicking **Proceed to Pay** opens **Authorize.Net Accept Hosted** (`AcceptHostedModal` on Web, Accept Hosted `WebView` on Mobile).
   - Cancel/Fail records `CANCELLED` / `FAILED` in Super Admin `Platform Payments` (`saas_payment_logs`), keeping the old Tier and blocking the extra add.
3. **Post-Payment Success:**
   - Backend verifies transaction with Authorize.Net, updates `Company` (`planName`, `planType`, `maxProperties`, `maxUnits`, `planEndsAt`, `graceEndsAt`), logs `PAID` in `SaaSPaymentLog`, and creates a `Paid` `SaaSInvoice` in Super Admin.
   - Frontend/Mobile `useAuthStore` updates live without logging out.
   - Both the Payment modal and Limit popup auto-close with a **"Plan Upgraded!"** confirmation; user immediately clicks **Save** on their already-filled form to add the Property/Unit cleanly.

---

## 5. Exact Files to Modify & Verification Plan

| Layer | Target Files | Change Scope |
|---|---|---|
| **Backend** | `prisma/schema.prisma`, `services/superadmin.service.ts`, `services/tier4Billing.service.ts` *(new)*, `utils/companyLimits.ts` *(new)*, `controllers/portal.controller.ts`, `controllers/superadmin.controller.ts`, `routes/superadmin.routes.ts`, `services/property.service.ts`, `controllers/unit.controller.ts`, `routes/unit.routes.ts`, `controllers/restoreBin.controller.ts`, `server.ts` | Dynamic 5-tier schema/pricing, strict active-count guards, upgrade Accept Hosted endpoints, Manager `/portal/superadmin/billing` real data, US-TZ Tier 4 overage cron |
| **Web (`Frontend`)** | `api/index.ts`, `features/landing/LandingPage.tsx`, `features/admin/pages/BillingPage.tsx`, `features/admin/components/BillingCard.tsx`, `components/PlanLimitReachedModal.tsx`, `components/UpgradePlanModal.tsx` *(new)*, `components/SubscriptionGuardModal.tsx`, `features/properties/NewPropertyPage.tsx`, `features/properties/PropertiesPage.tsx`, `features/properties/DraftPropertiesPage.tsx`, `features/units/NewUnitPage.tsx`, `routes/index.tsx` *(Super Admin Plans + Restore Bin limit handler)* | 5-plan Landing cards, real Manager Billing + overage/pending pay + Accept Hosted upgrade, non-hidden Limit Popup + batch unit pre-check, Super Admin plan editor fields |
| **Mobile (`app`)** | `components/CompanySignupModal.jsx`, `components/UpgradePlanModal.jsx` *(new)*, `screens/CompanySettingsScreen.jsx`, `screens/PropertiesScreen.jsx`, `screens/SubscriptionsScreen.jsx` | 5-plan signup + Monthly/Yearly toggle, Manager dynamic billing + Accept Hosted upgrade, safe Limit Popup + batch pre-check on Property/Unit add, Super Admin sync |

### Verification Plan
1. `cd whatslandlord-backend && npx prisma db push && npx tsc --noEmit` → exit code `0`
2. Unit/integration check for `companyLimits` + `processTier4SaaSBilling` edge cases (idempotent key, delete before billing, delete + re-add, Monthly combined vs Yearly overage-only, US NY date rollover)
3. `cd Frontend && npx tsc -b --noEmit` & `npx oxlint` → 0 errors
4. `app`: Babel/JSX parse check on all modified `.jsx` files → 0 syntax errors

