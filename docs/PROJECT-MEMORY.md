# Project Memory: Shaira's Paluwagan and Benta Slot

Everything needed to continue this project in a new session. Last updated 2026-12-14.

## What it is

An admin-only website for Shaira to run paluwagan (rotating savings) groups and Benta Slot (selling a member's future payout). Only the admin logs in. Members and buyers never log in or upload anything; they send proof of payment through Messenger and Shaira records it.

- Branding: "Shaira's Paluwagan and Benta Slot", logo `public/logo.png`
- Demo login: `admin` / `demo1234`
- Repository: https://github.com/miadjk/shantals (branch `main`)

## Tech

- Next.js 16 App Router with Turbopack (see `AGENTS.md`: this version has breaking changes)
- Tailwind v4, TypeScript, lucide-react icons
- Frontend only. All data lives in memory in a React context (`src/lib/store.tsx`) and resets on every reload
- The site starts empty (`createEmpty()` in `src/lib/seed.ts`). Sample data is kept in `createSeed()`; swap it in `store.tsx` to load demo data
- Money is stored as whole centavos and shown with `formatPeso`
- Run checks from the project root: `npx tsc --noEmit`, `npx eslint src`, `npm run build`

## Rules that must not change

- Admin only; no member or buyer accounts
- Payment approval is one step: no pending queue, no rejected status
- Contribution statuses are only Paid, Unpaid and Overdue
- Never store passwords or tokens in localStorage
- Never cache financial data in the service worker
- Keep the branding and logo

## Sidebar (9 items)

1. Overview / Dashboard
2. Paluwagan Management (tabs: Groups, Payout Schedule)
3. Member Management
4. Benta Slot Management (tabs: Slot Sales, Buyers)
5. Payment Approvals (tabs: Approve Payments, Payment History)
6. Collections and Financial Reports
7. Activity Log
8. Notifications
9. Settings (Admin Profile, Archived Groups, Export Data)

## How the main features work

### Groups
- Create Group asks only: name, contribution, frequency (weekly or monthly), start date, description
- No member limit. Payout amount = contribution × number of members. Number of periods = number of members
- Adding or removing a member recalculates payout amount, periods and dates (`resyncGroup` / `addMemberSlot` in `src/lib/records.ts`). Paid periods and released payouts are never changed
- New members always take the next payout position. Members can join an Open or Active group; late joiners owe past periods (shown as Overdue)
- Status is automatic: Open (before start or no members), Active (started), Completed (all payouts released)
- Archive instead of delete. Archived groups move to Settings > Archived Groups, where they can be viewed, searched and restored
- A member can be removed only if they have no payments, no released payout and no sale

### Members
- Fields: full name (required), contact number, Messenger name, address, notes. No username
- Member page shows their groups, balances, payment history, payouts and Benta Slot sales

### Payments
- Approve Payment: pick member, group, period; amount fills in; one click saves it as Paid
- Duplicate payments are warned about before saving

### Payouts
- Release Payout is one form; the button shows the amount ("Release ₱10,000.00")
- Payouts are always released in full. If the recipient still owes contributions, a note says so; that money is collected separately

### Benta Slot (selling a payout)
- The buyer pays the selling price and receives the payout. The buyer pays no contributions
- The seller keeps paying every remaining contribution until the group ends
- Sell a Slot is one form: slot, price, buyer (optional), "buyer has paid", "I already gave the seller the money"
  - No buyer: List as Available
  - Buyer, not paid: Reserve for buyer
  - Buyer paid: Sell slot (transfer happens at once)
- A listed slot has "Add buyer"; a reserved slot has "Record buyer payment"; later "Mark Seller Paid"
- Reverse Transfer: type a reason, amounts are pre-filled (Change amounts link), button unlocks after a 5-second countdown
- Completed sales disappear from the Benta Slot page once the seller is paid. If the seller is still unpaid, the sale stays under "Needs action"

### Notifications and Activity Log
- Notifications: overdue contributions, payouts due or delayed, sale issues. "Mark All as Read" clears the sidebar count
- Activity Log: every action with category tabs, date range and name search, newest first

### Export (Settings)
- Excel (.xlsx), CSV (.zip of CSV files) and full backup (.json)
- File name: `Shairas-Paluwagan-Backup-YYYY-MM-DD`

## Important files

| Area | File |
|---|---|
| Data store and all actions | `src/lib/store.tsx` |
| Types | `src/lib/types.ts` |
| Status rules, alerts, eligibility | `src/lib/domain.ts` |
| Group recalculation | `src/lib/records.ts` |
| Empty start and sample data | `src/lib/seed.ts` |
| Export files | `src/lib/export.ts` |
| Forms (dialogs) | `src/components/flows/` |
| Sidebar | `src/components/layout/nav.ts` |
| Page tabs that join pages | `src/components/layout/section-tabs.tsx` |
| Pages | `src/app/(admin)/*/page.tsx` |

## Known limitations and next steps

- Biggest gap: no database. Everything is lost on reload. Needs a backend (for example Supabase) before real use
- Admin password change in Settings is not saved anywhere permanent
- The buyer's page shows the seller's payment status on a bought slot (harmless; could be hidden)

## Decisions made with the user

- Seller keeps paying after a sale; buyer "receives clean" (confirmed from the client chat)
- Completed sale stays visible until the seller is paid
- Simplify wherever possible: fewer screens, fewer choices, one-click saves
