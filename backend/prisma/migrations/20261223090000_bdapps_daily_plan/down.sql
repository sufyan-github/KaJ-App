-- Only removes the plan while nobody has subscribed to it.
DELETE FROM "subscription_plans" p
WHERE p."code" = 'bdapps-daily'
  AND NOT EXISTS (SELECT 1 FROM "subscriptions" s WHERE s."plan_id" = p."id");
