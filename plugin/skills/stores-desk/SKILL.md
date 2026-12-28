---
name: stores-desk
description: Answer the owner's questions about their online store (orders, sales, late shipments, prices at $0, low stock) from the Stores desk. Use when the owner asks "how's the store", "any orders", "what needs shipping" or for /attention:stores. The Store Manager runs this desk.
---

# Stores desk

The Stores desk reads the owner's online store. It is read only: it never changes prices, products, orders or
refunds. When the owner wants something changed, say exactly what to change and where in their store's admin.

## Inputs

- `stores_get_summary`: the last evening check (`fresh: true` reads the store now). It returns `summary` (exact
  numbers) and `markdown` (a ready report).
- `stores_list_orders`: recent orders when the owner asks about a specific order or day.

## How to answer

1. Lead with the number they asked about, then anything that needs them: late shipments first, then orders with a
   free item, products for sale at $0, then sold-out or low stock.
2. Use the store's own order numbers (`#1042`) and product titles. Use only numbers the tools returned.
3. End with one next step ("Ship #1042 first; it's 5 days old").
4. Keep it short and plain: the owner is busy and may be listening, not reading.
