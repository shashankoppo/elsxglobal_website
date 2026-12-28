# Admin one-sitting smoke script

Sign in as master. Work top to bottom. Each step is pass or fail.

1. Open `/admin/login/` and sign in. Overview loads. Bell is visible.
2. Press Ctrl+K. Palette opens. Type `quotes`. Quotes desk opens.
3. Users: search a known email. Match appears. Search `zz-no-such-user`. Empty copy, not an error. Clear all.
4. Users: filter Suspended plus a search. Combined results only.
5. Tickets: search a subject and filter Open. SLA badge still shows.
6. Orders: paste an order id from global search. Row is found.
7. Staff: assign `support_admin` to a test account, reload roster, confirm live role.
8. Access rates: save global checkout RPM, then hit checkout until the saved cap returns 429.
9. Allocations: grant credits with a reason. Customer credit balance increases. Revoke with a reason. Balance reverses.
10. Quotes: create a draft with a line and discount, download PDF, send email. PDF file downloads. Status becomes sent when mail succeeds.
11. Mail desk: open a template, save an override, preview, reset to default.
12. Notifications: mark one read, dismiss one, open a deep link.
13. Settings site and payments: save, reload, confirm values persist.
14. Automation: disable the payment-failure rule. A later failure does not create a collection run for that rule.
15. Ops health: DB, API, bus, queue, and cron rows load.
16. Mobile width: portal header has no duplicate bell/user; admin sidebar still opens.

If a desk is empty, empty copy is a pass. A silent blank table is a fail.
