# StockRoom Phase 1 Design

**Client:** Kashvi Apparel Retail  
**Release:** v1.0.0  
**Status:** Draft — approval is still needed

## 1. Purpose

StockRoom will track Kashvi's stock by style, colour, size, and site. The system will support the godown, five stores, and the Dewas Naka outlet. It will also be designed so another company can use the system without seeing Kashvi's data.

## 2. Main tables

| Table       | What it stores                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `companies` | One row for each client company using StockRoom.                                                                               |
| `sites`     | A company's godown, stores, and outlet.                                                                                        |
| `locations` | Areas such as racks or counters within a site.                                                                                 |
| `staff`     | A company's users, role, active status, and allowed sites.                                                                     |
| `items`     | Style and SKU information; each style-colour-size combination is a SKU, with MRP shared across sizes of that style and colour. |
| `movements` | Append-only stock changes, including item, location, signed quantity, type, reason, user, time, and related transaction.       |

Other tables will support purchase orders, transfers, counts, holds, set ratios, suppliers, seasons, and import reports.

### Company data separation

Every company-owned table will include `company_id`. Related records will use company-scoped foreign keys and unique constraints so, for example, a transfer cannot refer to a site belonging to another company. The server will get the company from the signed-in user, not trust a company ID sent by the browser. Requests for another company's records will return not found.

## 3. Stock movement ledger

Stock will not be changed by editing a quantity field. Receiving, dispatching, count adjustments, and other changes will add movement records. Movement records cannot be edited or deleted; a mistake is corrected by adding a reversing movement and a corrected one.

The stock balance is the sum of movements for an item and site. A cached balance may be used to make screens faster, but it must be updated in the same database transaction and be rebuildable from the movement records. Transactions will protect simultaneous updates and prevent stock from going below zero.

Transfers will first reduce stock at the sending site and show it as in transit. When the destination records what arrived, the received quantity is added to that site. A transfer cannot be received twice.

## 4. Main workflows

- **Purchase orders and receiving:** Allow part deliveries. Reject any receipt that would exceed the ordered quantity.
- **Sets:** Stock is counted in pieces. Receiving a set adds the right quantities for each size using the agreed style-colour ratio. A broken set cannot be transferred as a set.
- **Counts:** The counter cannot see the system quantity. A difference needs approval and a reason before it becomes a movement.
- **Holds:** Held stock is unavailable for sale or transfer. Holds last three days, with one two-day extension by a store manager.
- **Ageing:** List stock older than 90 days from the first receipt of that style and colour across the company. Exclude outlet stock. Marking stock to move to the outlet creates a transfer.
- **Live stock:** Use Socket.IO to show changes to users viewing the item without requiring a refresh.

## 5. Technology

The web app will use React 18 and TypeScript. The API will use Node.js 22, TypeScript, and Express. PostgreSQL with Prisma will store the data. Redis and BullMQ will run background jobs such as stock-file imports. The project will use Docker, GitHub Actions, and Render.

## 6. Importing Kashvi's stock file

The supplied workbook has 4,806 data rows. The import will run as a background job and create one report result for every row: loaded, loaded with a correction, or left out with a reason. Importing the same file again must not add duplicate stock.

The file contains inconsistent style codes, colours, sizes, seasons, prices, and dates. Some quantities are negative, and some godown quantities may be sets. We will preserve the original values and record each correction. Before loading, we need Kashvi to confirm the site names for S1–S5 and which godown quantities are sets and their ratios. We will not guess missing values or set ratios.

## 7. Checks before release

- A user from another company cannot access Kashvi's records.
- Fifty simultaneous entries for one SKU produce the correct final balance with no lost entries.
- Receiving a set with ratio 1-2-2-2-1 adds eight pieces in the correct sizes.
- The API rejects over-receipts and a second receipt of the same transfer.
- A held piece cannot be transferred or treated as available.
- A large count difference cannot be approved by a store manager.
- Loading the stock file twice gives the same result and a report accounting for all 4,806 rows.
- Product search takes less than one second; stock updates appear to other users within five seconds.
- Demonstrate a database restore and complete the client's walkthrough.

## 8. Questions for the client

1. Can stores transfer stock directly to each other, or must it go through the godown?
2. How will daily sales reach StockRoom while the old billing program remains in use?
3. Is the alteration tailor a site or a status on the stock?
4. Should numeric sizes and letter sizes be kept separate?
5. Should barcode stickers include colour and size, and who will print them?
6. Which godown quantities in the file are sets, and what are their ratios?

## 9. Review and approval

**Approval status:** Pending. Share this document with the mentor or client through the Team Workspace. Record the written approval there and update this section with the approver and date.

The BRD's original design deadline was 1 December 2026. If the schedule is still active, confirm the revised approval date with the project lead.
