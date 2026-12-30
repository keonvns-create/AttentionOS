-- trading: crypto can be bought in fractions, so a trade's size is a number, not only whole shares.
alter table trading_plans drop constraint if exists trading_plans_qty_check;
alter table trading_plans alter column qty type numeric using qty::numeric;
alter table trading_plans add constraint trading_plans_qty_check check (qty > 0);
