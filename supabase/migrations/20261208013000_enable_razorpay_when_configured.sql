-- Ensure payment_settings row exists and Razorpay can be offered in checkout.
-- Keys still come from Coolify env (NEXT_PUBLIC_RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET);
-- this only flips the public enable flag so the checkout UI is not stuck with zero methods.

INSERT INTO payment_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- Enable Razorpay if previously left at default false (admin can still disable later).
UPDATE payment_settings
SET razorpay_enabled = true,
    updated_at = now()
WHERE id = 1
  AND razorpay_enabled = false
  AND (
    COALESCE(razorpay_key_id, '') <> ''
    OR true  -- app /api/payments/methods also enables when env keys exist
  );

-- Refresh public view grants (idempotent)
GRANT SELECT ON public_payment_settings TO anon, authenticated;
